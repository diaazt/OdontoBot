"""Durable dispatch of replies from the local transactional outbox."""
import asyncio
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import exists, select, update
from sqlalchemy.orm import aliased

from config import settings
from database import SessionLocal
from whatsapp_models import WhatsAppChat, WhatsAppTurn


def dispatch_one(factory=SessionLocal, post=httpx.post):
    now = datetime.now(timezone.utc)
    with factory() as db:
        db.execute(update(WhatsAppTurn).where(WhatsAppTurn.delivery=="sending",
            WhatsAppTurn.next_try<=now).values(delivery="unknown"))
        earlier = aliased(WhatsAppTurn)
        turn = db.scalar(select(WhatsAppTurn).join(WhatsAppChat).where(
            WhatsAppChat.phone_id==settings.whatsapp_phone_id,
            WhatsAppTurn.delivery=="pending",WhatsAppTurn.next_try<=now,
            ~exists().where(earlier.chat_key==WhatsAppTurn.chat_key,earlier.id<WhatsAppTurn.id,
                            earlier.delivery.in_(["pending","sending"])))
            .order_by(WhatsAppTurn.id).limit(1).with_for_update(skip_locked=True,of=WhatsAppTurn))
        if not turn:
            db.commit()
            return False
        chat = db.get(WhatsAppChat,turn.chat_key)
        if chat.last_in + timedelta(hours=24) <= now:
            turn.delivery="expired"
            db.commit()
            return True
        turn.delivery="sending"
        turn.attempts+=1
        turn.next_try=now+timedelta(minutes=2)
        turn_id, phone_id = turn.id, chat.phone_id
        payload={"messaging_product":"whatsapp","type":"text","text":{"body":turn.reply},
                 "biz_opaque_callback_data":f"odonto:{turn_id}"}
        if chat.phone:
            payload["to"]=chat.phone
        else:
            payload["recipient"]=chat.sender
        db.commit()
    remote_id=None
    try:
        response=post(f"https://graph.facebook.com/{settings.whatsapp_graph_version}/{phone_id}/messages",
            headers={"Authorization":"Bearer "+settings.whatsapp_access_token},json=payload,timeout=10)
        if response.is_success:
            remote_id=response.json()["messages"][0]["id"]
            status="accepted"
        elif response.status_code==429:
            status="pending"
        else:
            status="unknown" if response.status_code>=500 else "failed"
    except (httpx.RequestError,ValueError,KeyError,IndexError):
        status="unknown"
    with factory() as db:
        turn=db.get(WhatsAppTurn,turn_id,with_for_update=True)
        if turn.delivery=="sending":
            turn.delivery="failed" if status=="pending" and turn.attempts>=5 else status
            turn.next_try=now+timedelta(seconds=min(600,15*2**turn.attempts))
            turn.remote_id=remote_id
            db.commit()
    return True


@asynccontextmanager
async def lifespan(app):
    stop=asyncio.Event()
    async def run():
        while not stop.is_set():
            try:
                if await asyncio.to_thread(dispatch_one):
                    continue
            except Exception:
                logging.getLogger(__name__).exception("Error de despacho de WhatsApp")
            try:
                await asyncio.wait_for(stop.wait(),timeout=2)
            except TimeoutError:
                pass
    task=asyncio.create_task(run()) if settings.whatsapp_phone_id and settings.whatsapp_access_token else None
    try:
        yield
    finally:
        stop.set()
        if task:
            await task
