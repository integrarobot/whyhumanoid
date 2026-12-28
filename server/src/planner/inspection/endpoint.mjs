// Disabled until explicitly mounted. Only trusted host dependencies, never a grant from a form.
import {handle,primary} from './access.mjs';
const reply=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export function traceEndpoint({enabled=false,origin,authenticate,...rights}){
 return async (request,binding)=>{
  if(enabled!==true)return reply({},404);
  try{
   const url=new URL(request.url);
   const m=/^\/v1\/planner\/cases\/(case_[\w-]{6,64})\/inspection\/(view|recent|consent|use|receipt|withdraw|recover)$/.exec(url.pathname);
   if(!m||url.search||request.method!=='POST'||request.headers.get('origin')!==origin||
     request.headers.has('authorization')||request.headers.get('content-type')!=='application/json')throw Error();
   if(typeof binding.withSession!=='function')throw Error();const db=primary(binding);
   const session=await authenticate(request,db,Math.floor(Date.now()/1000),{cookie:true});
   if(session?.via!=='cookie'||session.kind!=='session')throw Error();
   let n=0,raw='';const decoder=new TextDecoder('utf-8',{fatal:true});
   const reader=request.body.getReader();
   for(;;){
    const {done,value}=await reader.read();if(done)break;
    n+=value.length;if(n>2048){await reader.cancel();throw Error()}
    raw+=decoder.decode(value,{stream:true});
   }
   const b=JSON.parse(raw+decoder.decode());
   if(m[1]!==b.id||Object.keys(b).some(k=>!(k==='cursor'&&m[2]==='recent')&&!['action','ticket','digest','output','view','id','renew'].includes(k)))throw Error();
   const result=await handle(db,session,m[2],b,rights);
   return result instanceof Response?result:reply(result)
  }catch{return reply({error:'Trace unavailable'},403)}
 }
}
