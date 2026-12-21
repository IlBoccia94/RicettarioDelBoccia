'use strict';
(function(){
 const P=window.PantryCore,cfg=window.RICETTARIO_SYNC_CONFIG,key='ricettario-pantry-shared-v1',legacyKey='ricettario-pantry-v1';
 const endpoint=cfg.url+'/rest/v1/ricettario_pantry_events';
 let cache=[],pending=[],loaded=false,migrated=false,legacy=[],status='Dispensa in attesa di sincronizzazione',inFlight=false,queued=false,timer;
 try{const data=JSON.parse(localStorage.getItem(key)||'{}');cache=Array.isArray(data.cache)?data.cache:[];pending=Array.isArray(data.pending)?data.pending:[];loaded=data.loaded===true;migrated=data.migrated===true;}catch{}
 if(!migrated)try{legacy=JSON.parse(localStorage.getItem(legacyKey)||'[]').filter(x=>typeof x==='string'&&x.trim()&&x.length<=200).slice(0,100);}catch{}
 function persist(){try{localStorage.setItem(key,JSON.stringify({cache,pending,loaded,migrated}));return true;}catch{toast('Memoria locale piena: non chiudere l’app prima della sincronizzazione.');return false;}}
 function stateMap(){return P.eventMap([...cache,...pending]);}
 function items(){const map=stateMap();if(!migrated)for(const name of legacy){const k=P.key(name);if(k&&!map.has(k))map.set(k,{key:k,name,quantity:'',expires:''});}return [...map.values()].filter(Boolean).sort((a,b)=>a.name.localeCompare(b.name,'it'));}
 function refresh(){window.Extras?.refreshPantry?.();}
 function statusText(){return status+(pending.length?' · '+pending.length+' in coda':'');}
 function event(kind,itemKey,data={}){return {event_id:crypto.randomUUID(),item_key:itemKey,kind,...data};}
 function commit(events){pending.push(...events);persist();status='Sincronizzazione dispensa…';refresh();sync();return true;}
 function save(entry,previousKey=''){
  const name=String(entry.name||'').trim(),quantity=String(entry.quantity||'').trim(),expires=String(entry.expires||''),itemKey=P.key(name);
  if(!itemKey||name.length>200||quantity.length>80||(expires&&!P.validDate(expires)))return false;
  const existing=items().find(i=>i.key===itemKey);
  if(existing&&previousKey!==itemKey)return false;
  const ev=[];if(previousKey&&previousKey!==itemKey){if(!items().some(i=>i.key===previousKey))return false;ev.push(event('remove',previousKey));}
  ev.push(event('set',itemKey,{name,quantity:quantity||null,expires:expires||null}));return commit(ev);
 }
 function remove(itemKey){if(!items().some(i=>i.key===itemKey))return false;return commit([event('remove',itemKey)]);}
 async function request(url,options={}){const res=await fetch(url,{...options,headers:{apikey:cfg.publishableKey,...options.headers},cache:'no-store',signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error('HTTP '+res.status);return res;}
 async function read(){const next=[];for(let offset=0;;offset+=500){const res=await request(endpoint+'?select=*&order=sequence.asc&offset='+offset+'&limit=500');const page=await res.json();if(!Array.isArray(page))throw Error('Risposta dispensa non valida');next.push(...page);if(page.length<500)return next;}}
 async function sync(){
  if(inFlight){queued=true;return;}if(!navigator.onLine){status='Dispensa offline';refresh();return;}
  inFlight=true;queued=false;
  try{
   if(!migrated){
    cache=await read();const known=stateMap();
    // Import each old local chip once, without resurrecting an item deleted on the other phone.
    for(const name of legacy){const k=P.key(name);if(k&&!known.has(k)){const e=event('set',k,{name,quantity:null,expires:null});pending.push(e);known.set(k,true);}}
    migrated=true;persist();
   }
   while(pending.length){
    const e=pending[0];await request(endpoint+'?on_conflict=event_id',{method:'POST',headers:{'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(e)});
    cache.push(e);pending.shift();persist();
   }
   cache=await read();loaded=true;persist();status='Dispensa sincronizzata';
  }catch{status='Dispensa offline / sincronizzazione in attesa';}
  finally{inFlight=false;refresh();if(queued){queued=false;clearTimeout(timer);timer=setTimeout(sync,550);}}
 }
 window.Pantry={items,save,remove,sync,status:statusText,loaded:()=>loaded,backup:()=>[...cache,...pending]};
 window.addEventListener('online',sync);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync();});$('sync-now')?.addEventListener('click',sync);
 // Fetch on first use, then periodically while the app is visible; no server cost beyond the existing project.
 setInterval(()=>{if(document.visibilityState==='visible')sync();},20000);setTimeout(sync,150);
})();
