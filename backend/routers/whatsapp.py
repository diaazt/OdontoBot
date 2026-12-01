import hashlib
import hmac
import json
import re
from datetime import datetime, timedelta, timezone
from hashlib import sha256

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from auth_dependencies import require_roles
from config import settings
from database import get_db
from models import ReceptionActivation
from routers.reception_simulator import VERSION
from services.whatsapp_conversation import pause, respond
from whatsapp_models import WhatsAppChat, WhatsAppTurn

router = APIRouter()
staff = Depends(require_roles("admin","secretary"))
WINDOW = timedelta(hours=24)


@router.get("/webhooks/whatsapp",response_class=PlainTextResponse)
def challenge(request:Request):
    query = request.query_params
    if (not settings.whatsapp_verify_token or query.get("hub.mode") != "subscribe" or
        not hmac.compare_digest(query.get("hub.verify_token","").encode(),settings.whatsapp_verify_token.encode())):
        raise HTTPException(403)
    return query.get("hub.challenge","")


def ingest(db, phone_id, item):
    event_id = item.get("id")
    phone = item.get("from","")
    phone = phone if re.fullmatch(r"[1-9][0-9]{7,14}",phone or "") else None
    sender = item.get("from_user_id") or phone
    if not sender or not event_id or len(sender)>150 or len(event_id)>300:
        return
    at = datetime.fromtimestamp(int(item["timestamp"]),timezone.utc)
    key = phone_id+":"+sender
    db.execute(insert(WhatsAppChat).values(key=key,phone_id=phone_id,sender=sender,
        phone=phone,last_in=at,state={},paused=False).on_conflict_do_nothing())
    chat = db.get(WhatsAppChat,key,with_for_update=True)
    if db.scalar(select(WhatsAppTurn.id).where(WhatsAppTurn.event_id==event_id)):
        return
    text = (item.get("text") or {}).get("body","") if item.get("type")=="text" else ""
    turn = WhatsAppTurn(event_id=event_id,chat_key=key,at=at,incoming=text or "[Contenido multimedia o no compatible]",
        delivery="received",next_try=datetime.now(timezone.utc))
    db.add(turn)
    if at < chat.last_in or at + WINDOW <= datetime.now(timezone.utc):
        return
    if chat.last_in + WINDOW <= at:
        chat.state = {}
    chat.last_in = at
    chat.phone = phone
    if chat.paused:
        return
    activation = db.get(ReceptionActivation,1,with_for_update={"read":True})
    db.info["actor"] = "WhatsApp"
    if not activation or not activation.enabled or activation.version != VERSION or not text or len(text)>3000:
        turn.reply = pause(chat)
    else:
        turn.reply = respond(db,chat,text)
    turn.delivery = "pending"


def update_delivery(db, item, phone_id):
    statement = select(WhatsAppTurn).join(WhatsAppChat).where(WhatsAppChat.phone_id==phone_id)
    identifier = item.get("id")
    if not identifier:
        return
    tag = item.get("biz_opaque_callback_data","")
    if re.fullmatch(r"odonto:[0-9]{1,18}",tag):
        statement = statement.where(WhatsAppTurn.id==int(tag.split(":")[1]))
    else:
        statement = statement.where(WhatsAppTurn.remote_id==identifier)
    turn = db.scalar(statement.with_for_update(of=WhatsAppTurn))
    status = item.get("status")
    if not turn or (turn.remote_id and turn.remote_id != identifier):
        return
    order = {"sent":1,"delivered":2,"read":3}
    if (status=="failed" and turn.delivery not in ("delivered","read")) or (status in order and order[status]>order.get(turn.delivery,0)):
        turn.delivery = status
        turn.remote_id = identifier


@router.post("/webhooks/whatsapp")
async def webhook(request:Request,db:Session=Depends(get_db)):
    if not all((settings.whatsapp_app_secret, settings.whatsapp_phone_id,settings.whatsapp_access_token)):
        raise HTTPException(503,"WhatsApp pendiente de configuración.")
    raw = await request.body()
    expected = "sha256="+hmac.new(settings.whatsapp_app_secret.encode(),raw,hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected.encode(),request.headers.get("x-hub-signature-256","").encode()):
        raise HTTPException(403)
    try:
        payload = json.loads(raw)
    except ValueError:
        raise HTTPException(400,"JSON inválido")
    if payload.get("object")=="whatsapp_business_account":
        for entry in payload.get("entry",[]):
            for change in entry.get("changes",[]):
                value = change.get("value",{})
                phone_id = value.get("metadata",{}).get("phone_number_id")
                if change.get("field")!="messages" or phone_id != settings.whatsapp_phone_id:
                    continue
                for item in value.get("messages",[]):
                    ingest(db,phone_id,item)
                    db.commit()
                for item in value.get("statuses",[]):
                    update_delivery(db,item,phone_id)
                    db.commit()
    return {"received":True}


@router.get("/reception/whatsapp")
def inbox(user=staff,db:Session=Depends(get_db)):
    chats = db.scalars(select(WhatsAppChat).order_by(WhatsAppChat.paused.desc(),WhatsAppChat.last_in.desc()).limit(100))
    return {"configured":all((settings.whatsapp_phone_id,settings.whatsapp_access_token,
            settings.whatsapp_verify_token,settings.whatsapp_app_secret)),
            "chats":[{"key":c.key,"contact":c.phone or c.sender,"paused":c.paused} for c in chats]}


@router.get("/reception/whatsapp/{key}")
def transcript(key:str,user=staff,db:Session=Depends(get_db)):
    turns = db.scalars(select(WhatsAppTurn).where(WhatsAppTurn.chat_key==key)
        .order_by(WhatsAppTurn.id.desc()).limit(100)).all()
    return [{"id":t.id,"incoming":t.incoming,"reply":t.reply,"delivery":t.delivery} for t in reversed(turns)]


class OperatorAction(BaseModel):
    action: str
    message: str = Field(default="",max_length=3000)
    request_id: str = Field(min_length=1,max_length=80)


@router.post("/reception/whatsapp/{key}")
def control(key:str,data:OperatorAction,user=staff,db:Session=Depends(get_db)):
    chat = db.get(WhatsAppChat,key,with_for_update=True)
    if not chat:
        raise HTTPException(404)
    if data.action=="reply":
        if not chat.paused or not data.message.strip() or chat.last_in + WINDOW <= datetime.now(timezone.utc):
            raise HTTPException(409,"Tomá el chat y respondé dentro de la ventana de atención.")
        now = datetime.now(timezone.utc)
        db.execute(insert(WhatsAppTurn).values(event_id="staff:"+sha256((key+":"+data.request_id).encode()).hexdigest(),chat_key=key,
            at=now,incoming="",reply=data.message.strip(),delivery="pending",next_try=now,attempts=0)
            .on_conflict_do_nothing(index_elements=["event_id"]))
    elif data.action in ("pause","resume"):
        if data.action=="pause":
            db.execute(update(WhatsAppTurn).where(WhatsAppTurn.chat_key==key,
                WhatsAppTurn.delivery=="pending", WhatsAppTurn.incoming!="").values(delivery="suppressed"))
        chat.paused = data.action=="pause"
        chat.state = {}
    else:
        raise HTTPException(422)
    db.commit()
    return {"saved":True}
