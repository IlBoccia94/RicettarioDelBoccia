'use strict';
(function(){
 const I=window.RecipeIntelligence,modal=$('extras-dialog'),body=$('extras-body'),title=$('extras-title');
 const esc=safeText,button=(label,id,style='subtle')=>'<button type="button" class="button '+style+'" id="'+id+'">'+label+'</button>';
 const option=(v,label=v)=>'<option value="'+esc(v)+'">'+esc(label)+'</option>';
 const select=(name,id,choices,all)=>'<label>'+name+'<select id="'+id+'">'+option('',all)+choices.map(v=>Array.isArray(v)?option(...v):option(v)).join('')+'</select></label>';
 const P=window.PantryCore;
 let mode='',generated=null,desired=[],excluded=[],dinnerMatches=[],surpriseId='',pantryBasics=true;
 try{pantryBasics=localStorage.getItem('ricettario-pantry-basics')!=='false';}catch{}
 function open(which){mode=which;generated=null;modal.showModal();if(mode==='stats')stats();else if(mode==='menu')menuForm();else if(mode==='pantry'){pantryForm();window.Pantry.sync();}else dinnerForm();}
 function listItems(){return P.suggestions(recipes());}
 function ingredientList(){return '<datalist id="pantry-suggestions">'+listItems().map(s=>option(s)).join('')+'</datalist>';}
 function filters(){return {time:Number($('extra-time')?.value)||0,difficulty:$('extra-difficulty')?.value||'',category:$('extra-category')?.value||'',diet:$('extra-diet')?.value||'',glutenFree:$('extra-gluten')?.checked===true,status:$('extra-status')?.value||'',getActivity:window.Activity.get};}
 function filterForm(includeCategory=true){return '<div class="extras-filters">'+select('Tempo totale','extra-time',[[15,'15 minuti'],[30,'30 minuti'],[45,'45 minuti'],[60,'1 ora'],[90,'1 ora e mezza'],[120,'2 ore']],'Qualsiasi')+select('Difficoltà','extra-difficulty',DIFFICULTIES,'Qualsiasi')+(includeCategory?select('Tipo di pasto','extra-category',CATEGORIES,'Qualsiasi'):'')+select('Alimentazione','extra-diet',DIETS,'Qualsiasi')+select('Stato','extra-status',[['untried','Da provare'],['tried','Provate']],'Tutte')+'</div><label class="inline-check"><input type="checkbox" id="extra-gluten"> Solo ricette senza glutine</label>';}
 function recipeRow(r,label,sub=''){return '<article class="extra-recipe">'+photo(r)+'<div><a class="extra-recipe-title" data-extra-route href="#ricetta/'+encodeURIComponent(r.id)+'">'+esc(r.title)+'</a><small>'+esc(label)+'</small>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div></article>';}
 function pantryForm(){
  title.textContent='La dispensa del miracolo';
  body.innerHTML='<p class="muted">Segnate cosa avete davvero in casa. Vi mostriamo soltanto le ricette per cui ci sono tutti gli ingredienti necessari.</p><div class="pantry-sync"><small id="pantry-status" role="status"></small>'+button('↻','pantry-sync')+'</div>'
   +'<form id="stock-form" class="stock-form"><h3 id="stock-form-title">Aggiungi alla dispensa</h3><label>Ingrediente<input id="stock-name" list="pantry-suggestions" maxlength="200" required placeholder="Es. patate, farina di ceci"></label>'+ingredientList()+'<div class="stock-fields"><label>Quantità (facoltativa)<input id="stock-quantity" maxlength="80" placeholder="Es. 500 g"></label><label>Scadenza (facoltativa)<input id="stock-expiry" type="date"></label></div><p class="form-error" id="stock-error" role="alert"></p><div class="workspace-actions"><button type="submit" class="button primary" id="stock-save">Aggiungi ingrediente</button><button type="button" class="button subtle" id="stock-cancel" hidden>Annulla</button></div></form>'
   +'<section><h3>La nostra dispensa <span id="stock-count"></span></h3><div id="stock-expiries"></div><label>Filtra la dispensa<input id="stock-filter" type="search" placeholder="Cerca un ingrediente"></label><div id="stock-list"></div></section>'
   +'<section class="stock-recipes"><h3>Ricette senza fare la spesa</h3><label class="inline-check"><input type="checkbox" id="pantry-basics" '+(pantryBasics?'checked':'')+'> Considera già disponibili acqua, sale, pepe, olio comune, erbe aromatiche e spezie.</label><small>Non include salse, semi, cacao o oli speciali. Gli ingredienti facoltativi non sono necessari. Le quantità e le certificazioni vanno verificate.</small>'+filterForm()+'<label class="inline-check"><input type="checkbox" id="stock-rescue"> Solo ricette che usano ingredienti in scadenza (entro 3 giorni)</label><div id="extra-results" aria-live="polite"></div></section>';
  $('extra-diet').value='Vegana';$('pantry-sync').setAttribute('aria-label','Sincronizza dispensa');$('pantry-sync').onclick=()=>window.Pantry.sync();
  const form=$('stock-form');
  function reset(){form.reset();delete form.dataset.key;$('stock-form-title').textContent='Aggiungi alla dispensa';$('stock-save').textContent='Aggiungi ingrediente';$('stock-cancel').hidden=true;$('stock-error').textContent='';}
  $('stock-cancel').onclick=reset;
  form.onsubmit=e=>{e.preventDefault();const success=window.Pantry.save({name:$('stock-name').value,quantity:$('stock-quantity').value,expires:$('stock-expiry').value},form.dataset.key||'');if(!success){$('stock-error').textContent='Ingrediente già presente o dati non validi. Modifica quello presente nella lista.';return;}reset();refreshPantry();toast('Dispensa aggiornata.');};
  $('stock-filter').oninput=drawStock;
  $('stock-list').onclick=e=>{const b=e.target.closest('[data-stock-edit],[data-stock-remove]');if(!b)return;const item=window.Pantry.items().find(i=>i.key===(b.dataset.stockEdit||b.dataset.stockRemove));if(!item)return;
   if(b.hasAttribute('data-stock-edit')){form.dataset.key=item.key;$('stock-name').value=item.name;$('stock-quantity').value=item.quantity;$('stock-expiry').value=item.expires;$('stock-form-title').textContent='Modifica ingrediente';$('stock-save').textContent='Salva modifica';$('stock-cancel').hidden=false;$('stock-error').textContent='';$('stock-name').focus();form.scrollIntoView({block:'nearest',behavior:'smooth'});}
   else if(confirm('Rimuovere '+item.name+' dalla dispensa condivisa?')){window.Pantry.remove(item.key);if(form.dataset.key===item.key)reset();}};
  $('pantry-basics').onchange=()=>{pantryBasics=$('pantry-basics').checked;try{localStorage.setItem('ricettario-pantry-basics',String(pantryBasics));}catch{} stockResults();};
  body.querySelectorAll('.extras-filters select,#extra-gluten,#stock-rescue').forEach(x=>x.onchange=stockResults);
  refreshPantry();
 }
 function expiryLabel(item){const n=P.daysUntil(item.expires);return !Number.isFinite(n)?'Nessuna scadenza':n<0?'Scaduto · '+item.expires.split('-').reverse().join('/'):n===0?'Scade oggi':n<=3?'Scade tra '+n+' '+(n===1?'giorno':'giorni'):'Scadenza '+item.expires.split('-').reverse().join('/');}
 function drawStock(){
  const all=window.Pantry.items(),q=P.key($('stock-filter').value);
  const items=all.filter(i=>!q||P.key(i.name).includes(q)).sort((a,b)=>P.daysUntil(a.expires)-P.daysUntil(b.expires)||a.name.localeCompare(b.name,'it'));
  $('stock-count').textContent='('+all.length+')';const urgent=all.filter(i=>P.daysUntil(i.expires)>=0&&P.daysUntil(i.expires)<=3),expired=all.filter(i=>P.daysUntil(i.expires)<0);
  $('stock-expiries').innerHTML=(urgent.length?'<p class="stock-notice">Da usare presto: '+esc(urgent.map(i=>i.name).join(', '))+'</p>':'')+(expired.length?'<p class="stock-notice expired">Scaduti (esclusi dai suggerimenti): '+esc(expired.map(i=>i.name).join(', '))+'</p>':'');
  $('stock-list').innerHTML=items.length?items.map(i=>'<article class="stock-item"><div><strong>'+esc(i.name)+'</strong>'+(i.quantity?'<small>'+esc(i.quantity)+'</small>':'')+'<small class="'+(P.daysUntil(i.expires)<0?'expired':P.daysUntil(i.expires)<=3?'expiring':'muted')+'">'+esc(expiryLabel(i))+'</small></div><div class="stock-actions"><button type="button" class="button subtle" data-stock-edit="'+esc(i.key)+'">Modifica</button><button type="button" class="button subtle" data-stock-remove="'+esc(i.key)+'" aria-label="Rimuovi '+esc(i.name)+'">×</button></div></article>').join(''):'<p class="muted">'+(all.length?'Nessun ingrediente trovato.':'La dispensa è vuota: aggiungi quello che hai.')+'</p>';
 }
 function stockResults(){
  const items=window.Pantry.items(),f=filters(),rescue=$('stock-rescue').checked;
  const matches=I.suggest(recipes(),f).map(x=>({...x,...P.stockCoverage(x.r,items,pantryBasics)})).filter(x=>x.ready&&(!rescue||x.expiring.length)).sort((a,b)=>a.earliest-b.earliest||b.expiring.length-a.expiring.length||I.time(a.r)-I.time(b.r)||a.r.title.localeCompare(b.r.title,'it'));
  $('extra-results').innerHTML='<h3>'+matches.length+' '+(matches.length===1?'ricetta pronta':'ricette pronte')+'</h3>'+(matches.length?matches.map(x=>recipeRow(x.r,minutes(I.time(x.r))+' · '+x.r.difficulty+' · Hai tutti gli ingredienti',x.expiring.length?'Da usare presto: '+x.expiring.map(i=>i.name).join(', '):'Nessun ingrediente obbligatorio da acquistare.')).join(''):'<p class="muted">Nessuna ricetta completa con la dispensa e i filtri attuali. Aggiorna gli ingredienti disponibili o modifica i filtri.</p>');
 }
 function refreshPantry(){if(!modal.open||mode!=='pantry'||!$('stock-list'))return;$('pantry-status').textContent=window.Pantry.status();drawStock();stockResults();}
 function dinnerForm(){
  title.textContent='Cosa cucino stasera?';desired=[];excluded=[];surpriseId='';
  body.innerHTML='<p class="muted">Non serve avere già gli ingredienti in casa: scegli cosa vi va di mangiare.</p>'
   +'<label>Quanto sbatti avete?<select id="dinner-effort">'+option('','Qualsiasi')+option('easy','Zero sbatti · facile, max 25 min')+option('normal','Un po’ di voglia · max 60 min, facile o media')+option('challenge','Ci metto del mio · privilegia media o difficile')+'</select></label>'
   +'<label>Ingredienti desiderati<div class="pantry-entry"><input id="pantry-input" list="pantry-suggestions" placeholder="Es. pere, cioccolato"><button class="button subtle" type="button" id="pantry-add" aria-label="Aggiungi ingrediente desiderato">＋</button></div></label>'+ingredientList()+'<div class="pantry-chips" id="pantry-chips"></div>'
   +'<fieldset id="ingredient-match" class="ingredient-match-choices"><legend>Quali ricette vuoi vedere?</legend><label class="ingredient-choice"><input type="radio" name="ingredient-match" value="any" checked><span><strong>Almeno uno degli ingredienti</strong><small>Ad esempio: pere oppure cioccolato.</small></span></label><label class="ingredient-choice"><input type="radio" name="ingredient-match" value="all"><span><strong>Tutti gli ingredienti insieme</strong><small>Ad esempio: pere e cioccolato nella stessa ricetta.</small></span></label></fieldset>'
   +'<label>Ingredienti da evitare<div class="pantry-entry"><input id="excluded-input" list="pantry-suggestions" placeholder="Es. peperoni"><button class="button subtle" type="button" id="excluded-add" aria-label="Escludi ingrediente">＋</button></div></label><div id="excluded-chips" class="pantry-chips"></div>'+filterForm()
   +'<label>Suggerimenti<select id="dinner-pref">'+option('','Ordina per tempo')+option('liked','Prima i nostri preferiti (due pollici)')+option('untried','Prima le ricette mai provate')+option('popular','Prima le più apprezzate e cucinate')+'</select></label><div class="workspace-actions">'+button('Trova ricette','find-dinner','primary')+button('🎲 Sorprendici!','surprise-dinner')+'</div><div id="dinner-surprise" aria-live="polite"></div><div id="extra-results" aria-live="polite"></div>';
  $('extra-diet').value='Vegana';
  const collect=(id,arr)=>{const input=$(id);for(const s of input.value.split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean)){if(s.length<=120&&I.normalize(s)&&!arr.some(x=>I.normalize(x)===I.normalize(s))&&arr.length<100)arr.push(s);}input.value='';};
  function draw(){for(const [id,arr] of [['pantry-chips',desired],['excluded-chips',excluded]]){const el=$(id);el.innerHTML=arr.map((s,i)=>'<button type="button" class="pantry-chip" data-index="'+i+'" aria-label="Rimuovi '+esc(s)+'">'+esc(s)+' ×</button>').join('');el.querySelectorAll('button').forEach(b=>b.onclick=()=>{arr.splice(Number(b.dataset.index),1);apply();});}}
  function apply(){collect('pantry-input',desired);collect('excluded-input',excluded);draw();surpriseId='';dinnerResults();}
  for(const [input,add] of [['pantry-input','pantry-add'],['excluded-input','excluded-add']]){$(add).onclick=apply;$(input).onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();apply();}};}
  $('find-dinner').onclick=apply;body.querySelectorAll('select,[name="ingredient-match"],#extra-gluten').forEach(x=>x.onchange=apply);
  $('surprise-dinner').onclick=()=>{const previous=surpriseId;apply();if(!dinnerMatches.length)return;const candidates=dinnerMatches.filter(x=>x.r.id!==previous);const pick=(candidates.length?candidates:dinnerMatches)[Math.floor(Math.random()*(candidates.length||dinnerMatches.length))];surpriseId=pick.r.id;$('dinner-surprise').innerHTML='<section class="dinner-pick"><h3>Stasera cuciniamo…</h3>'+recipeRow(pick.r,minutes(I.time(pick.r))+' · '+pick.r.difficulty,pick.r.description)+'</section>';};
  draw();dinnerResults();
 }
 function dinnerResults(){
  if(!modal.open||mode!=='dinner'||!$('dinner-pref'))return;
  const effort=$('dinner-effort').value,pref=$('dinner-pref').value,f=filters(),ingredientMatch=desired.length?($('ingredient-match').querySelector('input:checked')?.value||'any'):'none';
  dinnerMatches=I.suggest(recipes(),{...f,available:desired,ingredientMatch,excluded}).filter(x=>effort==='easy'?x.r.difficulty==='Facile'&&I.time(x.r)<=25:effort==='normal'?['Facile','Media'].includes(x.r.difficulty)&&I.time(x.r)<=60:true);
  const a=x=>window.Activity.get(x.r.id),score=x=>pref==='liked'?Number(a(x).boccia&&a(x).letizia):pref==='untried'?Number(!a(x).tried):pref==='popular'?Number(a(x).boccia)+Number(a(x).letizia):0;
  dinnerMatches.sort((x,y)=>score(y)-score(x)||(pref==='popular'?a(y).cooks-a(x).cooks:0)||(effort==='challenge'?Number(y.r.difficulty!=='Facile')-Number(x.r.difficulty!=='Facile'):0)||I.time(x.r)-I.time(y.r)||x.r.title.localeCompare(y.r.title,'it'));
  $('dinner-surprise').innerHTML='';$('surprise-dinner').disabled=!dinnerMatches.length;
  $('extra-results').innerHTML='<h3>'+dinnerMatches.length+' '+(dinnerMatches.length===1?'ricetta':'ricette')+'</h3>'+(dinnerMatches.length?dinnerMatches.map(x=>recipeRow(x.r,minutes(I.time(x.r))+' · '+x.r.difficulty+(a(x).boccia&&a(x).letizia?' · ♥ Approvata da entrambi':a(x).tried?' · Provata':' · Da provare'),desired.length?'Trovati: '+x.matchedIngredients.join(', '):x.r.description)).join(''):'<p class="muted">Nessuna ricetta con questi filtri. Prova a cambiare gli ingredienti, il tempo o il livello di sbatti.</p>');
 }
 function menuForm(){title.textContent='Menu senza ritegno';body.innerHTML='<p class="muted">Scegli il mood della serata. Ti proponiamo portate diverse, poi puoi salvare e modificare il menu.</p><label>Occasione<select id="menu-preset">'+I.presets.map(p=>option(p.id,p.name)).join('')+'</select></label><p class="muted" id="preset-description"></p>'+filterForm(false)+'<small>Il limite di tempo è per singola ricetta, non per l’intero menu.</small><label>Persone<input type="number" id="menu-people" min="1" max="100" step="1" value="2"></label><div class="workspace-actions">'+button('Genera menu','generate-menu','primary')+'</div><div id="generated-menu" aria-live="polite"></div>';
  $('extra-diet').value='Vegana';
  function invalidate(){generated=null;$('generated-menu').innerHTML='';}
  function updatePreset(){$('preset-description').textContent=I.presets.find(p=>p.id===$('menu-preset').value).description;invalidate();}
  $('menu-preset').onchange=updatePreset;body.querySelectorAll('.extras-filters select,#extra-gluten').forEach(s=>s.onchange=invalidate);$('generate-menu').onclick=generate;updatePreset();
 }
 function generate(){const p=I.presets.find(p=>p.id===$('menu-preset').value),f=filters();generated={p,...I.menu(recipes(),p,{...f,available:[]})};
  const items=generated.items,chosen=items.filter(x=>x.recipe);
  $('generated-menu').innerHTML='<h3>'+esc(p.name)+'</h3>'+items.map(x=>'<div class="generated-course"><span class="eyebrow">'+esc(x.course)+'</span>'+(x.recipe?recipeRow(x.recipe,minutes(I.time(x.recipe))+' · '+x.recipe.difficulty):'<p class="muted">Nessuna portata disponibile con questi filtri.</p>')+'</div>').join('')+(generated.missing?'<p class="muted">Menu parziale: allarga i filtri per completarlo.</p>':'')+(chosen.length?'<p class="muted">Somma dei tempi delle ricette: '+minutes(chosen.reduce((t,x)=>t+I.time(x.recipe),0))+' (alcune lavorazioni possono sovrapporsi).</p><div class="workspace-actions">'+button('Salva nel menu','save-generated','primary')+button('Rimescola','shuffle-menu')+'</div>':'');
  if(chosen.length){$('save-generated').onclick=()=>{const n=Number($('menu-people').value);if(!Number.isInteger(n)||n<1||n>100){toast('Inserisci un numero di persone valido.');return;}
    const current=chosen.filter(x=>recipes().some(r=>r.id===x.recipe.id));if(current.length!==chosen.length){toast('Il catalogo è cambiato: rigenera il menu.');return;}
    const m={id:'menu-'+crypto.randomUUID(),name:p.name.replace(/ 🐷| ❤️/g,''),serve:'',entries:current.map(x=>({recipeId:x.recipe.id,portions:n}))};state.menus.push(m);save();modal.close();window.Workspace?.selectMenu(m.id);toast('Menu creato!');};$('shuffle-menu').onclick=generate;}
 }
 function stats(){if(mode!=='stats')return;title.textContent='Il palmarès della forchetta';const rows=recipes().map(r=>({r,a:window.Activity.get(r.id)})),tried=rows.filter(x=>x.a.tried).length,liked=rows.filter(x=>x.a.boccia&&x.a.letizia).length,rank=rows.filter(x=>x.a.cooks>0).sort((a,b)=>b.a.cooks-a.a.cooks||a.r.title.localeCompare(b.r.title,'it')),total=rank.reduce((s,x)=>s+x.a.cooks,0);body.innerHTML='<div class="extra-stats">'+[['Provate',tried],['Da provare',rows.length-tried],['Doppio sì',liked],['Cucinate',total]].map(([l,v])=>'<div class="stat"><strong>'+v+'</strong><small>'+l+'</small></div>').join('')+'</div><h3>Le più cucinate</h3>'+(rank.length?rank.map((x,i)=>recipeRow(x.r,(i+1)+' · '+x.a.cooks+' '+(x.a.cooks===1?'volta':'volte'),x.a.boccia&&x.a.letizia?'Approvata da entrambi':'')).join(''):'<p class="muted">Ancora nessuna cucinata registrata. Usa «L’ho cucinata!» o termina un procedimento in modalità cucina.</p>')+'<small>Le statistiche iniziano dalla nuova versione, senza inventare cucinate passate.</small>';}
 let activeAlternative=null;
 function substitution(id,index){
  const r=recipes().find(x=>x.id===id);if(!r||!r.ingredients[index])return;
  const i=r.ingredients[index],key=I.ingredientKey(i.name),options=I.alternatives(i.name);
  activeAlternative={id,key};mode='substitution';title.textContent='Piano B: salva la ricetta';modal.showModal();
  body.innerHTML='<div><p class="muted">Ingrediente originale</p><h3>'+esc(i.name)+'</h3></div>'
   +'<section class="saved-alternatives"><h3>Le nostre alternative provate</h3><div id="saved-alternatives"></div>'+button('＋ Aggiungi alternativa provata','manual-sub','primary')+'</section>'
   +'<form id="alternative-form" class="alternative-form" hidden><h3 id="alternative-form-title">Nuova alternativa</h3><label>Ingrediente alternativo<input id="alternative-name" maxlength="200" required placeholder="Es. tofu vellutato"></label><label>Quantità (facoltativa)<input id="alternative-quantity" maxlength="100" placeholder="Es. 80 g oppure stessa quantità"></label><label>Com’è andata? (facoltativo)<textarea id="alternative-note" maxlength="500" rows="3" placeholder="Annota il risultato o gli accorgimenti"></textarea></label><p class="form-error" id="alternative-error" role="alert"></p><div class="workspace-actions"><button class="button primary" type="submit">Salva alternativa</button><button class="button subtle" type="button" id="cancel-alternative">Annulla</button></div></form>'
   +'<section><h3>Idee da provare</h3><p class="muted">Verifica quantità, funzione dell’ingrediente e allergeni. Queste idee non sono ancora registrate come provate.</p>'
   +(options.length?options.map((a,n)=>'<section class="substitution-option"><h3>'+esc(a.name)+'</h3><p>'+esc(a.note)+'</p><button class="button subtle" type="button" data-sub-index="'+n+'">Registra se provata</button></section>').join(''):'<p class="muted">Nessun suggerimento automatico per questo ingrediente.</p>')+'</section>';
  const form=$('alternative-form');
  function edit(entry={}){
   form.dataset.entry=entry.id||'';$('alternative-form-title').textContent=entry.id?'Modifica alternativa':'Nuova alternativa';
   $('alternative-name').value=entry.name||'';$('alternative-quantity').value=entry.quantity||'';$('alternative-note').value=entry.note||'';$('alternative-error').textContent='';
   form.hidden=false;$('alternative-name').focus();form.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
  $('manual-sub').onclick=()=>edit();
  $('cancel-alternative').onclick=()=>{form.hidden=true;form.reset();delete form.dataset.entry;};
  body.querySelectorAll('[data-sub-index]').forEach(b=>b.onclick=()=>{const a=options[Number(b.dataset.subIndex)];edit({name:a.name});});
  $('saved-alternatives').onclick=e=>{
   const b=e.target.closest('[data-alt-edit],[data-alt-remove]');if(!b)return;
   const entry=window.Activity.get(id).alternatives.find(a=>a.id===(b.dataset.altEdit||b.dataset.altRemove)&&a.key===key);
   if(!entry)return;
   if(b.hasAttribute('data-alt-edit'))edit(entry);
   else if(confirm('Rimuovere questa alternativa provata?')){
    if(window.Activity.removeAlternative(id,key,entry.id)){if(form.dataset.entry===entry.id)$('cancel-alternative').click();toast('Alternativa rimossa.');}
    else toast('Alternativa non disponibile.');
   }
  };
  form.onsubmit=e=>{
   e.preventDefault();const name=$('alternative-name').value.trim(),quantity=$('alternative-quantity').value.trim(),note=$('alternative-note').value.trim();
   if(!name){$('alternative-error').textContent='Inserisci il nome dell’ingrediente alternativo.';return;}
   if(I.ingredientKey(name)===key){$('alternative-error').textContent='Inserisci un ingrediente diverso da quello originale.';return;}
   if(!window.Activity.saveAlternative(id,key,{id:form.dataset.entry||null,name,quantity,note})){$('alternative-error').textContent='Salvataggio non riuscito: controlla i campi o riapri la ricetta.';return;}
   form.hidden=true;form.reset();delete form.dataset.entry;toast('Alternativa salvata. Ricetta originale invariata.');
  };
  refreshAlternatives();
 }
 function refreshAlternatives(){
  if(!modal.open||mode!=='substitution'||!activeAlternative||!$('saved-alternatives'))return;
  const {id,key}=activeAlternative;
  const entries=window.Activity.get(id).alternatives.filter(a=>a.key===key);
  $('saved-alternatives').innerHTML=entries.length?entries.map(a=>'<article class="substitution-option"><h4>'+esc(a.name)+'</h4>'+(a.quantity?'<p><strong>Quantità:</strong> '+esc(a.quantity)+'</p>':'')+(a.note?'<p>'+esc(a.note)+'</p>':'')+'<div class="workspace-actions"><button type="button" class="button subtle" data-alt-edit="'+esc(a.id)+'">Modifica</button><button type="button" class="button subtle" data-alt-remove="'+esc(a.id)+'">Rimuovi</button></div></article>').join(''):'<p class="muted">Nessuna alternativa provata registrata.</p>';
 }
 $('close-extras').onclick=()=>modal.close();
 document.addEventListener('click',e=>{const b=e.target.closest('[data-extra],[data-substitute],[data-extra-route]');if(!b)return;if(b.dataset.extra)open(b.dataset.extra);else if(b.hasAttribute('data-substitute'))substitution(b.dataset.id,Number(b.dataset.substitute));else if(b.hasAttribute('data-extra-route')){modal.close();if(b.hash===location.hash)openRoute();}});
 window.Extras={refreshStats:()=>{if(modal.open&&mode==='stats')stats();else if(modal.open&&mode==='dinner'&&!surpriseId)dinnerResults();},refreshAlternatives,refreshPantry};
})();
