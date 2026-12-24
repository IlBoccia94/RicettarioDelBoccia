'use strict';
(function(){
 const core=window.RecipeIntelligence,cfg=window.RICETTARIO_SYNC_CONFIG,key='ricettario-activity-v1';
 const endpoint=cfg.url+'/rest/v1/ricettario_activity_events',headers={apikey:cfg.publishableKey};
 let cache=[],pending=[],inFlight=false,queued=false,loaded=false,status='In attesa di sincronizzazione',lastRender='',timer;
 try{const data=JSON.parse(localStorage.getItem(key)||'{}');cache=Array.isArray(data.cache)?data.cache:[];pending=Array.isArray(data.pending)?data.pending:[];loaded=data.loaded===true;}catch{}
 function persist(){try{localStorage.setItem(key,JSON.stringify({cache,pending,loaded}));return true;}catch{toast('Memoria locale piena: non chiudere l’app prima della sincronizzazione.');return false;}}
 const getMap=()=>core.activity([...cache,...pending],state.favorites);
 let map=getMap(),legacySig=JSON.stringify(state.favorites);
 function get(id){const sig=JSON.stringify(state.favorites);if(legacySig!==sig){legacySig=sig;map=getMap();}return map.get(id)||core.blank();}
 function refresh(force=false){map=getMap();legacySig=JSON.stringify(state.favorites);
  const sig=JSON.stringify([...map]);if(force||sig!==lastRender){lastRender=sig;
   if(!$('catalog').hidden&&state.catalogReady)renderCatalog();
   else if(!$('detail').hidden&&selectedId){const r=recipes().find(x=>x.id===selectedId);if(r){const area=$('activity-detail');if(area)area.innerHTML=detail(r);}}
   window.Extras?.refreshStats();window.Extras?.refreshAlternatives();
  }
  const el=$('activity-status');if(el)el.textContent=status+(pending.length?' · '+pending.length+' in coda':'');
 }
 async function request(url,options={}){const res=await fetch(url,{...options,headers:{...headers,...options.headers},cache:'no-store',signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error('HTTP '+res.status);return res;}
 async function sync(){
  if(inFlight){queued=true;return;}if(!navigator.onLine){status='Attività offline';refresh();return;}
  inFlight=true;queued=false;
  try{
   // Post one at a time; each UUID is idempotent and can survive connection loss.
   while(pending.length){
    const e=pending[0];await request(endpoint+'?on_conflict=event_id',{method:'POST',headers:{'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(e)});
    cache.push(e);pending.shift();persist();
   }
   const next=[];let offset=0;
   while(true){const result=await request(endpoint+'?select=*&order=sequence.asc&offset='+offset+'&limit=500');const page=await result.json();if(!Array.isArray(page))throw Error('Risposta non valida');next.push(...page);if(page.length<500)break;offset+=page.length;}
   cache=next;loaded=true;persist();status='Attività sincronizzate';
  }catch{status='Attività offline / sincronizzazione in attesa';}
  finally{inFlight=false;refresh();if(queued){queued=false;clearTimeout(timer);timer=setTimeout(sync,550);}}
 }
 function enqueue(id,kind,fields={}){
  if(!recipes().some(r=>r.id===id))return false;
  const e={event_id:crypto.randomUUID(),recipe_id:id,kind,...fields};
  pending.push(e);persist();status='Sincronizzazione attività…';refresh(true);sync();return true;
 }
 function change(id,kind,value){return enqueue(id,kind,kind==='cook'?{}:{value});}
 function saveAlternative(id,key,entry){
  const r=recipes().find(r=>r.id===id);if(!r?.ingredients.some(i=>core.ingredientKey(i.name)===key))return false;
  const name=String(entry.name||'').trim(),quantity=String(entry.quantity||'').trim(),note=String(entry.note||'').trim();
  if(!name||name.length>200||quantity.length>100||note.length>500)return false;
  const alternative_id=entry.id||crypto.randomUUID();
  if(entry.id&&!get(id).alternatives.some(a=>a.id===entry.id&&a.key===key))return false;
  return enqueue(id,'alternative_set',{ingredient_key:key,alternative_id,alternative_name:name,alternative_quantity:quantity,alternative_note:note});
 }
 function removeAlternative(id,key,altId){
  if(!get(id).alternatives.some(a=>a.id===altId&&a.key===key))return false;
  return enqueue(id,'alternative_remove',{ingredient_key:key,alternative_id:altId});
 }
 const thumb='<span class="thumb-glyph" aria-hidden="true">👍︎</span>';
 function controls(id){const a=get(id),b=a.boccia,l=a.letizia;return '<div class="approval-row"><button type="button" class="tried-toggle '+(a.tried?'is-tried':'')+'" data-favorite="'+safeText(id)+'" aria-pressed="'+a.tried+'">'+(a.tried?'✓ Provata':'○ Da provare')+'</button><button type="button" class="vote boccia '+(b?'approved':'')+'" aria-label="Pollice in su di Boccia" title="Boccia" data-vote="boccia" data-id="'+safeText(id)+'" aria-pressed="'+b+'">'+thumb+' <span>Boccia</span></button><button type="button" class="vote letizia '+(l?'approved':'')+'" aria-label="Pollice in su di Letizia" title="Letizia" data-vote="letizia" data-id="'+safeText(id)+'" aria-pressed="'+l+'">'+thumb+' <span>Letizia</span></button></div>';}
 function photoURL(id,p){return cfg.url+'/storage/v1/object/public/ricettario-photos/'+encodeURIComponent(id)+'/'+encodeURIComponent(p.id)+'.jpg';}
 function detail(r){const a=get(r.id);return '<div class="activity-panel"><div class="activity-summary">'+controls(r.id)+'<div class="cook-count"><span>'+a.cooks+' '+(a.cooks===1?'volta cucinata':'volte cucinata')+'</span><button class="button subtle" type="button" data-cooked="'+safeText(r.id)+'">＋ L’ho cucinata!</button></div>'+(a.boccia&&a.letizia?'<strong class="dual-favorite">♥ Approvata da entrambi · Preferiti</strong>':'')+'</div><section class="personal-gallery"><div class="panel-head"><h2>Le nostre foto</h2><button class="button subtle" type="button" data-photo-upload="'+safeText(r.id)+'">＋ Aggiungi foto</button></div>'+(a.photos.length?'<div class="personal-photos">'+a.photos.map(p=>'<figure><a href="'+safeText(photoURL(r.id,p))+'" target="_blank" rel="noopener"><img src="'+safeText(photoURL(r.id,p))+'" alt="'+safeText(p.caption||'Foto personale di '+r.title)+'" loading="lazy"></a><figcaption>'+safeText(p.caption)+' <button type="button" class="text-button" data-photo-remove="'+safeText(p.id)+'" data-id="'+safeText(r.id)+'" aria-label="Rimuovi foto">Rimuovi</button></figcaption></figure>').join('')+'</div>':'<p class="muted">Ancora nessuna foto del vostro risultato.</p>')+'</section></div>';}
 function cooked(id,ask=true){if(ask&&!confirm('Registrare una nuova volta in cui avete cucinato questa ricetta?'))return;change(id,'cook');toast('Una cucinata in più!');}
 document.addEventListener('click',e=>{const b=e.target.closest('[data-vote],[data-cooked],[data-photo-upload],[data-photo-remove]');if(!b)return;
  if(b.dataset.vote){change(b.dataset.id,b.dataset.vote,!get(b.dataset.id)[b.dataset.vote]);}
  else if(b.dataset.cooked)cooked(b.dataset.cooked);
  else if(b.dataset.photoUpload)openPhoto(b.dataset.photoUpload);
  else if(b.dataset.photoRemove)openPhoto(b.dataset.id,b.dataset.photoRemove);
 });
 function openPhoto(id,removeId=null){const d=$('photo-dialog');d.dataset.recipe=id;d.dataset.remove=removeId||'';$('photo-title').textContent=removeId?'Rimuovi foto':'Aggiungi una nostra foto';$('photo-file-fields').hidden=!!removeId;$('photo-file').required=!removeId;$('photo-file').value='';$('photo-caption').value='';$('photo-error').textContent='';$('photo-submit').textContent=removeId?'Rimuovi foto':'Carica foto';$('photo-code').value=$('import-code')?.value||'';d.showModal();}
 async function compress(file){if(!file||file.size>30*1024*1024)throw Error('Scegli una foto fino a 30 MB.');let image,objectUrl;
  try{if(window.createImageBitmap)try{image=await createImageBitmap(file);}catch{}if(!image){objectUrl=URL.createObjectURL(file);image=new Image();image.src=objectUrl;await image.decode();}
   const scale=Math.min(1,1400/Math.max(image.width,image.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
   for(let q=.83;q>=.35;q-=.1){const data=canvas.toDataURL('image/jpeg',q).split(',')[1];if(data&&data.length<=920000)return data;}throw Error('Foto troppo grande anche dopo la compressione.');
  }finally{image?.close?.();if(objectUrl)URL.revokeObjectURL(objectUrl);}
 }
 async function uploadCover(recipe_id,file,code){
  if(!navigator.onLine)throw Error('Serve una connessione per caricare la foto.');
  if(!code||code.length<12)throw Error('Inserisci il codice condiviso di caricamento.');
  const photo_id=crypto.randomUUID(),jpeg=await compress(file);
  const response=await fetch(cfg.url+'/functions/v1/ricettario-photo',{method:'POST',headers:{...headers,'Content-Type':'application/json','x-import-code':code},body:JSON.stringify({action:'cover',recipe_id,photo_id,jpeg}),signal:AbortSignal.timeout(30000)});
  const data=await response.json();
  if(!response.ok||!data.ok)throw Error(data.error||'Caricamento non riuscito.');
  const expected=cfg.url+'/storage/v1/object/public/ricettario-photos/'+encodeURIComponent(recipe_id)+'/cover-'+photo_id+'.jpg';
  if(data.url!==expected)throw Error('Risposta del caricamento non valida.');
  return expected;
 }
 $('close-photo').onclick=()=>$('photo-dialog').close();
 $('photo-form').onsubmit=async e=>{e.preventDefault();const d=$('photo-dialog'),b=$('photo-submit'),err=$('photo-error');b.disabled=true;err.textContent='';
  try{if(!navigator.onLine)throw Error('Serve una connessione per caricare o rimuovere foto.');
   const remove=d.dataset.remove,photo_id=remove||crypto.randomUUID();
   const body={action:remove?'remove':'upload',recipe_id:d.dataset.recipe,photo_id,caption:$('photo-caption').value,...(!remove?{jpeg:await compress($('photo-file').files[0])}:{})};
   const res=await fetch(cfg.url+'/functions/v1/ricettario-photo',{method:'POST',headers:{...headers,'Content-Type':'application/json','x-import-code':$('photo-code').value},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
   const data=await res.json();if(!res.ok||!data.ok)throw Error(data.error||'Salvataggio non riuscito.');
   $('photo-code').value='';d.close();toast(remove?'Foto rimossa.':'Foto aggiunta!');sync();
  }catch(e){err.textContent=e.message||'Operazione non riuscita.';}finally{b.disabled=false;}
 };
 window.Activity={get,change,uploadCover,saveAlternative,removeAlternative,controls,detail,cooked,sync,backup:()=>[...cache,...pending]};
 window.addEventListener('online',sync);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync();});$('sync-now').addEventListener('click',sync);
 setInterval(sync,20000);setTimeout(sync,100);refresh();
})();

