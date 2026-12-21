'use strict';
(function(){
 const I=window.RecipeIntelligence,modal=$('extras-dialog'),body=$('extras-body'),title=$('extras-title');
 const esc=safeText,button=(label,id,style='subtle')=>'<button type="button" class="button '+style+'" id="'+id+'">'+label+'</button>';
 const option=(v,label=v)=>'<option value="'+esc(v)+'">'+esc(label)+'</option>';
 const select=(name,id,choices,all)=>'<label>'+name+'<select id="'+id+'">'+option('',all)+choices.map(v=>Array.isArray(v)?option(...v):option(v)).join('')+'</select></label>';
 const pantryKey='ricettario-pantry-v1';let available=[],mode='',generated=null;
 try{available=JSON.parse(localStorage.getItem(pantryKey)||'[]').filter(x=>typeof x==='string').slice(0,100);}catch{}
 function persistPantry(){try{localStorage.setItem(pantryKey,JSON.stringify(available));}catch{}}
 function open(which){mode=which;generated=null;modal.showModal();if(mode==='stats')stats();else if(mode==='menu')menuForm();else searchForm();}
 function listItems(){return [...new Set(recipes().flatMap(r=>r.ingredients.map(i=>i.name.trim())).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'it'));}
 function pantryControls(){return '<label>Cosa avete in dispensa?<div class="pantry-entry"><input id="pantry-input" list="pantry-suggestions" placeholder="Es. patate, funghi, noci"><button class="button subtle" type="button" id="pantry-add">＋</button></div></label><datalist id="pantry-suggestions">'+listItems().map(s=>option(s)).join('')+'</datalist><div class="pantry-chips" id="pantry-chips"></div><fieldset id="ingredient-match" class="ingredient-match-choices"><legend>Quali ricette vuoi vedere?</legend><label class="ingredient-choice"><input type="radio" name="ingredient-match" value="any" checked><span><strong>Almeno uno degli ingredienti</strong><small>Ad esempio: pere oppure cioccolato.</small></span></label><label class="ingredient-choice"><input type="radio" name="ingredient-match" value="all"><span><strong>Tutti gli ingredienti insieme</strong><small>Ad esempio: pere e cioccolato nella stessa ricetta.</small></span></label></fieldset><label class="inline-check"><input type="checkbox" id="pantry-basics" checked> Considera già disponibili sale, pepe, acqua e olio di base.</label><small>La dispensa è salvata su questo dispositivo. Le quantità non vengono controllate.</small>';}
 function bindPantry(update){const chips=$('pantry-chips');function draw(){chips.innerHTML=available.map((s,i)=>'<button type="button" class="pantry-chip" data-pantry-index="'+i+'" aria-label="Rimuovi '+esc(s)+'">'+esc(s)+' ×</button>').join('');chips.querySelectorAll('button').forEach(b=>b.onclick=()=>{available.splice(Number(b.dataset.pantryIndex),1);persistPantry();draw();update();});}
  const add=()=>{for(const s of $('pantry-input').value.split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean)){if(s.length<=120&&I.normalize(s)&&!available.some(x=>I.normalize(x)===I.normalize(s))&&available.length<100)available.push(s);} $('pantry-input').value='';persistPantry();draw();update();};
  $('pantry-add').onclick=add;$('pantry-input').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add();}};$('pantry-basics').onchange=add;draw();return add;
 }
 function filters(){return {available,basics:$('pantry-basics')?.checked!==false,time:Number($('extra-time')?.value)||0,difficulty:$('extra-difficulty')?.value||'',category:$('extra-category')?.value||'',diet:$('extra-diet')?.value||'',glutenFree:$('extra-gluten')?.checked===true,status:$('extra-status')?.value||'',getActivity:window.Activity.get};}
 function filterForm(includeCategory=true){return '<div class="extras-filters">'+select('Tempo totale','extra-time',[[15,'15 minuti'],[30,'30 minuti'],[45,'45 minuti'],[60,'1 ora'],[90,'1 ora e mezza'],[120,'2 ore']],'Qualsiasi')+select('Difficoltà','extra-difficulty',DIFFICULTIES,'Qualsiasi')+(includeCategory?select('Tipo di pasto','extra-category',CATEGORIES,'Qualsiasi'):'')+select('Alimentazione','extra-diet',DIETS,'Qualsiasi')+select('Stato','extra-status',[['untried','Da provare'],['tried','Provate']],'Tutte')+'</div><label class="inline-check"><input type="checkbox" id="extra-gluten"> Solo ricette senza glutine</label>';}
 function searchForm(){title.textContent=mode==='pantry'?'La dispensa del miracolo':'Cosa cucino stasera?';body.innerHTML='<p class="muted">'+(mode==='pantry'?'Scopri cosa riesci a cucinare con quello che hai già.':'Tempo, sbatti e ingredienti: troviamo qualcosa che vi vada a genio.')+'</p>'+pantryControls()+filterForm()+'<div class="workspace-actions">'+button('Trova ricette','find-dinner','primary')+'</div><div id="extra-results" aria-live="polite"></div>';
  $('extra-diet').value='Vegana';const apply=bindPantry(results);$('find-dinner').onclick=apply;body.querySelectorAll('select,[name="ingredient-match"],#extra-gluten').forEach(x=>x.onchange=apply);results();
 }
 function recipeRow(r,label,sub=''){return '<article class="extra-recipe">'+photo(r)+'<div><a class="extra-recipe-title" data-extra-route href="#ricetta/'+encodeURIComponent(r.id)+'">'+esc(r.title)+'</a><small>'+esc(label)+'</small>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div></article>';}
 function results(){const f=filters();if(mode==='pantry'&&!available.length){$('extra-results').innerHTML='<p class="muted">Aggiungi almeno un ingrediente per trovare le ricette.</p>';return;}
  const ingredientMatch=available.length?($('ingredient-match').querySelector('input:checked')?.value||'any'):'none';
  const matches=I.suggest(recipes(),{...f,ingredientMatch});$('extra-results').innerHTML='<h3>'+matches.length+' '+(matches.length===1?'ricetta':'ricette')+'</h3>'+(matches.length?matches.map(x=>recipeRow(x.r,minutes(I.time(x.r))+' · '+x.r.difficulty+(available.length?' · '+Math.round(x.ratio*100)+'% dispensa · '+x.matchedIngredients.length+'/'+available.length+' ingredienti scelti':'')+(window.Activity.get(x.r.id).tried?' · Provata':''),available.length?('Trovati: '+x.matchedIngredients.join(', ')+'. '+(x.missing.length?'Da comprare: '+x.missing.map(i=>i.name).join(', '):'Hai tutto!')):x.r.description)).join(''):'<p class="muted">Nessuna ricetta con questi filtri. Prova a rimuovere un ingrediente, scegliere «Almeno uno degli ingredienti» oppure allargare gli altri filtri.</p>');}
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
 window.Extras={refreshStats:()=>{if(modal.open&&mode==='stats')stats();},refreshAlternatives};
})();
