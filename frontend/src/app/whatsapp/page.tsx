"use client";
import {useEffect,useRef,useState} from "react";
import BookingDemo from "./booking-demo";
import AppShell from "@/components/app-shell";
import {receptionRequest} from "@/lib/api";

type Chat={key:string;contact:string;paused:boolean};
type Inbox={configured:boolean;chats:Chat[]};
type Turn={id:number;incoming:string;reply:string|null;delivery:string};
const labels:Record<string,string>={suppressed:"Cancelado al tomar el chat",pending:"En cola",sending:"Enviando",accepted:"Aceptado por Meta",sent:"Enviado",delivered:"Entregado",read:"Leído",failed:"Falló el envío",unknown:"Entrega sin verificar",expired:"Ventana de atención vencida",received:"Recibido"};
const button="rounded-lg border bg-white px-3 py-2 text-sm font-medium disabled:opacity-50";

function InboxView(){
  const [inbox,setInbox]=useState<Inbox|null>(null);
  const [key,setKey]=useState("");
  const [turns,setTurns]=useState<Turn[]>([]);
  const [draft,setDraft]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  const requestId=useRef("");
  const chat=inbox?.chats.find(c=>c.key===key);
  useEffect(()=>{
    let active=true;
    async function refresh(){
      try{
        const data=await receptionRequest<Inbox>("/whatsapp");
        const history=key?await receptionRequest<Turn[]>("/whatsapp/"+encodeURIComponent(key)):[];
        if(active){setInbox(data);setTurns(history);}
      }catch(e){if(active)setError(e instanceof Error?e.message:"Error al cargar");}
    }
    void refresh();
    const timer=setInterval(refresh,5000);
    return ()=>{active=false;clearInterval(timer);};
  },[key,revision]);
  async function act(action:string){
    setBusy(true);setError("");
    requestId.current ||= crypto.randomUUID();
    try{
      await receptionRequest("/whatsapp/"+encodeURIComponent(key),{action,message:draft,request_id:requestId.current});
      setDraft("");requestId.current="";setRevision(x=>x+1);
    }catch(e){setError(e instanceof Error?e.message:"Error al guardar");}finally{setBusy(false);}
  }
  return <main className="mx-auto max-w-5xl space-y-5 p-6">
    <h1 className="text-3xl font-semibold">Recepción por WhatsApp</h1>
    {error&&<p role="alert" className="text-red-700">{error}</p>}
    {!inbox?<p>Cargando bandeja…</p>:<>
      <p className="rounded-xl border bg-white p-4">{inbox.configured?"Credenciales de WhatsApp configuradas.":"Conexión pendiente. Configurá el número de prueba de Meta y el webhook HTTPS."}</p>
      <BookingDemo/>
      <div className="grid gap-4 md:grid-cols-[1fr_2fr]"><section className="space-y-2">
        <h2 className="font-semibold">Conversaciones</h2>
        {!inbox.chats.length&&<p className="text-zinc-600">Todavía no llegaron mensajes.</p>}
        {inbox.chats.map(c=><button disabled={busy} key={c.key} onClick={()=>{setKey(c.key);setTurns([]);setDraft("");requestId.current="";}} className={button+" block w-full text-left"}>{c.contact} · {c.paused?"Recepción":"IA"}</button>)}
      </section>{chat&&<section className="space-y-3 rounded-xl border bg-white p-4">
        <h2 className="font-semibold">{chat.contact}</h2><button className={button} disabled={busy} onClick={()=>act(chat.paused?"resume":"pause")}>{chat.paused?"Reactivar IA":"Tomar conversación"}</button>
        {turns.map(t=><div key={t.id} className="border-t pt-2">{t.incoming&&<p><strong>Paciente</strong> · {t.incoming}</p>}{t.reply&&<p><strong>Recepción</strong> · {t.reply} <small>({labels[t.delivery]??t.delivery})</small></p>}</div>)}
        {chat.paused&&<><label className="block">Respuesta<textarea className="mt-1 block w-full rounded border p-2" maxLength={3000} value={draft} onChange={e=>{setDraft(e.target.value);requestId.current="";}}/></label><button className={button} disabled={busy||!draft.trim()} onClick={()=>act("reply")}>Enviar respuesta</button></>}
      </section>}</div></>}
  </main>;
}
export default function Page(){return <AppShell><InboxView/></AppShell>;}
