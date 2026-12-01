"use client";

import {FormEvent,Suspense,useEffect,useState} from "react";
import {useSearchParams} from "next/navigation";
import Link from "next/link";
import AppShell from "@/components/app-shell";
import {getPatients,getProfessionals,getServices,receptionRequest} from "@/lib/api";

type Entry={id:number;patient:string;service:string;professional:string;from_day:string;until_day:string;earliest:string;latest:string;message:string|null;offer_id:number|null;pending:{source_id:number;start:string}[];later:{id:number;start:string}[]};
type Case={id:number;message:string;summary:string;question:string;created_at:string};
type Choice={id:number;label:string};
const input="rounded-md border bg-white p-2 text-sm";
const action="rounded-md border bg-white px-3 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-50";
const primary="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";
function dayLabel(value:string){return value.split("-").reverse().join("/");}
async function choices<T extends {id:number}>(fetchPage:(page:number)=>Promise<T[]>,label:(row:T)=>string){
  const rows:Choice[]=[];
  for(let page=1;;page++){
    const batch=await fetchPage(page);
    rows.push(...batch.map(row=>({id:row.id,label:label(row)})));
    if(batch.length<100)return rows;
  }
}
export default function Page(){
  return <AppShell><Suspense fallback={<p>Cargando recepción…</p>}><Queue/></Suspense></AppShell>;
}
function Queue(){
  const source=useSearchParams().get("turno");
  const [entries,setEntries]=useState<Entry[]>([]),[cases,setCases]=useState<Case[]>([]);
  const [patients,setPatients]=useState<Choice[]>([]),[staff,setStaff]=useState<Choice[]>([]),[services,setServices]=useState<Choice[]>([]);
  const [move,setMove]=useState<Record<number,string>>({});
  const [revision,refresh]=useState(0),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false);
  const [error,setError]=useState(""),[notice,setNotice]=useState("");
  useEffect(()=>{
    let current=true;
    const token=sessionStorage.getItem("odontobot_access_token")||"";
    Promise.all([
      choices(p=>getPatients(token,{page:p,pageSize:100,active:true}),r=>[r.first_name,r.last_name].join(" ")),
      choices(p=>getProfessionals(token,{page:p,pageSize:100,active:true}),r=>[r.first_name,r.last_name].join(" ")),
      choices(p=>getServices(token,{page:p,pageSize:100,active:true}),r=>r.name),
    ]).then(([p,d,s])=>{if(current){setPatients(p);setStaff(d);setServices(s);}}).catch(e=>{if(current)setError(String(e.message));});
    return ()=>{current=false;};
  },[]);
  useEffect(()=>{
    let current=true;
    Promise.all([receptionRequest<Entry[]>("/waitlist"+(source?"?source_id="+encodeURIComponent(source):"")),receptionRequest<Case[]>("/cases")])
      .then(([rows,tickets])=>{if(current){setEntries(rows);setCases(tickets);setLoaded(true);}})
      .catch(e=>{if(current){setEntries([]);setError(e.message);setLoaded(false);}});
    return ()=>{current=false;};
  },[source,revision]);
  async function run(work:()=>Promise<unknown>,success:string){
    if(busy)return;
    setBusy(true);setError("");setNotice("");
    try{await work();setNotice(success);refresh(v=>v+1);}
    catch(e){setError(e instanceof Error?e.message:"No se pudo completar la operación.");}
    finally{setBusy(false);}
  }
  function add(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=event.currentTarget,values=Object.fromEntries(new FormData(form));
    void run(async()=>{await receptionRequest("/waitlist",{...values,patient_id:Number(values.patient_id),
      service_id:Number(values.service_id),professional_id:values.professional_id?Number(values.professional_id):null});form.reset();},"Solicitud registrada.");
  }
  return <section className="mx-auto max-w-5xl space-y-6 p-6 lg:p-10">
    <header><h1 className="text-3xl font-semibold">{source?"Cubrir turno cancelado":"Lista de espera"}</h1>
      <p className="mt-2 text-zinc-600">{source?"Pacientes compatibles con la duración, el profesional y el horario liberado.":"Registrá quién quiere adelantar una visita o recibir un horario disponible."}</p></header>
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {notice&&<p role="status" className="rounded-lg bg-emerald-50 p-3">{notice}</p>}
    {!source&&<details className="rounded-xl border bg-white p-5"><summary className="cursor-pointer font-semibold">Agregar paciente a la lista</summary>
      <form onSubmit={add} className="mt-4 grid gap-4 sm:grid-cols-2">
        {([["Paciente","patient_id",patients],["Prestación","service_id",services],["Profesional","professional_id",staff]] as const).map(([label,name,items])=>
          <label key={name} className="grid gap-1">{label}<select className={input} name={name} required={name!=="professional_id"}><option value="">{name==="professional_id"?"Cualquiera":"Seleccionar"}</option>{items.map(i=><option key={i.id} value={i.id}>{i.label}</option>)}</select></label>)}
        {([["Desde","from_day","date",""],["Hasta inclusive","until_day","date",""],["Horario desde","earliest","time","08:00"],["Horario hasta","latest","time","20:00"]] as const).map(([label,name,type,value])=>
          <label key={name} className="grid gap-1">{label}<input className={input} type={type} name={name} defaultValue={value} required/></label>)}
        <button className={primary} disabled={busy}>Registrar solicitud</button>
      </form></details>}
    <div className="divide-y rounded-xl border bg-white p-5"><h2 className="pb-3 text-lg font-semibold">{source?"Pacientes compatibles":"Solicitudes abiertas"}</h2>
      {!loaded&&!error&&<p className="py-4">Cargando…</p>}
      {loaded&&!entries.length&&<p className="py-4 text-zinc-600">{source?"No hay solicitudes compatibles con este turno.":"La lista está vacía."}</p>}
      {entries.map(row=><article key={row.id} className="space-y-2 py-4"><strong>{row.patient}</strong><p>{row.service} · {row.professional}</p>
        <p className="text-sm text-zinc-600">{dayLabel(row.from_day)} — {dayLabel(row.until_day)} · {row.earliest.slice(0,5)}–{row.latest.slice(0,5)}</p>
        {source&&<><p className="rounded bg-zinc-50 p-3">{row.message}</p><div className="flex flex-wrap gap-2">
        <button className={action} onClick={()=>navigator.clipboard.writeText(row.message||"").then(()=>setNotice("Mensaje copiado para contacto manual.")).catch(()=>setError("Copiá el texto del mensaje manualmente."))}>Copiar mensaje</button>
        {!row.offer_id?<button className={action} disabled={busy} onClick={()=>run(()=>receptionRequest("/waitlist/"+row.id+"/offers/"+source,{}),"Contacto registrado.")}>Registrar oferta enviada</button>:<>
        {row.later.length>0&&<label>Turno a adelantar <select className={input} value={move[row.id]||""} onChange={e=>setMove({...move,[row.id]:e.target.value})}><option value="">Seleccionar</option>{row.later.map(a=><option key={a.id} value={a.id}>{new Date(a.start).toLocaleString("es-AR")}</option>)}</select></label>}
        <button className={primary} disabled={busy||(row.later.length>0&&!move[row.id])} onClick={()=>run(()=>receptionRequest("/offers/"+row.offer_id+"/accept",{move_id:move[row.id]?Number(move[row.id]):null}),"Aceptación registrada. La agenda ya está actualizada.")}>Aceptó · {row.later.length?"adelantar turno":"reservar"}</button>
        <button className={action} disabled={busy} onClick={()=>run(()=>receptionRequest("/offers/"+row.offer_id+"/decline",{}),"Oferta rechazada. El paciente sigue en espera.")}>Rechazó</button></>}
        </div></>}
        {!source&&row.pending.map(offer=><p key={offer.source_id}><Link className="text-sm underline" href={"/espera?turno="+offer.source_id}>
          Responder oferta del {new Date(offer.start).toLocaleString("es-AR")}
        </Link></p>)}
        {!source&&<button className={action} disabled={busy} onClick={()=>run(()=>receptionRequest("/waitlist/"+row.id+"/close",{}),"Solicitud retirada.")}>Retirar de la lista</button>}
      </article>)}</div>
    {source&&<Link className="underline" href="/espera">Ver lista completa</Link>}
    <section className="rounded-xl border bg-white p-5"><h2 className="text-lg font-semibold">Necesita atención</h2>
      {loaded&&!cases.length&&<p className="mt-3 text-zinc-600">Sin conversaciones pendientes.</p>}
      {cases.map(c=><article key={c.id} className="mt-4 space-y-2 border-t pt-3"><p className="text-sm text-zinc-500">{new Date(c.created_at).toLocaleString("es-AR")}</p>
        <p><strong>Mensaje original</strong> · {c.message}</p><p><strong>Datos confirmados</strong> · {c.summary}</p><p><strong>Pendiente</strong> · {c.question}</p>
        <button className={action} disabled={busy} onClick={()=>run(()=>receptionRequest("/cases/"+c.id+"/resolve",{}),"Caso resuelto.")}>Marcar resuelto</button></article>)}</section>
  </section>;
}
