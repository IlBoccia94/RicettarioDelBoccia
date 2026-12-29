/* Import recipes into the existing editor and local/synchronized catalog. */
(function(){
'use strict';
const core=window.RecipeImportCore, el=id=>document.getElementById(id), modal=el('recipe-importer');
let mode='pdf', drafts=[], controller=null, run=0, busy=false, source='', linkedVideo='', sharedSource='', worker=null, pdfLib=null, tesseract=null;
const maxBytes=25*1024*1024;const maxText=120000;
const active=n=>n===run&&!controller?.signal.aborted;
function progress(message,n=run){if(active(n))el('import-progress').textContent=message;}
function error(message){el('import-error').textContent=message||'';}
function setBusy(value){busy=value;el('analyze-import').disabled=value;el('reanalyze-import').disabled=value;el('cancel-analysis').hidden=!value;el('save-import').disabled=true;modal.querySelectorAll('[data-import-mode],#import-pdf,#import-photos,#import-camera,#import-url,#import-social-text,#import-social-video,#import-video,#import-text,#import-text-file,#import-extracted,#import-ai,#import-ai-vision,#import-code').forEach(x=>x.disabled=value);if(!value)updateSave();}
function invalidate(){run++;controller?.abort();controller=null;if(worker){worker.terminate().catch(()=>{});worker=null;}setBusy(false);}
function stop(){if(!busy)return;invalidate();el('import-progress').textContent='Analisi interrotta. Puoi riprovare.';}
function clearDrafts(){drafts=[];el('import-results').replaceChildren();el('import-review').hidden=true;el('import-confirmed').checked=false;updateSave();}
function setMode(m){if(busy)return;mode=m;modal.querySelectorAll('[data-import-mode]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.importMode===m)));['pdf','photo','url','video','text'].forEach(x=>el('import-'+x+'-panel').hidden=x!==m);error('');}
function socialInfo(){
 const social=core.socialLink(el('import-url').value.trim());el('import-social').hidden=!social;
 if(social)el('import-social-status').textContent=social.platform==='YouTube'?'YouTube: Gemini può analizzare il video pubblico direttamente.':'Link '+social.platform+': Gemini prova a leggere la descrizione pubblica, non il video. Se non è accessibile, incolla la descrizione o seleziona un video autorizzato.';
 return social;
}
el('import-url').addEventListener('input',socialInfo);
el('import-social-video').onclick=()=>{const social=socialInfo();linkedVideo=social?.url||core.safeUrl(el('import-url').value.trim());el('import-video-source').hidden=!linkedVideo;el('import-video-source').textContent=linkedVideo?'Fonte: '+linkedVideo:'';setMode('video');};
function open(){if(!state.catalogReady){toast('Attendi il caricamento del ricettario.');return;}modal.showModal();}
el('import-recipes').onclick=open;
modal.querySelectorAll('[data-import-mode]').forEach(x=>x.onclick=()=>setMode(x.dataset.importMode));
el('close-importer').onclick=()=>{if(busy){stop();}if(drafts.length&&!confirm('Chiudere e scartare le bozze non salvate?'))return;reset();modal.close();};
modal.addEventListener('cancel',e=>{e.preventDefault();el('close-importer').click();});
function reset(){invalidate();clearDrafts();source='';linkedVideo='';sharedSource='';el('import-video-source').hidden=true;el('import-video-source').textContent='';error('');el('import-progress').textContent='';el('import-extracted-panel').hidden=true;el('import-extracted').value='';['import-pdf','import-photos','import-camera','import-url','import-social-text','import-video','import-text','import-text-file','import-code'].forEach(k=>el(k).value='');socialInfo();}
el('cancel-analysis').onclick=stop;
el('import-text-file').onchange=async()=>{
 const input=el('import-text-file'),file=input.files[0];if(!file||busy)return;
 if(file.size>maxText||!(/\.txt$/i.test(file.name)||file.type==='text/plain')){error('Seleziona un file TXT di massimo 120 KB.');input.value='';return;}
 try{const text=await file.text();if(input.files[0]!==file||busy)return;el('import-text').value=text;sharedSource=file.name;error('');}catch{error('File di testo non leggibile.');}
};
function requireOnline(){if(!navigator.onLine)throw Error('Serve una connessione Internet per scaricare gli strumenti la prima volta o usare Gemini. Puoi incollare il testo anche offline.');}
async function loadPdf(){if(pdfLib)return pdfLib;requireOnline();const base='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';pdfLib=await import(base+'pdf.mjs');pdfLib.GlobalWorkerOptions.workerSrc=base+'pdf.worker.mjs';return pdfLib;}
async function loadOCR(){if(tesseract)return tesseract;requireOnline();if(!window.Tesseract)await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('Impossibile caricare OCR. Verifica la connessione.'));};document.head.append(s);});tesseract=window.Tesseract;if(!tesseract)throw Error('OCR non disponibile.');return tesseract;}
async function ocr(image,n){if(!active(n))throw Error('Interrotto');if(!worker){const t=await loadOCR();const w=await t.createWorker('ita+eng',1,{workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js',corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0',logger:m=>{if(m.status==='recognizing text')progress('Riconoscimento testo… '+Math.round(m.progress*100)+'%',n);}});if(!active(n)){await w.terminate();throw Error('Interrotto');}worker=w;}const result=await worker.recognize(image);return result.data.text||'';}
async function extractPdf(file,n){
 if(!file||!(/\.pdf$/i.test(file.name)||file.type==='application/pdf'))throw Error('Seleziona un file PDF.');if(file.size>maxBytes)throw Error('PDF troppo grande: dividi il documento in file di massimo 25 MB.');
 progress('Caricamento lettore PDF…',n);const pdf=await loadPdf();const job=pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false});
 try{const doc=await job.promise;if(doc.numPages>60)throw Error('Il PDF supera 60 pagine: dividi il documento in più parti.');const pages=[];
 for(let i=1;i<=doc.numPages;i++){if(!active(n))throw Error('Interrotto');progress('Lettura pagina '+i+' / '+doc.numPages,n);const page=await doc.getPage(i);const content=await page.getTextContent();let text='',lastY=null;
 for(const item of content.items){if(typeof item.str!=='string')continue;const y=item.transform?.[5];if(lastY!==null&&Number.isFinite(y)&&Math.abs(y-lastY)>Math.max(3,Math.abs(item.height||0)*0.45)&&!text.endsWith('\n'))text+='\n';text+=item.str+(item.hasEOL?'\n':' ');lastY=y;}
 if(text.replace(/\s/g,'').length<40){progress('OCR pagina '+i+' / '+doc.numPages,n);const viewport=page.getViewport({scale:1.75}),canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);if(canvas.width*canvas.height>12_000_000)throw Error('Pagina troppo grande per l’OCR.');await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;text=await ocr(canvas,n);canvas.width=canvas.height=0;}
 pages.push(text.trim());page.cleanup();}return pages.join('\n\n');}finally{await job.destroy().catch(()=>{});}
}
async function extractPhotos(files,n){if(!files.length)throw Error('Seleziona o scatta almeno una foto.');if(files.length>10||files.reduce((sum,f)=>sum+f.size,0)>maxBytes)throw Error('Usa al massimo 10 foto per un totale di 25 MB.');const texts=[];
 for(let i=0;i<files.length;i++){if(!active(n))throw Error('Interrotto');progress('Foto '+(i+1)+' / '+files.length+' — OCR…',n);if(!files[i].type.startsWith('image/'))throw Error('Formato immagine non valido.');let image;try{image=await createImageBitmap(files[i]);}catch{throw Error('Formato foto non leggibile. Prova con JPG, PNG o WebP.');}const scale=Math.min(1,2400/Math.max(image.width,image.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);image.close?.();texts.push(await ocr(canvas,n));canvas.width=canvas.height=0;}return texts.join('\n\n');
}
function apiCode(){return el('import-code').value;}
function asBase64(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('File non leggibile.'));reader.readAsDataURL(blob);});}
async function directMedia(n){
 const files=mode==='pdf'?[el('import-pdf').files[0]].filter(Boolean):[...el('import-photos').files,...el('import-camera').files];
 if(!files.length||files.length>10)throw Error('Seleziona da 1 a 10 file.');
 source=mode==='pdf'?files[0].name:'Foto importate';const parts=[];let total=0;
 for(const file of files){if(!active(n))throw Error('Interrotto');let blob=file,mime='application/pdf';
  if(mode==='photo'){if(!file.type.startsWith('image/'))throw Error('Seleziona un’immagine.');let image;try{image=await createImageBitmap(file);}catch{throw Error('Formato immagine non leggibile.');}const scale=Math.min(1,2100/Math.max(image.width,image.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);image.close?.();blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.85));canvas.width=canvas.height=0;mime='image/jpeg';}
  if(!blob||(total+=blob.size)>6*1024*1024)throw Error('Per la lettura diretta, usa file per un totale di massimo 6 MB oppure l’estrazione locale.');parts.push({mime,data:await asBase64(blob)});
 }
 progress('Gemini sta leggendo i file…',n);const data=await remote({mode:'media',files:parts},n);return data.recipes.map(r=>core.normalize(r,source)).filter(Boolean);
}
const videoLimit=6*1024*1024;
function videoMime(file){
 const type=file.type||(/\.mp4$/i.test(file.name)?'video/mp4':/\.webm$/i.test(file.name)?'video/webm':/\.mov$/i.test(file.name)?'video/quicktime':'');
 return ['video/mp4','video/webm','video/quicktime'].includes(type)?type:'';
}
function videoEvent(video,event,signal,action){
 return new Promise((resolve,reject)=>{
  let timer;
  const cleanup=()=>{clearTimeout(timer);video.removeEventListener(event,ok);video.removeEventListener('error',fail);signal.removeEventListener('abort',abort);};
  const ok=()=>{cleanup();resolve();},fail=()=>{cleanup();reject(Error('Video non leggibile: prova MP4 o WebM.'));},abort=()=>{cleanup();reject(Error('Interrotto'));};
  if(signal.aborted){abort();return;}video.addEventListener(event,ok,{once:true});video.addEventListener('error',fail,{once:true});signal.addEventListener('abort',abort,{once:true});
  timer=setTimeout(fail,15000);try{action();}catch{fail();}
 });
}
async function extractVideo(file,n){
 const video=document.createElement('video');video.muted=true;video.preload='auto';const url=URL.createObjectURL(file),signal=controller.signal;
 const canvas=document.createElement('canvas'),texts=[];
 try{
  await videoEvent(video,'loadeddata',signal,()=>{video.src=url;});
  if(!Number.isFinite(video.duration)||video.duration<=0||video.duration>180||!video.videoWidth)throw Error('Per OCR locale, usa un video leggibile di massimo 3 minuti.');
  const count=Math.min(12,Math.max(1,Math.ceil(video.duration/3))),scale=Math.min(1,1400/Math.max(video.videoWidth,video.videoHeight));
  canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);
  for(let i=0;i<count;i++){
   if(!active(n))throw Error('Interrotto');
   const target=video.duration*(i+.5)/count;
   if(Math.abs(video.currentTime-target)>.01)await videoEvent(video,'seeked',signal,()=>{video.currentTime=target;});
   progress('Lettura fotogramma '+(i+1)+' / '+count+'…',n);
   canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
   const recognized=(await ocr(canvas,n)).trim();if(recognized&&!texts.includes(recognized))texts.push(recognized);
  }
  return texts.join('\n\n');
 }finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(url);canvas.width=canvas.height=0;}
}
async function readVideo(n){
 const file=el('import-video').files[0];
 if(!file||!videoMime(file))throw Error('Seleziona un video MP4, WebM o MOV.');
 if(file.size>maxBytes)throw Error('Video troppo grande: ritaglialo a massimo 25 MB.');
 source=linkedVideo||file.name;
 if(el('import-ai').checked&&file.size<=videoLimit){
  progress('Gemini sta leggendo immagini e audio del video…',n);try{
   const data=await remote({mode:'media',files:[{mime:videoMime(file),data:await asBase64(file)}]},n);
   const list=data.recipes.map(r=>core.normalize(r,source)).filter(Boolean);if(list.length)return list;
  }catch(err){if(!active(n))throw err;error(err.message+' Provo la lettura locale dei fotogrammi.');}
 }
 if(!active(n))return [];
 const text=await extractVideo(file,n);el('import-extracted').value=text;el('import-extracted-panel').hidden=false;el('import-extracted-panel').open=true;
 // Do not automatically resend OCR text after failing video processing or exceeding the size limit.
 const local=core.parseText(text,source);
 error('OCR dei fotogrammi: il parlato non è stato analizzato. '+(el('import-ai').checked&&file.size>videoLimit?'Video oltre 6 MB: ritaglialo per la lettura diretta. ':'')+'Correggi il testo estratto e rielaboralo, oppure incolla una trascrizione.');
 return local;
}
el('import-ai-vision').onchange=()=>{if(el('import-ai-vision').checked)el('import-ai').checked=true;};el('import-ai').onchange=()=>{if(!el('import-ai').checked)el('import-ai-vision').checked=false;};
async function remote(payload,n){requireOnline();const code=apiCode();if(code.length<12)throw Error('Apri Interpretazione intelligente e inserisci il codice importazione condiviso.');const cfg=window.RICETTARIO_SYNC_CONFIG;if(!cfg?.url)throw Error('Configurazione Supabase non disponibile.');const signal=AbortSignal.any?AbortSignal.any([controller.signal,AbortSignal.timeout(115000)]):controller.signal;const res=await fetch(cfg.url+'/functions/v1/ricettario-import',{method:'POST',headers:{'Content-Type':'application/json','apikey':cfg.publishableKey,'x-import-code':code},body:JSON.stringify(payload),signal});let data;try{data=await res.json();}catch{throw Error('Servizio di importazione remoto non disponibile (HTTP '+res.status+').');}if(!active(n))throw Error('Interrotto');if(!res.ok)throw Error(data.error||'Importazione online non riuscita (HTTP '+res.status+').');return data;}
function jsonFromHtml(html){const data=[];for(const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)){try{data.push(JSON.parse(m[1]));}catch{}if(data.length>=30)break;}return data;}
async function readSocial(social,n){
 if(!social.url)throw Error('Incolla il link diretto a un video o post '+social.platform+'.');
 source=social.url;const caption=el('import-social-text').value.trim();
 if(caption){el('import-extracted').value=caption;el('import-extracted-panel').hidden=false;return interpret(caption,n);}
 if(!el('import-ai').checked)throw Error('Attiva Gemini e inserisci il codice condiviso, oppure incolla la descrizione o seleziona un video.');
 progress(social.platform==='YouTube'?'Gemini sta analizzando il video YouTube…':social.platform==='Instagram'&&new URL(social.url).pathname.startsWith('/share/')?'Apertura del link condiviso Instagram e ricerca della descrizione…':'Gemini sta cercando la descrizione pubblica…',n);
 try{
  const data=await remote({mode:social.platform==='YouTube'?'youtube':'url',url:social.url},n);
  const resolved=core.socialLink(data.source);if(resolved?.platform===social.platform&&resolved.url)source=resolved.url;
  const list=data.recipes.map(r=>core.normalize(r,source)).filter(Boolean);
  if(list.some(d=>d.recipe.ingredients.length||d.recipe.steps.length))return list;
  throw Error('Nessuna ricetta leggibile nel contenuto.');
 }catch(err){if(!active(n))throw err;throw Error(err.message+' Incolla la descrizione del post qui sopra oppure usa un video autorizzato.');}
}
async function readURL(url,n){const social=core.socialLink(url);if(social)return readSocial(social,n);const safe=core.safeUrl(url);if(!safe)throw Error('Incolla un link HTTPS pubblico valido.');source=safe;let list=[];progress('Ricerca dei dati strutturati…',n);
 // Direct CORS where supported; no credentials and no raw HTML inserted into DOM.
 try{const res=await fetch(safe,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.any?AbortSignal.any([controller.signal,AbortSignal.timeout(9000)]):controller.signal});if(res.ok&&Number(res.headers.get('content-length')||0)<2_000_000){const html=await res.text();if(html.length<2_000_000)list=core.jsonLdRecipes(jsonFromHtml(html),safe);}}catch{}
 if(list.length)return list;
 if(apiCode().length>=12){try{const data=await remote({mode:'site',url:safe},n);list=core.jsonLdRecipes(data.data,data.source||safe);if(list.length)return list;}catch(err){if(!el('import-ai').checked)throw err;}}
 if(el('import-ai').checked){progress('Gemini sta leggendo la pagina pubblica…',n);const data=await remote({mode:'url',url:safe},n);return data.recipes.map(r=>core.normalize(r,safe)).filter(Boolean);}
 throw Error('Il sito non espone dati leggibili direttamente. Inserisci il codice per i siti supportati, attiva Gemini o incolla il testo.');
}
async function interpret(text,n){if(!text.trim())throw Error('Nessun testo rilevato. Prova una foto più nitida o incolla la ricetta.');if(text.length>maxText)throw Error('Testo troppo lungo: suddividilo in documenti più piccoli.');const local=core.parseText(text,source);
 if(!el('import-ai').checked)return local;
 progress('Gemini sta organizzando le ricette…',n);try{const data=await remote({mode:'text',text},n);const ai=data.recipes.map(r=>core.normalize(r,source)).filter(Boolean);if(ai.length)return ai;error('Gemini non ha identificato ricette; mostro il risultato locale.');return local;}catch(err){if(active(n)){error(err.message+' Mostro il risultato locale, se disponibile.');return local;}throw err;}
}
async function analyze(reuse=false){if(busy)return;if(drafts.length&&!confirm('Sostituire le bozze non ancora salvate con una nuova analisi?'))return;clearDrafts();error('');controller=new AbortController();const n=++run;setBusy(true);let list=[];
 try{if(reuse){list=await interpret(el('import-extracted').value,n);}else if(mode==='url'){el('import-extracted-panel').hidden=true;list=await readURL(el('import-url').value.trim(),n);}else if(mode==='video'){el('import-extracted-panel').hidden=true;list=await readVideo(n);}else if((mode==='pdf'||mode==='photo')&&el('import-ai').checked&&el('import-ai-vision').checked){el('import-extracted-panel').hidden=true;list=await directMedia(n);}else{let text='';if(mode==='pdf'){const file=el('import-pdf').files[0];source=file?.name||'';text=await extractPdf(file,n);}else if(mode==='photo'){const files=[...el('import-photos').files,...el('import-camera').files];source='Foto importate';text=await extractPhotos(files,n);}else{source=sharedSource;text=el('import-text').value;}
 if(!active(n))return;el('import-extracted').value=text;el('import-extracted-panel').hidden=false;list=await interpret(text,n);}
 if(!active(n))return;drafts=list.slice(0,100).map(d=>({...d,selected:true}));const seen=new Set(recipes().map(r=>core.titleKey(r.title)));drafts.forEach(d=>{const key=core.titleKey(d.recipe.title);if(seen.has(key)||!d.recipe.ingredients.length||!d.recipe.steps.length)d.selected=false;seen.add(key);});render();progress(list.length?'Analisi completata. Verifica le bozze qui sotto.':'Nessuna ricetta riconosciuta. Correggi il testo estratto, aggiungi i titoli “Ingredienti” e “Procedimento” oppure attiva Gemini.',n);if(list.length>100)error('Sono visualizzate le prime 100 ricette; suddividi il documento.');if(drafts.length)el('import-review').scrollIntoView({block:'start'});
 }catch(err){if(active(n)){error((err.message||'Analisi non riuscita.')+((mode==='pdf'||mode==='photo')&&!el('import-ai-vision').checked?' Puoi provare anche la lettura diretta con Gemini.':''));progress('',n);}}finally{if(n===run){if(worker){await worker.terminate().catch(()=>{});worker=null;}setBusy(false);}}
}
// Share Target sends public links/text only. Do not fetch or save anything automatically.
const shared=core.sharedInput(location.search);
if(shared){
 const clean=new URL(location.href);['share_title','share_text','share_url'].forEach(k=>clean.searchParams.delete(k));history.replaceState(null,'',clean.href);
 if(shared.url){el('import-url').value=shared.url;setMode('url');const social=socialInfo();if(social&&shared.text)el('import-social-text').value=shared.text;else if(shared.text){el('import-text').value=shared.text;sharedSource=shared.url;setMode('text');}}
 else{setMode('text');el('import-text').value=shared.text;}
 // Opening a draft does not require the catalog; save still checks readiness.
 if(!modal.open)modal.showModal();
}
el('analyze-import').onclick=()=>analyze();el('reanalyze-import').onclick=()=>analyze(true);
function duplicate(d){const key=core.titleKey(d.recipe.title);return recipes().some(r=>core.titleKey(r.title)===key)||drafts.some(x=>x!==d&&x.selected&&core.titleKey(x.recipe.title)===key);}
function usable(d){return d.recipe.ingredients.length>0&&d.recipe.steps.length>0&&!recipes().some(r=>core.titleKey(r.title)===core.titleKey(d.recipe.title));}
function updateSave(){const count=drafts.filter(d=>d.selected&&usable(d)).length;el('import-select-all').textContent=drafts.length&&drafts.every(d=>!usable(d)||d.selected)?'Deseleziona tutte':'Seleziona tutte';el('save-import').textContent=count?'Salva '+count+(count===1?' ricetta':' ricette'):'Salva selezionate';el('save-import').disabled=busy||!count||!el('import-confirmed').checked;}
function edit(d){modal.close();const draft={...d.recipe,steps:d.recipe.steps||[],tips:d.recipe.tips||[],ingredients:d.recipe.ingredients.length?d.recipe.ingredients:[{amount:null,name:'',unit:''}]};
 const reopen=()=>{modal.showModal();render();};el('editor').addEventListener('close',reopen,{once:true});openEditor(draft,r=>{const warnings=/\bpinol[io]\b|\bpine nuts?\b/i.test([r.title,...r.ingredients.map(i=>i.name),...r.steps].join(' '))?['Attenzione: contiene o menziona pinoli!']:[];d.recipe=r;d.warnings=warnings;d.selected=usable(d);el('import-confirmed').checked=false;});}
function render(){const box=el('import-results');box.replaceChildren();el('import-review').hidden=!drafts.length;el('import-result-count').textContent=drafts.length+' '+(drafts.length===1?'ricetta trovata':'ricette trovate');
 drafts.forEach((d,i)=>{const r=d.recipe;const card=document.createElement('article');card.className='import-result';const dup=duplicate(d);const valid=usable(d);if(!valid)d.selected=false;const warnings=[...d.warnings,...(dup?['Titolo già presente o duplicato: rinomina per importarlo senza sovrascrivere.']:[])];
 const ingredientText=r.ingredients.map(x=>[x.amount===null?'':x.amount+(x.amountMax?'–'+x.amountMax:''),x.unit,x.name].filter(Boolean).join(' '));const renderList=(items,tag)=>'<'+tag+'>'+items.map(x=>'<li>'+safeText(x)+'</li>').join('')+'</'+tag+'>';
 card.innerHTML='<label class="import-check"><input type="checkbox" aria-label="Seleziona '+safeText(r.title)+'" '+(d.selected?'checked':'')+' '+(!valid?'disabled':'')+'><span><h4>'+safeText(r.title)+'</h4></span></label><p class="import-help">'+safeText([r.categories.join(', '),r.diet,r.difficulty,r.servings+' '+(r.servingLabel||'porzioni'),(r.prep+r.cook+r.rest)+' min',r.ingredients.length+' ingredienti',r.steps.length+' passaggi'].join(' · '))+'</p>'+(warnings.length?'<div class="import-warning">'+warnings.map(safeText).join('<br>')+'</div>':'')+'<details><summary>Anteprima ingredienti e procedimento</summary>'+(r.description?'<p>'+safeText(r.description)+'</p>':'')+'<strong>Ingredienti</strong>'+renderList(ingredientText,'ul')+'<strong>Procedimento</strong>'+renderList(r.steps,'ol')+(r.tips.length?'<strong>Note</strong>'+renderList(r.tips,'ul'):'')+'</details><button type="button" class="button subtle">Modifica e verifica</button>';
 card.querySelector('input').onchange=e=>{d.selected=e.target.checked;el('import-confirmed').checked=false;updateSave();};card.querySelector('button').onclick=()=>edit(d);box.append(card);});updateSave();
}
el('import-select-all').onclick=()=>{const seen=new Set(recipes().map(r=>core.titleKey(r.title)));const all=drafts.every(d=>!usable(d)||d.selected);drafts.forEach(d=>{const key=core.titleKey(d.recipe.title);d.selected=!all&&usable(d)&&!seen.has(key);if(d.selected)seen.add(key);});el('import-confirmed').checked=false;render();};
el('import-confirmed').onchange=updateSave;
el('save-import').onclick=()=>{if(busy||!el('import-confirmed').checked)return;if(!state.catalogReady){error('Attendi il caricamento del ricettario prima di salvare.');return;}const seen=new Set(recipes().map(r=>core.titleKey(r.title)));const selected=[];for(const d of drafts.filter(x=>x.selected)){const r=d.recipe,key=core.titleKey(r.title);if(seen.has(key)){error('Un titolo selezionato è duplicato. Rinominalo o deselezionalo.');return;}const id='ricetta-'+crypto.randomUUID();const copy={...r,id,createdAt:new Date().toISOString()};if(!isRecipe(copy)||copy.image&&!imageSource(copy)){error('Correggi i campi obbligatori di “'+r.title+'”.');return;}selected.push(copy);seen.add(key);}if(!selected.length)return;state.overrides=[...state.overrides,...selected];save();reset();modal.close();catalog(false);toast(selected.length+(selected.length===1?' ricetta importata':' ricette importate')+'. Sincronizzazione in corso se online.');};
})();
