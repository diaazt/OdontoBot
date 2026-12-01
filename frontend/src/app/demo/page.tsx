import {notFound} from "next/navigation";
import Demo from "./roles";

export default function Page(){
  if(process.env.NEXT_PUBLIC_LOCAL_DEMO!=="1")notFound();
  return <Demo/>;
}
