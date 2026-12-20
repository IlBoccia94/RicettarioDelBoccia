'use strict';
(function(){
  const view=$('workspace'),cooking=$('cooking'),alarm=window.createTimerAlarm();
  let activeMenu=null,pendingRecipe=null,step=0,wake=null,wakeRequest=false,cookingActive=false,autoVoice=false;
  const speechAvailable=()=>('speechSynthesis' in window)&&('SpeechSynthesisUtterance' in window);
  function stopVoice(){if(speechAvailable())window.speechSynthesis.cancel();}
  function readStep(r){if(!speechAvailable()){toast('Lettura vocale non disponibile su questo dispositivo.');return;}stopVoice();const utterance=new SpeechSynthesisUtterance('Passaggio '+(step+1)+'. '+r.steps[step]);utterance.lang='it-IT';const voice=speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith('it')&&v.localService)||speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith('it'));if(voice)utterance.voice=voice;utterance.rate=.95;utterance.onerror=e=>{if(!['interrupted','canceled'].includes(e.error))toast('Lettura non riuscita: controlla le voci del dispositivo.');};speechSynthesis.speak(utterance);}
  window.addEventListener('pagehide',stopVoice);
  const uid=prefix=>prefix+'-'+(crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2));
  const find=id=>recipes().find(r=>r.id===id);
  const esc=safeText;
  const btn=(label,action,style='subtle')=>'<button type="button" class="button '+style+'" data-action="'+action+'">'+label+'</button>';
  function go(hash){if(location.hash===hash)route(hash);else location.hash=hash;}
  function show(title,description,content,nav){
    selectedId=null;switchView('workspace');setNavigation(nav);document.title=title+' | Il Ricettario delle Palline';
    view.innerHTML='<div class="workspace-heading"><h1>'+esc(title)+'</h1><p class="intro">'+esc(description)+'</p></div>'+content;
  }
  function entryControl(e,i,kind){
    const r=find(e.recipeId);
    return '<div class="planner-entry" data-index="'+i+'"><div class="entry-title">'+(r?'<a href="#ricetta/'+esc(r.id)+'">'+esc(r.title)+'</a><small>'+esc(yieldText(r,e.portions))+' · '+esc(minutes(total(r)))+'</small>':'<strong>Ricetta non più disponibile</strong>')+'</div><label class="entry-portion">'+esc(r?.servingLabel||'Porzioni')+'<input type="number" min="1" max="100" step="1" value="'+e.portions+'" data-portions="'+kind+'" aria-label="Quantità per '+esc(r?.title||'ricetta')+'"></label><div class="entry-actions">'+(kind==='menu'?'<button type="button" class="small-action" data-action="up" aria-label="Sposta su" '+(i===0?'disabled':'')+'>↑</button><button type="button" class="small-action" data-action="down" aria-label="Sposta giù">↓</button>':'')+'<button type="button" class="small-action danger" data-action="remove-'+kind+'" aria-label="Rimuovi '+esc(r?.title||'ricetta')+'">×</button></div></div>';
  }
  function rows(){return tools.shoppingRows(state.shopping,recipes());}
  function pruneChecks(){const list=rows();state.shopping.checked=Object.fromEntries(list.filter(r=>tools.checked(state.shopping,r)).map(r=>[r.key,tools.signature(r)]));}
  function addShopping(r,portions){
    state.shopping.entries=tools.upsert(state.shopping.entries,r.id,portions);pruneChecks();if(save())toast('Aggiunto alla spesa: '+r.title+' ('+yieldText(r,portions)+').');
  }
  function renderShopping(){
    const list=rows(),done=list.filter(r=>tools.checked(state.shopping,r)).length;
    const groups=tools.departments.map(dept=>{const items=list.filter(r=>r.department===dept);if(!items.length)return '';return '<section class="shop-group"><h3>'+esc(dept)+'</h3><div>'+items.map(r=>'<div class="shop-item '+(tools.checked(state.shopping,r)?'checked':'')+'"><label><input type="checkbox" data-shop-key="'+esc(r.key)+'" '+(tools.checked(state.shopping,r)?'checked':'')+'><span><strong>'+esc(r.name)+'</strong>'+(r.sources.length?'<small>'+esc(r.sources.join(' · '))+'</small>':'')+'</span><b>'+esc(r.quantity)+'</b></label>'+(r.manualId?'<button class="small-action danger" data-action="remove-manual" data-id="'+esc(r.manualId)+'" aria-label="Rimuovi voce">×</button>':'')+'</div>').join('')+'</div></section>';}).join('');
    show('Lista della spesa','Unisci gli ingredienti delle ricette e spunta quello che hai già.','<div class="workspace-grid"><section class="panel"><div class="panel-head"><h2>Da acquistare</h2><span class="progress" id="shop-progress">'+done+' / '+list.length+'</span></div><progress class="bar" max="'+Math.max(1,list.length)+'" value="'+done+'"></progress><div class="workspace-actions">'+btn('Copia lista','copy')+btn('Azzera spunte','uncheck')+btn('Svuota','clear-shop','subtle danger')+'</div>'+(groups||'<div class="empty"><p>La lista è vuota. Apri una ricetta e premi “＋ Spesa” oppure aggiungi una voce qui sotto.</p></div>')+'<form id="manual-form" class="inline-form"><label>Ingrediente<input id="manual-name" maxlength="200" required placeholder="Es. Limoni"></label><label>Quantità<input id="manual-quantity" maxlength="100" placeholder="Es. 2"></label><button class="button primary" type="submit">＋ Aggiungi</button></form></section><section class="panel"><div class="panel-head"><h2>Ricette in lista</h2><span class="progress">'+state.shopping.entries.length+'</span></div>'+(state.shopping.entries.map((e,i)=>entryControl(e,i,'shopping')).join('')||'<p class="muted">Nessuna ricetta aggiunta.</p>')+'<p class="muted">Le quantità si aggiornano cambiando le porzioni. Dalla stessa ricetta, una nuova aggiunta sostituisce le porzioni precedenti. Gli ingredienti con nomi o unità diversi rimangono separati.</p><a class="button subtle" href="#">Sfoglia ricette</a></section></div>','shopping');
    view.querySelectorAll('[data-shop-key]').forEach(input=>input.onchange=()=>{const r=list.find(x=>x.key===input.dataset.shopKey);if(!r)return;if(input.checked)state.shopping.checked[r.key]=tools.signature(r);else delete state.shopping.checked[r.key];save();input.closest('.shop-item').classList.toggle('checked',input.checked);const n=list.filter(x=>tools.checked(state.shopping,x)).length;$('shop-progress').textContent=n+' / '+list.length;view.querySelector('progress').value=n;});
    $('manual-form').onsubmit=e=>{e.preventDefault();const name=$('manual-name').value.trim();if(!name)return;state.shopping.manual.push({id:uid('voce'),name,quantity:$('manual-quantity').value.trim()});save();renderShopping();};
  }
  function selectedMenu(){return state.menus.find(m=>m.id===activeMenu);}
  function makeMenu(name){const menu={id:uid('menu'),name:name.trim().slice(0,100),serve:'',entries:[]};state.menus.push(menu);activeMenu=menu.id;return menu;}
  function renderMenus(){
    if(!selectedMenu())activeMenu=state.menus[0]?.id||null;
    const m=selectedMenu(),rs=recipes().sort((a,b)=>a.title.localeCompare(b.title,'it'));
    const cards=state.menus.map(menu=>'<button type="button" class="menu-tab '+(menu.id===activeMenu?'active':'')+'" data-action="select-menu" data-id="'+esc(menu.id)+'" aria-pressed="'+(menu.id===activeMenu)+'"><strong>'+esc(menu.name)+'</strong><small>'+menu.entries.length+' ricette</small></button>').join('');
    let body='<section class="panel menu-list"><div class="panel-head"><h2>I tuoi menu</h2><button class="button subtle" type="button" data-extra="menu">Genera menu</button></div><div class="menu-tabs">'+cards+'</div><form id="create-menu" class="inline-form"><label>Nome nuovo menu<input id="new-menu-name" maxlength="100" required placeholder="Es. Cena con Letizia"></label><button class="button primary" type="submit">＋ Crea</button></form></section>';
    if(m){
      const schedule=tools.timeline(m,rs),available=rs.filter(r=>!m.entries.some(e=>e.recipeId===r.id));
      body+='<div class="workspace-grid"><section class="panel"><div class="panel-head"><h2>'+esc(m.name)+'</h2>'+btn('Elimina menu','delete-menu','subtle danger')+'</div><form id="rename-menu" class="inline-form"><label>Nome<input id="menu-title" maxlength="100" required value="'+esc(m.name)+'"></label><button class="button subtle" type="submit">Rinomina</button></form><div class="menu-entries">'+(m.entries.map((e,i)=>entryControl(e,i,'menu')).join('')||'<p class="muted">Componi il menu scegliendo le ricette qui sotto.</p>')+'</div><form id="menu-add" class="inline-form"><label>Ricetta<select id="menu-recipe" required><option value="">Scegli una ricetta</option>'+available.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.title)+'</option>').join('')+'</select></label><label id="menu-portion-label">Quantità<input type="number" id="menu-portions" min="1" max="100" value="2" required></label><button class="button primary" type="submit" '+(!available.length?'disabled':'')+'>＋ Aggiungi</button></form><div class="workspace-actions">'+btn('Aggiungi alla spesa','menu-shopping','primary')+'</div><p class="muted">Le frecce cambiano l’ordine delle portate. Se una ricetta è già in lista della spesa, il menu ne aggiorna le porzioni.</p></section><section class="panel"><h2>Quando iniziare</h2><form id="serve-form" class="inline-form"><label>Ora indicativa del servizio<input type="time" id="serve-time" value="'+esc(m.serve)+'" data-saved="'+esc(m.serve)+'"></label><button class="button subtle" type="submit">Salva orario</button><button class="text-button" type="button" id="clear-serve">Azzera</button></form><p class="muted">Promemoria orientativi, calcolati a ritroso dal tempo totale di ogni ricetta. Considera le sovrapposizioni e la disponibilità di forno e fornelli.</p>'+(schedule.length?schedule.map(({recipe:r,duration,start})=>'<div class="timeline-entry"><strong>'+esc(start||minutes(duration)+' prima')+'</strong><div><a href="#ricetta/'+esc(r.id)+'">'+esc(r.title)+'</a><small>'+esc(minutes(duration))+' totali'+(r.rest?' · riposo '+esc(minutes(r.restMax??r.rest)):'')+'</small>'+(r.ahead?'<small>'+esc(r.ahead)+'</small>':'')+'</div></div>').join(''):'<p class="muted">Aggiungi una ricetta per calcolare i tempi.</p>')+'</section></div>';
    }else body+='<div class="empty"><h3>Il tuo primo menu</h3><p>Crea un menu e scegli antipasto, primo, secondo, dessert o qualsiasi combinazione.</p></div>';
    show('I tuoi menu','Organizza una cena completa, scegli le porzioni e prepara la spesa in un tocco.',body,'menus');
    $('create-menu').onsubmit=e=>{e.preventDefault();const name=$('new-menu-name').value.trim();if(!name)return;makeMenu(name);save();renderMenus();};
    if(m){
      $('rename-menu').onsubmit=e=>{e.preventDefault();const name=$('menu-title').value.trim(),current=selectedMenu();if(name&&current){current.name=name;save();renderMenus();}};
      $('menu-recipe').onchange=()=>{const r=find($('menu-recipe').value);if(r)$('menu-portions').value=r.servings;};
      $('menu-add').onsubmit=e=>{e.preventDefault();const id=$('menu-recipe').value,n=Number($('menu-portions').value),current=selectedMenu();if(current&&find(id)&&tools.portionOk(n)){current.entries=tools.upsert(current.entries,id,n);save();renderMenus();}};
      const saveServe=value=>{
        const current=selectedMenu();
        if(!current||current.id!==m.id)return;
        if(value!==''&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)){toast('Seleziona un orario valido.');return;}
        current.serve=value;save();renderMenus();toast(value?'Orario salvato: '+value:'Orario azzerato.');
      };
      // A native time picker may emit intermediate change events. Commit only on submit.
      $('serve-form').onsubmit=e=>{e.preventDefault();saveServe($('serve-time').value);};
      $('clear-serve').onclick=()=>saveServe('');
      const downs=view.querySelectorAll('[data-action="down"]');if(downs.length)downs[downs.length-1].disabled=true;
    }
  }
  function pickMenu(r,portions){
    pendingRecipe={recipeId:r.id,portions};$('picker-name').value='';$('picker-menu').innerHTML='<option value="">Scegli un menu</option>'+state.menus.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('');if(state.menus.length)$('picker-menu').value=selectedMenu()?.id||state.menus[0].id;$('menu-picker').showModal();
  }
  $('close-picker').onclick=$('cancel-picker').onclick=()=>$('menu-picker').close();
  $('menu-picker-form').onsubmit=e=>{e.preventDefault();if(!pendingRecipe)return;const name=$('picker-name').value.trim();let m=name?makeMenu(name):state.menus.find(x=>x.id===$('picker-menu').value);if(!m){$('picker-name').focus();return;}m.entries=tools.upsert(m.entries,pendingRecipe.recipeId,pendingRecipe.portions);activeMenu=m.id;const ok=save();$('menu-picker').close();if(ok)toast('Ricetta aggiunta a '+m.name+'.');};
  async function copyList(){
    const list=rows().filter(r=>!tools.checked(state.shopping,r));if(!list.length){toast('Nessuna voce da acquistare.');return;}
    const str=tools.departments.map(d=>{const a=list.filter(r=>r.department===d);return a.length?d+'\n'+a.map(r=>'- '+r.name+(r.quantity?' — '+r.quantity:'')).join('\n'):'';}).filter(Boolean).join('\n\n');
    try{await navigator.clipboard.writeText(str);toast('Lista copiata.');}catch{const t=document.createElement('textarea');t.value=str;t.readOnly=true;view.prepend(t);t.select();try{if(document.execCommand('copy')){t.remove();toast('Lista copiata.');return;}}catch{}toast('Seleziona e copia il testo della lista.');}
  }
  view.addEventListener('change',e=>{const el=e.target;if(!el.matches('[data-portions]'))return;const idx=Number(el.closest('[data-index]').dataset.index),kind=el.dataset.portions,list=kind==='shopping'?state.shopping.entries:selectedMenu()?.entries,n=Number(el.value);if(!list?.[idx])return;if(!tools.portionOk(n)){el.value=list[idx].portions;return;}list[idx].portions=n;if(kind==='shopping')pruneChecks();save();kind==='shopping'?renderShopping():renderMenus();});
  view.addEventListener('click',e=>{
    const button=e.target.closest('[data-action]');if(!button)return;const action=button.dataset.action,idx=Number(button.closest('[data-index]')?.dataset.index),m=selectedMenu();
    if(action==='copy'){copyList();return;}
    if(action==='select-menu'){activeMenu=button.dataset.id;renderMenus();return;}
    if(action==='uncheck'){state.shopping.checked={};save();renderShopping();return;}
    if(action==='clear-shop'){if(confirm('Svuotare tutta la lista della spesa?')){state.shopping=tools.emptyShopping();save();renderShopping();}return;}
    if(action==='remove-shopping'){state.shopping.entries.splice(idx,1);pruneChecks();save();renderShopping();return;}
    if(action==='remove-manual'){state.shopping.manual=state.shopping.manual.filter(x=>x.id!==button.dataset.id);pruneChecks();save();renderShopping();return;}
    if(!m)return;
    if(action==='delete-menu'){if(confirm('Eliminare il menu “'+m.name+'”?')){state.menus=state.menus.filter(x=>x.id!==m.id);activeMenu=null;save();renderMenus();}return;}
    if(action==='menu-shopping'){const available=m.entries.filter(e=>find(e.recipeId));if(!available.length){toast('Il menu non contiene ricette disponibili.');return;}available.forEach(e=>state.shopping.entries=tools.upsert(state.shopping.entries,e.recipeId,e.portions));pruneChecks();save();go('#spesa');return;}
    if(action==='remove-menu')m.entries.splice(idx,1);
    else if(action==='up'||action==='down'){const next=idx+(action==='up'?-1:1);if(next>=0&&next<m.entries.length)[m.entries[idx],m.entries[next]]=[m.entries[next],m.entries[idx]];}
    else return;
    save();renderMenus();
  });
  async function requestWake(){
    if(!cookingActive||document.visibilityState!=='visible'||wake||wakeRequest||!navigator.wakeLock)return;
    wakeRequest=true;
    try{const lock=await navigator.wakeLock.request('screen');if(!cookingActive){await lock.release();return;}wake=lock;lock.addEventListener('release',()=>{if(wake===lock)wake=null;updateWake();});}catch{}finally{wakeRequest=false;updateWake();}
  }
  function updateWake(){const el=$('wake-status');if(el)el.textContent=wake?'Schermo sempre acceso':navigator.wakeLock?'Blocco schermo non attivo':'Blocco schermo non supportato';}
  function releaseWake(){cookingActive=false;autoVoice=false;stopVoice();if(wake){const lock=wake;wake=null;lock.release().catch(()=>{});}}
  const clock=seconds=>String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
  function timerTick(){
    const banner=$('timer-banner'),timer=state.timer;
    if(!timer){alarm.stop();banner.hidden=true;return;}
    const remain=Math.max(0,Math.ceil((timer.deadline-Date.now())/1000)),expired=remain===0;
    if(expired&&!timer.finished){timer.finished=true;save();toast('Timer terminato: '+timer.label);if(navigator.vibrate)navigator.vibrate([200,100,200]);}
    const ringing=expired&&alarm.start();
    if(!expired)alarm.stop();
    banner.hidden=false;banner.classList.toggle('timer-finished',expired);
    if(!banner.querySelector('#timer-count'))banner.innerHTML='<div><small id="timer-label"></small><strong id="timer-count"></strong><small id="timer-sound-status" hidden></small></div><div class="timer-actions"><button class="button subtle" id="timer-enable-sound" type="button" hidden>Attiva suono</button><button class="button subtle" id="timer-stop" type="button">Ferma timer</button></div>';
    $('timer-label').textContent=timer.label;$('timer-count').textContent=expired?'Tempo scaduto!':clock(remain);
    const soundStatus=$('timer-sound-status'),enable=$('timer-enable-sound');
    soundStatus.hidden=!expired;
    soundStatus.textContent=ringing?'Allarme sonoro attivo':alarm.supported()?'Suono in attesa di attivazione':'Suono non supportato dal browser';
    enable.hidden=!expired||ringing||!alarm.supported();
    enable.onclick=()=>{alarm.unlock().then(()=>timerTick());};
    $('timer-stop').textContent=expired?'Ferma allarme':'Ferma timer';
    $('timer-stop').onclick=()=>{alarm.stop();if(navigator.vibrate)navigator.vibrate(0);state.timer=null;save();timerTick();};
  }
  function startTimer(seconds,label){
    if(!Number.isInteger(seconds)||seconds<1||seconds>86400){toast('Inserisci una durata tra 1 secondo e 24 ore.');return;}
    if(state.timer&&state.timer.deadline>Date.now()&&!confirm('Sostituire il timer già in corso?'))return;
    alarm.stop();if(navigator.vibrate)navigator.vibrate(0);
    // Unlock the audio context from the actual timer-start gesture; the sound
    // itself only starts once the timer reaches zero.
    const unlocked=alarm.unlock();
    state.timer={deadline:Date.now()+seconds*1000,label};save();timerTick();
    unlocked.then(()=>timerTick());
  }
  function startCooking(r,portions){autoVoice=false;stopVoice();currentPortions=portions;selectedId=r.id;step=0;go('#cucina/'+r.id);}
  function renderCooking(r){
    cookingActive=true;switchView('cooking');setNavigation(null);document.title='In cucina · '+r.title;
    step=Math.max(0,Math.min(r.steps.length-1,step));
    const checks=checkData(r),done=checks.steps.includes(step),suggested=tools.stepTimers(r.steps[step]),ingredients=tools.stepIngredients(r,r.steps[step]);
    const ingredientList=arr=>'<ul class="cook-ingredients">'+arr.map(i=>'<li><b>'+quantity(i,r)+'</b> '+esc(i.name)+'</li>').join('')+'</ul>';
    cooking.innerHTML='<div class="cook-top"><a class="back" href="#ricetta/'+esc(r.id)+'">← Esci dalla modalità cucina</a><small id="wake-status"></small></div><div class="cook-title"><h2>'+esc(r.title)+'</h2><span class="progress">'+esc(yieldText(r,currentPortions))+'</span></div><progress class="bar" max="'+r.steps.length+'" value="'+checks.steps.filter(n=>Number.isInteger(n)&&n>=0&&n<r.steps.length).length+'"></progress><div class="cook-step panel"><div class="cook-step-head"><span class="eyebrow">PASSAGGIO '+(step+1)+' DI '+r.steps.length+'</span><span class="progress">'+(done?'✓ Completato':'Da completare')+'</span></div><p class="cook-instruction">'+esc(r.steps[step])+'</p><div class="voice-controls"><button type="button" class="button subtle" id="read-step" '+(!speechAvailable()?'disabled':'')+'>🔊 Leggi passaggio</button><button type="button" class="button subtle" id="stop-voice" '+(!speechAvailable()?'disabled':'')+'>Ferma voce</button><label class="inline-check"><input id="auto-voice" type="checkbox" '+(autoVoice?'checked':'')+' '+(!speechAvailable()?'disabled':'')+'> Leggi automaticamente</label>'+(!speechAvailable()?'<small>Voce non supportata dal browser.</small>':'')+'</div>'+(ingredients.length?'<h3>Ingredienti citati (indicativi)</h3>'+ingredientList(ingredients):'')+'<details class="cook-all"><summary>Tutti gli ingredienti</summary>'+ingredientList(r.ingredients)+'</details><div class="cook-timers"><h3>Timer</h3><div class="workspace-actions">'+suggested.map(n=>'<button class="button subtle" data-seconds="'+n+'">◷ '+(n%60===0?minutes(n/60):n+' sec')+'</button>').join('')+'</div><form id="custom-timer" class="inline-form"><label>Minuti<input type="number" id="timer-min" min="0" max="1440" value="5" required></label><label>Secondi<input type="number" id="timer-sec" min="0" max="59" value="0" required></label><button class="button subtle" type="submit">Avvia timer</button></form><small>Il conto alla rovescia continua tra i passaggi. Alla scadenza, vibrazione e un allarme sonoro ripetuto; premi Ferma allarme per interromperlo. L’avviso funziona se l’app rimane attiva; non è garantito quando l’app è sospesa o chiusa.</small></div></div><div class="cook-bottom"><button class="button subtle" id="previous-step" '+(step===0?'disabled':'')+'>← Indietro</button><button class="button subtle" id="toggle-step">'+(done?'Annulla spunta':'Spunta')+'</button><button class="button primary" id="next-step">'+(step===r.steps.length-1?'Termina ✓':'Avanti →')+'</button></div>';
    updateWake();requestWake();
    $('read-step').onclick=()=>readStep(r);$('stop-voice').onclick=()=>{autoVoice=false;$('auto-voice').checked=false;stopVoice();};$('auto-voice').onchange=e=>{autoVoice=e.target.checked;if(autoVoice)readStep(r);else stopVoice();};
    const setDone=value=>{const c=checkData(r);c.steps=value?[...new Set([...c.steps,step])]:c.steps.filter(n=>n!==step);state.checks[r.id]=c;save();};
    $('toggle-step').onclick=()=>{setDone(!done);renderCooking(r);};
    $('previous-step').onclick=()=>{stopVoice();step--;renderCooking(r);if(autoVoice)readStep(r);window.scrollTo(0,0);};
    $('next-step').onclick=()=>{setDone(true);if(step===r.steps.length-1){stopVoice();if(confirm('Registrare questa ricetta come cucinata oggi?'))window.Activity?.cooked(r.id,false);go('#ricetta/'+r.id);toast('Ultimo passaggio completato!');}else{stopVoice();step++;renderCooking(r);if(autoVoice)readStep(r);window.scrollTo(0,0);}};
    cooking.querySelectorAll('[data-seconds]').forEach(b=>b.onclick=()=>startTimer(Number(b.dataset.seconds),r.title+' · passaggio '+(step+1)));
    $('custom-timer').onsubmit=e=>{e.preventDefault();startTimer(Number($('timer-min').value)*60+Number($('timer-sec').value),r.title+' · passaggio '+(step+1));};
  }
  function route(hash){
    if(hash==='#menu'){renderMenus();window.scrollTo(0,0);return true;}
    if(hash==='#spesa'){renderShopping();window.scrollTo(0,0);return true;}
    const m=hash.match(/^#cucina\/([a-zA-Z0-9_-]+)$/);
    if(m){const r=find(m[1]);if(r){if(selectedId!==r.id){currentPortions=r.servings;step=0;}selectedId=r.id;renderCooking(r);window.scrollTo(0,0);return true;}}
    return false;
  }
  window.Workspace={route,releaseWake,addShopping,pickMenu,startCooking,selectMenu:id=>{activeMenu=id;go("#menu");}};
  $('nav-menus').onclick=()=>go('#menu');$('nav-shopping').onclick=()=>go('#spesa');
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){timerTick();requestWake();}});
  setInterval(timerTick,1000);timerTick();
})();
