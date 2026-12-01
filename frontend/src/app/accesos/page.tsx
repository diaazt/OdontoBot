"use client";
import {useEffect,useState} from "react";
import AppShell from "@/components/app-shell";
import {staffRequest} from "@/lib/api";

type Person={id:number;name:string};
type Directory={accounts:{id:number;email:string;role:string;linked:number|null}[];patients:Person[];professionals:Person[];team:{patient:number;professional:number}[]};
const field="rounded-lg border bg-white px-3 py-2";
function Access(){
  const [data,setData]=useState<Directory|null>(null);
  const [account,setAccount]=useState("");
  const [entity,setEntity]=useState("");
  const [patient,setPatient]=useState("");
  const [pro,setPro]=useState("");
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  async function load(){setData(await staffRequest<Directory>("/clinic/access"));}
  useEffect(()=>{load().catch(e=>setStatus(e.message));},[]);
  async function save(path:string,body:unknown){
    setBusy(true);
    try{await staffRequest(path,body);await load();setStatus("Acceso actualizado.");}
    catch(e){setStatus(e instanceof Error?e.message:"Error al guardar");}finally{setBusy(false);}
  }
  const selected=data?.accounts.find(a=>String(a.id)===account);
  const options=(items:Person[])=>items.map(p=><option value={p.id} key={p.id}>{p.name} (#{p.id})</option>);
  return <main className="mx-auto max-w-4xl space-y-5 p-6"><h1 className="text-3xl font-semibold">Accesos al consultorio</h1>
    <p role="status">{status}</p>{data&&<>
    <section className="space-y-3 rounded-xl border bg-white p-5"><h2 className="font-semibold">Vincular una cuenta con su ficha</h2>
    <p>Verificá la identidad de la persona antes de asignar su acceso.</p>
    <label className="block">Cuenta <select className={field} value={account} onChange={e=>{setAccount(e.target.value);setEntity(String(data.accounts.find(a=>String(a.id)===e.target.value)?.linked??""));}}>
    <option value="">Elegir cuenta</option>{data.accounts.map(a=><option key={a.id} value={a.id}>{a.email} · {a.role}</option>)}</select></label>
    {selected&&<><label className="block">{selected.role==="patient"?"Paciente":"Profesional"} <select className={field} value={entity} onChange={e=>setEntity(e.target.value)}>
    <option value="">Sin acceso a fichas</option>{options(selected.role==="patient"?data.patients:data.professionals)}</select></label>
    <button disabled={busy} className={field} onClick={()=>save("/clinic/access",{user_id:+account,entity_id:entity?+entity:null})}>Guardar vínculo</button></>}
    </section>
    <section className="space-y-3 rounded-xl border bg-white p-5"><h2 className="font-semibold">Equipo que atiende al paciente</h2>
    <label className="block">Paciente <select className={field} value={patient} onChange={e=>setPatient(e.target.value)}><option value="">Elegir paciente</option>{options(data.patients)}</select></label>
    {patient&&<><ul>{data.team.filter(t=>String(t.patient)===patient).map(t=><li key={t.professional} className="my-2 flex gap-3">{data.professionals.find(p=>p.id===t.professional)?.name??"Profesional inactivo"}<button disabled={busy} onClick={()=>save("/clinic/team",{...t,grant:false})}>Retirar acceso</button></li>)}</ul>
    <select aria-label="Profesional a autorizar" className={field} value={pro} onChange={e=>setPro(e.target.value)}><option value="">Elegir profesional</option>{options(data.professionals)}</select>
    <button disabled={!pro||busy} className={field} onClick={()=>save("/clinic/team",{patient:+patient,professional:+pro,grant:true})}>Autorizar profesional</button></>}
    </section></>}</main>;
}
export default function Page(){return <AppShell><Access/></AppShell>;}
