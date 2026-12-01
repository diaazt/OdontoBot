"use client";

import Link from "next/link";
import {useEffect, useState} from "react";
import AppShell from "@/components/app-shell";
import {staffRequest} from "@/lib/api";

type Scenario = {
  title:string; passed:boolean; expected:string; messages:string[]; replies:string[];
  created:number; removed:number; cases:number;
};
type Report = {enabled:boolean; can_manage:boolean; results:Scenario[]};

function Simulator() {
  const [report,setReport] = useState<Report|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  useEffect(() => {
    let mounted = true;
    staffRequest<Report>("/ai-reception/simulator")
      .then(data => {if (mounted) setReport(data);})
      .catch(e => {if (mounted) setError(e.message);});
    return () => {mounted = false;};
  }, []);

  async function perform(action:"run"|"activate") {
    setBusy(true);
    setError("");
    try {
      setReport(await staffRequest<Report>("/ai-reception/simulator/"+action, {}));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la operación.");
      try {setReport(await staffRequest<Report>("/ai-reception/simulator"));} catch {setReport(null);}
    } finally {setBusy(false);}
  }
  const results = report?.results ?? [];
  const passed = results.filter(row => row.passed).length;
  return <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-8">
    <Link href="/ai-reception" className="text-sm text-violet-700 underline">Volver a AI Reception</Link>
    <header><h1 className="mt-3 text-3xl font-semibold">Simulador de conversaciones</h1>
      <p className="mt-2 text-zinc-600">Probá cómo interpreta los mensajes, guarda reservas y deriva pedidos con pacientes y horarios ficticios.</p></header>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}
    {!report && !error && <p role="status">Cargando la última verificación…</p>}
    {report && <section className="rounded-xl border bg-white p-5">
      <h2 className="text-lg font-semibold">AI Reception {report.enabled ? "activa" : "pendiente de activación"}</h2>
      <p aria-live="polite" className="my-2">{busy ? "Procesando…" : results.length ? passed+" de "+results.length+" escenarios aprobados." : "Esta versión todavía necesita una verificación."}</p>
      {report.can_manage ? <div className="mt-4 flex flex-wrap gap-3">
        <button disabled={busy} onClick={()=>perform("run")} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-50">Ejecutar 20 escenarios</button>
        <button disabled={busy || report.enabled || !results.length || passed!==results.length} onClick={()=>perform("activate")} className="rounded-lg bg-violet-700 px-4 py-2 font-medium text-white disabled:opacity-40">Activar AI Reception</button>
      </div> : <p className="text-sm text-zinc-600">Un administrador puede ejecutar las pruebas y activar la recepción.</p>}
    </section>}
    {results.map(row=><details key={row.title} className="rounded-lg border bg-white p-4">
      <summary className="cursor-pointer font-medium">{row.title}<span className={row.passed ? "ml-3 text-sm text-green-700":"ml-3 text-sm text-red-700"}>{row.passed ? "Aprobado":"Falló"}</span></summary>
      <p className="my-3 text-sm text-zinc-600">{row.expected}</p>
      <h3 className="font-semibold">Mensajes de prueba</h3><ol className="list-decimal pl-5">{row.messages.map((m,i)=><li key={i}>{m}</li>)}</ol>
      <h3 className="mt-3 font-semibold">Resultado de recepción</h3>{row.replies.map((r,i)=><p key={i}>{r}</p>)}
      <h3 className="mt-3 font-semibold">Cambios observados</h3>
      <p>{row.created} filas de turno nuevas o modificadas · {row.removed} filas anteriores reemplazadas o eliminadas · {row.cases} derivaciones nuevas</p>
    </details>)}
  </main>;
}

export default function Page() {return <AppShell><Simulator/></AppShell>;}
