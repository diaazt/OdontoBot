"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/app-shell";
import { getActivityReport } from "@/lib/api";
import type { ActivityDay } from "@/lib/api";

const columns = [
  ["scheduled", "Por confirmar"], ["confirmed", "Confirmados"], ["completed", "Atendidos"],
  ["cancelled", "Cancelados"], ["no_show", "Ausentes"],
  ["recovered","Huecos cubiertos"], ["recovered_attended","Recuperados y atendidos"],
] as const;

function localDate(date: Date) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");
}

export default function ReportsPage() {
  return <AppShell><Report /></AppShell>;
}

function Report() {
  const [range, setRange] = useState(() => {
    const today = new Date();
    return {start:localDate(new Date(today.getFullYear(),today.getMonth(),1)), end:localDate(today)};
  });
  const [days, setDays] = useState<ActivityDay[]>([]);
  const [zone, setZone] = useState("");
  const [message, setMessage] = useState("Cargando informe…");
  useEffect(() => {
    const token = sessionStorage.getItem("odontobot_access_token");
    if (!token || !range.start || !range.end) return;
    let current = true;
    getActivityReport(token,range.start,range.end).then(report => {
      if (!current) return;
      setDays(report.days);
      setZone(report.timezone);
      setMessage(report.days.length ? "" : "No hay turnos en este período.");
    }).catch((err: Error) => { if (current) setMessage(err.message); });
    return () => { current=false; };
  }, [range]);

  function exportCsv() {
    const rows = [["Fecha", ...columns.map(([,name])=>name)],
      ...days.map(day=>[day.date,...columns.map(([key])=>day[key])])];
    const url=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(row=>row.join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
    const link=document.createElement("a");
    link.href=url; link.download="OdontoBot-"+range.start+"-"+range.end+".csv"; link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="mx-auto max-w-6xl p-6 lg:p-10">
    <h1 className="text-3xl font-semibold tracking-tight">Actividad del consultorio</h1>
    <p className="mt-2 text-zinc-600">Turnos por fecha de atención y estado actual. Se excluyen los de la papelera.</p>
    <div className="my-6 flex flex-wrap items-end gap-4">
      {(["start","end"] as const).map(key=><label key={key} className="grid gap-1 text-sm">{key==="start"?"Desde":"Hasta"}
        <input className="rounded-md border bg-white p-2" type="date" value={range[key]} onChange={event=>{
          if(event.target.value){setMessage("Cargando informe…");setRange({...range,[key]:event.target.value});}
        }}/></label>)}
      <button className="rounded-md bg-zinc-900 px-4 py-2 text-white disabled:opacity-40" disabled={Boolean(message)} onClick={exportCsv}>Exportar CSV</button>
    </div>
    {message ? <p role="status" className="rounded-xl border bg-white p-6">{message}</p> :
    <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full whitespace-nowrap text-left text-sm">
      <caption className="p-4 text-left">Zona horaria del consultorio · {zone}</caption>
      <thead><tr>{["Fecha",...columns.map(([,name])=>name)].map(label=><th className="border-b p-3" key={label}>{label}</th>)}</tr></thead>
      <tbody>{days.map(day=><tr key={day.date}><th className="p-3 font-medium">{day.date.split("-").reverse().join("/")}</th>
        {columns.map(([key])=><td className="p-3" key={key}>{day[key]}</td>)}</tr>)}</tbody>
      <tfoot><tr><th className="border-t p-3">Total</th>{columns.map(([key])=><td className="border-t p-3 font-semibold" key={key}>{days.reduce((sum,day)=>sum+day[key],0)}</td>)}</tr></tfoot>
    </table></div>}
  </section>;
}
