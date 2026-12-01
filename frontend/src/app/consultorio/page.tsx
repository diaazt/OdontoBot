"use client";
import {useEffect,useState,useRef} from "react";
import AppShell from "@/components/app-shell";
import {clinicalFile,staffRequest} from "@/lib/api";

type Person={id:number;name:string};
type Visit={id:number;patient:Person;professional:Person;start:string;status:string};
type Workspace={timezone:string;email?:string;linked:boolean;role:string;patients:Person[];professionals:Person[];visits:Visit[]};
type RecordData={notes:{id:number;author:string;body:string;at:string}[];files:{id:number;title:string;shared:boolean;at:string}[]};
const control="rounded-lg border bg-white px-3 py-2 text-sm disabled:opacity-50";
const box="space-y-3 rounded-xl border bg-white p-5";
const date=(value:string,zone:string)=>new Date(value).toLocaleString("es-AR",{timeZone:zone,dateStyle:"short",timeStyle:"short"});
const labels:Record<string,string>={confirmed:"Confirmado",scheduled:"Agendado",cancelled:"Cancelado",completed:"Atendido",no_show:"Ausente"};

function RecordView({person,patient,professionals,zone}:{zone:string;person:Person;patient:boolean;professionals:Person[]}){
  const path="/clinic/patients/"+person.id;
  const [data,setData]=useState<RecordData|null>(null);
  const [text,setText]=useState("");
  const [pro,setPro]=useState("");
  const [file,setFile]=useState<File|null>(null);
  const [title,setTitle]=useState("");
  const [image,setImage]=useState("");
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState("");
  useEffect(()=>{let active=true;staffRequest<RecordData>(path).then(r=>{if(active)setData(r);}).catch(e=>{if(active)setStatus(e.message);});return ()=>{active=false;};},[path]);
  useEffect(()=>()=>{if(image)URL.revokeObjectURL(image);},[image]);
  async function act(fn:()=>Promise<void>,message:string){
    setBusy(true);setStatus("");
    try{await fn();setData(await staffRequest<RecordData>(path));setStatus(message);}
    catch(e){setStatus(e instanceof Error?e.message:"No se pudo guardar.");}finally{setBusy(false);}
  }
  return <section className={box}><h2 className="text-xl font-semibold">{patient?"Mis documentos":"Ficha de "+person.name}</h2>
    <p role="status">{status}</p>{data&&<>
    {!patient&&<><h3 className="font-semibold">Evolución clínica</h3>
      {data.notes.map(n=><article className="border-l-2 px-3" key={n.id}><small>{date(n.at,zone)} · {n.author}</small><p className="whitespace-pre-wrap">{n.body}</p></article>)}
      <label className="block">Nueva evolución o corrección<textarea className="block w-full rounded-lg border p-2" maxLength={10000} value={text} onChange={e=>setText(e.target.value)}/></label>
      <button className={control} disabled={busy||!text.trim()} onClick={()=>act(async()=>{await staffRequest(path+"/notes",{body:text});setText("");},"Evolución registrada.")}>Firmar y guardar</button></>}
    <h3 className="font-semibold">Estudios</h3>{!data.files.length&&<p>Todavía no hay estudios disponibles.</p>}
    {data.files.map(f=><div key={f.id} className="flex flex-wrap items-center gap-3"><strong>{f.title}</strong><small>{date(f.at,zone)}</small>
      <button className={control} disabled={busy} onClick={()=>act(async()=>setImage(URL.createObjectURL(await clinicalFile(path+"/files/"+f.id))),"")}>Ver imagen</button>
      {!patient&&<button className={control} disabled={busy} onClick={()=>act(async()=>{await staffRequest(path+"/files/"+f.id+"/sharing",{shared:!f.shared});},"Visibilidad actualizada.")}>{f.shared?"Dejar de compartir":"Compartir con paciente"}</button>}</div>)}
    {image&&<figure><img className="max-h-[65vh] max-w-full object-contain" src={image} alt="Estudio seleccionado"/><button className={control} onClick={()=>setImage("")}>Cerrar imagen</button></figure>}
    {!patient&&<><label className="block">Título del estudio <input className={control} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/></label>
      <label className="block">Archivo PNG o JPEG, hasta 8 MB <input type="file" accept="image/png,image/jpeg" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
      <button className={control} disabled={busy||!file||!title.trim()} onClick={()=>act(async()=>{
        if(file){await clinicalFile(path+"/files?title="+encodeURIComponent(title),file);setTitle("");}
      },"Estudio guardado para el equipo tratante.")}>Guardar estudio</button>
      {professionals.length>0&&<div className="space-x-2 border-t pt-4"><select className={control} aria-label="Colega para derivación" value={pro} onChange={e=>setPro(e.target.value)}><option value="">Derivar a un colega</option>{professionals.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select>
      <button disabled={busy||!pro} className={control} onClick={()=>act(async()=>{await staffRequest("/clinic/team",{patient:person.id,professional:+pro,grant:true});},"Colega autorizado para esta ficha.")}>Dar acceso a esta ficha</button></div>}</>}
    </>}</section>;
}

function MyWorkspace(){
  const [data,setData]=useState<Workspace|null>(null);
  const [selected,setSelected]=useState(0);
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  useEffect(()=>{staffRequest<Workspace>("/clinic/me").then(r=>{setData(r);if(r.role==="patient")setSelected(r.patients[0]?.id??0);}).catch(e=>setStatus(e.message));},[]);
  const [request,setRequest]=useState("");
  const [email,setEmail]=useState("");
  const requestKey=useRef("");
  async function patientAction(kind:"request"|"email"){
    setBusy(true);
    try{
      if(kind==="request"){
        requestKey.current ||= crypto.randomUUID();
        await staffRequest("/clinic/requests",{message:request,request_id:requestKey.current});
        setRequest("");requestKey.current="";setStatus("Recepción recibió tu pedido de turno.");
      }else{
        await staffRequest("/clinic/contact",{email});
        setData(await staffRequest<Workspace>("/clinic/me"));setEmail("");setStatus("Correo de contacto actualizado.");
      }
    }catch(e){setStatus(e instanceof Error?e.message:"Error al guardar");}finally{setBusy(false);}
  }
  const patient=data?.role==="patient";
  const person=data?.patients.find(p=>p.id===selected);
  async function visit(id:number,action:string){
    if(action==="cancel"&&!window.confirm("¿Querés cancelar este turno?"))return;
    setBusy(true);
    try{await staffRequest("/clinic/visits/"+id,{action});setData(await staffRequest<Workspace>("/clinic/me"));setStatus(action==="change"?"Recepción recibió tu solicitud. Conservás el turno hasta que se reprograme.":"Turno actualizado.");}
    catch(e){setStatus(e instanceof Error?e.message:"Error al actualizar");}finally{setBusy(false);}
  }
  return <main className="mx-auto max-w-5xl space-y-5 p-6"><h1 className="text-3xl font-semibold">{patient?"Mis turnos y documentos":"Mi consultorio"}</h1>
    <p role="status">{status}</p>{data&&!data.linked&&<p>Tu cuenta todavía necesita una ficha vinculada. Administración puede asignarla desde Accesos.</p>}
    {data?.linked&&<><section className={box}><h2 className="text-xl font-semibold">Mis turnos</h2>
      {!data.visits.length&&<p>Todavía no tenés turnos registrados.</p>}{data.visits.map(v=><div className="flex flex-wrap items-center gap-3 border-t py-2" key={v.id}>
      <strong>{date(v.start,data.timezone)}</strong><span>{patient?v.professional.name:v.patient.name} · {labels[v.status]??v.status}</span>
      {!patient&&data.patients.some(p=>p.id===v.patient.id)&&<button className={control} onClick={()=>setSelected(v.patient.id)}>Abrir ficha</button>}
      {patient&&new Date(v.start)>new Date()&&["scheduled","confirmed"].includes(v.status)&&<>
      {v.status==="scheduled"&&<button className={control} disabled={busy} onClick={()=>visit(v.id,"confirm")}>Confirmar</button>}
      <button className={control} disabled={busy} onClick={()=>visit(v.id,"change")}>Pedir cambio</button>
      <button className={control} disabled={busy} onClick={()=>visit(v.id,"cancel")}>Cancelar turno</button></>}</div>)}</section>
      {patient&&<section className={box}><h2 className="font-semibold">Contactar a recepción</h2>
        <label className="block">Pedido de turno <input className={control} value={request} maxLength={500} placeholder="Prestación y horario preferido" onChange={e=>{setRequest(e.target.value);requestKey.current="";}}/></label>
        <button className={control} disabled={busy||!request.trim()} onClick={()=>patientAction("request")}>Solicitar turno</button>
        <label className="block">Correo de contacto <input type="email" className={control} value={email} placeholder={data.email??"Tu correo"} onChange={e=>setEmail(e.target.value)}/></label>
        <button className={control} disabled={busy||!email.trim()} onClick={()=>patientAction("email")}>Actualizar correo</button></section>}
      {!patient&&<section className={box}><h2 className="font-semibold">Mis pacientes</h2><select className={control} value={selected} aria-label="Elegir ficha" onChange={e=>setSelected(+e.target.value)}><option value={0}>Elegir ficha</option>{data.patients.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></section>}
      {person&&<RecordView key={person.id} zone={data.timezone} person={person} patient={patient} professionals={data.professionals}/>}</>}
    </main>;
}
export default function Page(){return <AppShell><MyWorkspace/></AppShell>;}
