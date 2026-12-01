"use client";

import {useEffect,useState} from "react";
import {patientReminder,type PatientAnswer,type PatientPreview} from "@/lib/api";

const receipts:Record<PatientAnswer,string>={
  confirm:"Tu asistencia está confirmada.",
  change:"Recepción recibió tu pedido de cambio. Conservás el horario original hasta acordar otro.",
  cancel:"Tu turno quedó cancelado. El horario volvió a la agenda.",
};

export default function PatientPage(){
  const [token,setToken]=useState("");
  const [visit,setVisit]=useState<PatientPreview|null>(null);
  const [error,setError]=useState("");
  const [review,setReview]=useState(false);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    let serial=0;

    async function load(){
      const id=++serial; const key=window.location.hash.slice(1);
      setToken("");setVisit(null);setError("");setReview(false);
      if(!key){setError("Abrí el enlace completo que te envió el consultorio.");return;}
      try{
        const preview=await patientReminder<PatientPreview>(key);
        if(serial===id){setToken(key);setVisit(preview);}
      }catch(e){if(serial===id)setError(e instanceof Error?e.message:"No se pudo cargar el turno.");}
    }
    void load();
    window.addEventListener("hashchange",load);
    return ()=>{serial++;window.removeEventListener("hashchange",load);};
  },[]);
  async function reply(action:PatientAnswer){
    if(busy||!visit)return;
    setBusy(true);setError("");
    try{
      const receipt=await patientReminder<{answer:PatientAnswer}>(token,action);
      setVisit({...visit,answer:receipt.answer,cancelled:receipt.answer==="cancel"});
      setReview(false);
    }catch(e){setError(e instanceof Error?e.message:"Revisá la conexión antes de volver a intentar.");}
    finally{setBusy(false);}
  }
  const button="rounded-lg border px-4 py-3 text-left font-medium disabled:opacity-50";
  return <main className="min-h-screen bg-zinc-50 p-5 text-zinc-950 sm:pt-16"><article className="mx-auto max-w-md rounded-2xl border bg-white p-6">
    <p className="font-medium text-emerald-800">OdontoBot</p><h1 className="my-4 text-3xl font-semibold">Tu turno</h1>
    {error&&<p role="alert" className="my-3 rounded-lg bg-red-50 p-3">{error}</p>}
    {!visit&&!error&&<p role="status">Consultando el horario…</p>}
    {visit&&<><p className="text-lg font-medium">{new Date(visit.start).toLocaleString("es-AR",{dateStyle:"full",timeStyle:"short",timeZone:visit.timezone})}</p>
      <p className="mt-1 text-zinc-600">Con {visit.professional}</p>
      {visit.answer&&<p role="status" className="my-4 rounded-lg bg-emerald-50 p-3">{receipts[visit.answer]}</p>}
      {!visit.cancelled&&<div className="mt-6 grid gap-3">{review?<><p>¿Querés liberar este horario? Otra persona podrá reservarlo.</p>
        <button className={button+" bg-red-700 text-white"} disabled={busy} onClick={()=>reply("cancel")}>Sí, cancelar mi turno</button>
        <button className={button} disabled={busy} onClick={()=>setReview(false)}>Conservar mi turno</button></>:<>
        {visit.answer!=="confirm"&&<button className={button+" bg-zinc-900 text-white"} disabled={busy} onClick={()=>reply("confirm")}>Confirmo mi asistencia</button>}
        {visit.answer!=="change"&&<button className={button} disabled={busy} onClick={()=>reply("change")}>Necesito cambiarlo</button>}
        <button className={button} disabled={busy} onClick={()=>setReview(true)}>Cancelar turno</button></>}</div>}
    </>}
  </article></main>;
}
