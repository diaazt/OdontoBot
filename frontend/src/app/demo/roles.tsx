"use client";
import {useState} from "react";

const roles=[
  {id:"secretary",name:"Recepción",task:"Abrí la agenda y encontrá la limpieza que pidió Ana por WhatsApp."},
  {id:"professional",name:"Julia · Odontóloga",task:"Abrí la ficha de Ana, registrá la evolución y compartí el estudio de ejemplo."},
  {id:"patient",name:"Ana · Paciente",task:"Consultá tu turno y abrí la imagen que Julia compartió con vos."},
];

export default function Demo(){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function enter(role:string){
    setBusy(true);setError("");
    try{
      const response=await fetch(process.env.NEXT_PUBLIC_API_URL+"/local-demo/session/"+role,{method:"POST"});
      if(!response.ok) throw new Error("No se pudo abrir la sesión de prueba.");
      const result=await response.json();
      sessionStorage.setItem("odontobot_access_token",result.access_token);
      window.location.assign(role==="secretary"?"/agenda?dia="+result.day:"/consultorio");
    }catch(e){setError(e instanceof Error?e.message:"La demo no está disponible.");setBusy(false);}
  }
  return <main className="min-h-screen bg-zinc-50 px-6 py-16 text-zinc-950"><div className="mx-auto max-w-4xl">
    <p className="font-medium text-violet-700">OdontoBot · Consultorio de prueba</p>
    <h1 className="mt-4 text-4xl font-semibold">Una visita, tres perfiles</h1>
    <p className="mt-3 text-zinc-600">Ana reservó una limpieza con Julia. Elegí un perfil para recorrer esa misma visita con sus permisos.</p>
    <div className="mt-8 grid gap-4 md:grid-cols-3">{roles.map(role=><section key={role.id} className="flex flex-col rounded-xl border bg-white p-5">
    <h2 className="font-semibold">{role.name}</h2><p className="my-3 flex-1 text-sm leading-6">{role.task}</p>
    <button disabled={busy} onClick={()=>enter(role.id)} className="rounded-lg bg-violet-700 px-3 py-2 font-medium text-white">Entrar como {role.name}</button>
    </section>)}</div><p role="alert" className="mt-4">{error}</p></div></main>;
}
