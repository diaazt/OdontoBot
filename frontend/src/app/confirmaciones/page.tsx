"use client";

import Link from "next/link";
import {useCallback,useEffect,useRef,useState} from "react";
import AppShell from "@/components/app-shell";
import {receptionRequest,type PatientAnswer} from "@/lib/api";

type Item={id:number;patient:string;professional:string;start:string;phone:string;status:string;revision:number;
  answer:PatientAnswer|null;sent_at:string|null;preparing:string|null;call_needed:boolean};
type Inbox={day:string;tomorrow:string;timezone:string;operator:string;items:Item[];changes:Item[]};
type Draft={url:string;message:string;revision:number};
type Event={id:number;detail:string;actor:string;at:string};
const button="rounded-md border bg-white px-3 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-50";
function state(row:Item){
  if(row.status==="cancelled")return "Cancelado";
  if(row.call_needed)return "Necesita llamada";
  if(row.answer==="change")return "Pidió cambio";
  if(row.status==="confirmed")return "Confirmado";
  if(row.status==="completed")return "Atendido";
  if(row.status==="no_show")return "Ausente";
  if(row.sent_at)return "Mensaje enviado";
  if(row.preparing)return "En preparación";
  return "Por contactar";
}
export default function Page(){return <AppShell><InboxPage/></AppShell>;}
function InboxPage(){
  const [day,setDay]=useState("");
  const [filter,setFilter]=useState("Todos");
  const [data,setData]=useState<Inbox|null>(null);
  const [draft,setDraft]=useState<(Draft&{id:number})|null>(null);
  const [history,setHistory]=useState<{id:number;events:Event[]}|null>(null);
  const [error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
  const serial=useRef(0);
  const load=useCallback(async()=>{
    const seq=++serial.current;
    try{
      const result=await receptionRequest<Inbox>("/reminders"+(day?"?day="+day:""));
      if(seq===serial.current)setData(result);
    }catch(e){if(seq===serial.current)setError(e instanceof Error?e.message:"No se pudo actualizar la bandeja.");}
  },[day]);
  useEffect(()=>{
    void load();
    const timer=setInterval(()=>{if(!document.hidden)void load();},15000);
    return ()=>{clearInterval(timer);serial.current++;};
  },[load]);
  async function run(fn:()=>Promise<void>){
    if(busy)return;
    setBusy(true);setError("");setNotice("");
    try{await fn();}catch(e){setError(e instanceof Error?e.message:"No se pudo completar.");}
    finally{setBusy(false);await load();}
  }
  async function prepare(row:Item){
    const result=await receptionRequest<Draft>("/reminders/"+row.id+"/prepare",{});
    setDraft({...result,id:row.id});
  }
  async function contact(row:Item,action:"sent"|"call"|"called"){
    await receptionRequest("/reminders/"+row.id+"/contact",{revision:row.revision,action});
    setNotice(action==="sent"?"Envío registrado.":action==="call"?"Llamada pendiente.":"Llamada registrada.");
    setDraft(null);setHistory(null);
  }
  function pick(value:string){setData(null);setDraft(null);setHistory(null);setError("");setDay(value);}
  function calendar(item:Item){
    const local=new Date(item.start);
    const key=[local.getFullYear(),String(local.getMonth()+1).padStart(2,"0"),String(local.getDate()).padStart(2,"0")].join("-");
    return "/agenda?dia="+key+"&reprogramar="+item.id;
  }
  const visible=data?.items.filter(i=>filter==="Todos"||state(i)===filter)||[];
  return <section className="mx-auto max-w-5xl space-y-5 p-6 lg:p-10">
    <h1 className="text-3xl font-semibold">Confirmaciones</h1>
    <div className="flex flex-wrap items-end gap-3"><label className="grid gap-1 text-sm">Fecha del turno<input type="date" className={button} value={day||data?.day||""} onChange={e=>{if(e.target.value)pick(e.target.value);}}/></label>
    <button className={button} onClick={()=>{if(day)pick("");else void load();}}>Mañana</button>
    <label className="grid gap-1 text-sm">Estado<select className={button} value={filter} onChange={e=>setFilter(e.target.value)}>
      {["Todos","Por contactar","En preparación","Mensaje enviado","Confirmado","Pidió cambio","Necesita llamada","Cancelado"].map(v=><option key={v}>{v}</option>)}</select></label>
    <button className={button} onClick={()=>void load()}>Actualizar</button></div>
    {error&&<p role="alert" className="rounded-md bg-red-50 p-3">{error}</p>}
    {notice&&<p role="status" className="rounded-md bg-emerald-50 p-3">{notice}</p>}
    {!!data?.changes.length&&<section className="rounded-lg border bg-amber-50 p-4"><h2 className="font-semibold">Pedidos de cambio pendientes</h2>
      {data.changes.map(r=><p className="mt-2" key={r.id}>{r.patient} · {new Date(r.start).toLocaleString("es-AR",{timeZone:data.timezone})} · {r.phone} · <Link className="underline" href={calendar(r)}>Reprogramar en la agenda</Link></p>)}</section>}
    <div className="divide-y rounded-xl border bg-white p-5">
    {!data&&!error&&<p>Cargando turnos…</p>}
    {data&&!visible.length&&<p>No hay turnos para esta fecha y estado.</p>}
    {visible.map(row=>{
      const eligible=["scheduled","confirmed"].includes(row.status)&&Date.parse(row.start)>Date.now();
      const sameDraft=draft?.id===row.id&&draft.revision===row.revision&&!row.sent_at&&!row.answer&&row.preparing===data?.operator;
      return <article key={row.id} className="space-y-3 py-4">
        <div className="flex flex-wrap justify-between gap-2"><strong>{new Date(row.start).toLocaleTimeString("es-AR",{hour:"2-digit",minute:"2-digit",timeZone:data?.timezone})} · {row.patient}</strong><span>{state(row)}</span></div>
        <p className="text-sm text-zinc-600">{row.professional} · {row.phone}{row.preparing?" · Preparando: "+row.preparing:""}{row.sent_at?" · Enviado "+new Date(row.sent_at).toLocaleString("es-AR",{timeZone:data?.timezone}):""}</p>
        <div className="flex flex-wrap gap-2">{eligible&&!row.answer&&!row.sent_at&&<button className={button} disabled={busy||Boolean(row.preparing&&row.preparing!==data?.operator)} onClick={()=>run(()=>prepare(row))}>Preparar WhatsApp</button>}
        {eligible&&<button className={button} disabled={busy} onClick={()=>run(()=>contact(row,row.call_needed?"called":"call"))}>{row.call_needed?"Registrar llamada realizada":"Marcar para llamar"}</button>}
        {row.status==="cancelled"&&Date.parse(row.start)>Date.now()&&<Link className={button} href={"/espera?turno="+row.id}>Ver pacientes en espera</Link>}
        <button className={button} disabled={busy} onClick={()=>run(async()=>{if(history?.id===row.id)setHistory(null);else setHistory({id:row.id,events:await receptionRequest<Event[]>("/reminders/"+row.id+"/history")});})}>Historial</button></div>
        {sameDraft&&draft&&<div className="space-y-2 rounded-lg bg-zinc-50 p-4">
          <p className="break-all text-sm">{draft.message}</p>
          {/^http:\/\/(127\.0\.0\.1|localhost)/.test(draft.url)&&<p className="text-sm text-amber-800">Vista local. Este enlace solo funciona en esta computadora.</p>}
          <div className="flex flex-wrap gap-2"><a className={button} href={draft.url} target="_blank" rel="noreferrer">Ver como paciente</a>
          {draft.url.startsWith("https://")&&<a className={button} target="_blank" rel="noreferrer" href={"https://wa.me/"+row.phone.replace(/\D/g,"")+"?text="+encodeURIComponent(draft.message)}>Abrir WhatsApp</a>}
          <button className={button} onClick={()=>run(async()=>{await navigator.clipboard.writeText(draft.message);setNotice("Mensaje copiado.");})}>Copiar mensaje</button>
          <button className={button} disabled={busy} onClick={()=>run(()=>contact(row,"sent"))}>Ya lo envié</button></div></div>}
        {history?.id===row.id&&<div className="rounded-lg bg-zinc-50 p-3"><strong>Historial del turno</strong>
          {history.events.length?history.events.map(e=><p className="mt-1 text-sm" key={e.id}>{new Date(e.at).toLocaleString("es-AR")} · {e.detail} · {e.actor}</p>):<p>Todavía no hay movimientos registrados. El historial comienza al habilitar esta función.</p>}</div>}
      </article>;
    })}</div></section>;
}
