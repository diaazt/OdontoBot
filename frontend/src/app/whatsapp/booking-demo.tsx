"use client";
import {useState} from "react";
import {receptionRequest} from "@/lib/api";

type Step={message:string;reply:string;bookings:number};

export default function BookingDemo(){
  const [steps,setSteps]=useState<Step[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  async function run(){
    setLoading(true);
    setError("");
    try {
      const result=await receptionRequest<{turns:Step[]}>("/whatsapp-demo",{});
      setSteps(result.turns);
    }catch(e){setError(e instanceof Error?e.message:"No se pudo ejecutar la demo.");}
    finally{setLoading(false);}
  }
  return <section className="rounded-xl border bg-white p-5">
    <h2 className="font-semibold">Probar una reserva</h2>
    <p className="my-2 text-sm text-zinc-600">Ana pide una limpieza y confirma dos veces. Seguí el chat y el conteo de su agenda ficticia.</p>
    <button disabled={loading} onClick={run} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{loading?"Ejecutando…":steps.length?"Repetir demo":"Ejecutar demo"}</button>
    {error&&<p role="alert">{error}</p>}
    {steps.length>0&&<><p role="status" className="mt-4 font-semibold">Turnos en la agenda de prueba: {steps[steps.length-1].bookings}</p>
      <ol className="mt-3 space-y-3">{steps.map((step,i)=><li key={i} className="rounded-lg bg-zinc-50 p-3 text-sm">
        <p><strong>Ana</strong> · {step.message}</p><p className="mt-1 whitespace-pre-line"><strong>Recepción</strong> · {step.reply}</p>
        <p className="mt-1 text-zinc-600">Turnos guardados: {step.bookings}</p></li>)}</ol></>}
  </section>;
}
