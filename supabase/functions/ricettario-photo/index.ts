// Shared recipe gallery. No public storage write permission, code checked server-side.
const ORIGIN='https://ilboccia94.github.io';
const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'content-type, apikey, x-import-code','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'};
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:cors});
const enc=new TextEncoder();
async function validCode(provided:string,expected:string){
 if(expected.length<12||provided.length>128)return false;
 const a=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(provided))),b=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(expected)));
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return reply(405,{error:'Metodo non consentito.'});
 if(req.headers.get('origin')&&req.headers.get('origin')!==ORIGIN)return reply(403,{error:'Origine non consentita.'});
 if(!await validCode(req.headers.get('x-import-code')||'',Deno.env.get('RICETTARIO_IMPORT_CODE')||''))return reply(401,{error:'Codice non valido.'});
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!url||!key)return reply(503,{error:'Servizio non configurato.'});
 const auth={apikey:key,Authorization:'Bearer '+key};
 try{
  const reader=req.body?.getReader();if(!reader)return reply(400,{error:'Dati mancanti.'});
  const dec=new TextDecoder();let size=0,raw='';
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>970000){await reader.cancel();return reply(413,{error:'Foto troppo grande.'});}raw+=dec.decode(value,{stream:true});}raw+=dec.decode();
  const body=JSON.parse(raw),recipe=String(body.recipe_id||''),id=String(body.photo_id||'');
  if(!/^[a-zA-Z0-9_-]{1,160}$/.test(recipe)||!uuid.test(id))return reply(400,{error:'Ricetta o foto non valida.'});
  const exists=await fetch(url+'/rest/v1/ricettario_recipe_ids?id=eq.'+encodeURIComponent(recipe)+'&removed=eq.false&select=id',{headers:auth});
  if(!exists.ok||!(await exists.json()).length)return reply(404,{error:'Ricetta non trovata o non ancora sincronizzata.'});
  // Covers use a separate immutable name and do not create gallery events.
  if(body.action==='cover'){
   if(typeof body.jpeg!=='string')return reply(400,{error:'Foto mancante.'});
   const bytes=Uint8Array.from(atob(body.jpeg),c=>c.charCodeAt(0));
   if(bytes.length<4||bytes.length>700000||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)return reply(400,{error:'Serve una foto JPEG valida entro 700 KB.'});
   const path=recipe+'/cover-'+id+'.jpg';
   const upload=await fetch(url+'/storage/v1/object/ricettario-photos/'+path,{method:'POST',headers:{...auth,'Content-Type':'image/jpeg','x-upsert':'false','Cache-Control':'3600'},body:bytes});
   if(!upload.ok)return reply(502,{error:'Caricamento non riuscito.'});
   return reply(200,{ok:true,url:url+'/storage/v1/object/public/ricettario-photos/'+path});
  }
  const path=recipe+'/'+id+'.jpg';
  const event={event_id:crypto.randomUUID(),recipe_id:recipe,kind:'photo_add',photo_id:id,caption:String(body.caption||'').trim().slice(0,180)};
  const lookup=await fetch(url+'/rest/v1/ricettario_activity_events?recipe_id=eq.'+encodeURIComponent(recipe)+'&photo_id=eq.'+id+'&select=kind&order=sequence.desc&limit=1',{headers:auth});
  if(!lookup.ok)return reply(503,{error:'Galleria non disponibile.'});
  const previous=(await lookup.json())[0]?.kind;
  const append=async(data:Record<string,unknown>)=>fetch(url+'/rest/v1/ricettario_activity_events',{method:'POST',headers:{...auth,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify(data)});
  if(body.action==='remove'){
   if(previous!=='photo_add')return reply(200,{ok:true});
   const result=await append({...event,kind:'photo_remove',caption:null});if(!result.ok)return reply(502,{error:'Impossibile rimuovere la foto.'});
   // The gallery is authoritative. Remove the object once the tombstone is recorded.
   await fetch(url+'/storage/v1/object/ricettario-photos/'+path,{method:'DELETE',headers:auth}).catch(()=>{});
   return reply(200,{ok:true});
  }
  if(body.action!=='upload'||typeof body.jpeg!=='string')return reply(400,{error:'Foto mancante.'});
  if(previous==='photo_add')return reply(200,{ok:true});
  if(previous==='photo_remove')return reply(409,{error:'Identificativo già utilizzato.'});
  const bytes=Uint8Array.from(atob(body.jpeg),c=>c.charCodeAt(0));
  if(bytes.length<4||bytes.length>700000||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)return reply(400,{error:'Serve una foto JPEG valida entro 700 KB.'});
  const upload=await fetch(url+'/storage/v1/object/ricettario-photos/'+path,{method:'POST',headers:{...auth,'Content-Type':'image/jpeg','x-upsert':'false','Cache-Control':'3600'},body:bytes});
  if(!upload.ok)return reply(502,{error:'Caricamento non riuscito.'});
  const result=await append(event);
  if(!result.ok){await fetch(url+'/storage/v1/object/ricettario-photos/'+path,{method:'DELETE',headers:auth}).catch(()=>{});return reply(502,{error:'Salvataggio della galleria non riuscito.'});}
  return reply(200,{ok:true});
 }catch{return reply(400,{error:'Foto o richiesta non valida.'});}
});

