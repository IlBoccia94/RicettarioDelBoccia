'use strict';
const $ = id => document.getElementById(id);
const CATEGORIES = ['Antipasto','Primo','Secondo','Contorno','Piatto unico','Dessert','Colazione','Snack','Bevanda','Preparazione di base','Altro'];
const DIETS = ['Vegana','Vegetariana','Onnivora','Altro'];
const GLUTEN_FREE_LABEL = 'Senza glutine';
const DIET_FILTERS = [...DIETS, GLUTEN_FREE_LABEL];
const GLUTEN_FREE_NOTICE = 'Per persone celiache: scegli prodotti trasformati con dicitura «senza glutine», verifica anche condimenti, spezie e ingredienti facoltativi ed evita contaminazioni con utensili, superfici e olio di cottura condivisi.';
const DIFFICULTIES = ['Facile','Media','Difficile'];
const LEGACY_STORAGE_KEY = 'ricettario-boccia-v1';
const STORAGE_KEY = 'ricettario-boccia-v22-journal';
const CATALOG_MIGRATION = 2;
const tools = window.RecipeTools;
let seed = []; // populated temporarily from Supabase only during legacy migration
// Etichette precedenti: migra solo le versioni locali con composizione non modificata.
const LEGACY_GF_NAMES = {"risotto-zafferano-zucchine-limone":{"3":"brodo vegetale caldo","6":"Philadelphia vegetale (facoltativo)"},"tacos-lenticchie-avocado":{"0":"tortillas piccole vegane","8":"yogurt vegetale bianco non zuccherato"},"curry-ceci-spinaci-cocco":{"2":"latte di cocco da cucina","7":"mix di curcuma, cumino e coriandolo"},"frittelle-zucchine-ceci":{"1":"farina di ceci","6":"yogurt vegetale bianco (facoltativo)"},"mousse-fondente-arancia":{"0":"cioccolato fondente vegano","1":"panna vegetale da montare, ben fredda","3":"zucchero a velo (facoltativo)"}};
const safeText = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const fold = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const totalMin = r => r.prep + r.cook + r.rest;
const total = r => r.prep + (r.cookMax ?? r.cook) + (r.restMax ?? r.rest);
const minutes = n => n >= 60 ? Math.floor(n / 60) + ' h' + (n % 60 ? ' ' + n % 60 + ' min' : '') : n + ' min';
const numberFormat = new Intl.NumberFormat('it-IT',{maximumFractionDigits:2});
const timeRange = (min,max=min) => min===max ? minutes(min) : minutes(min)+' – '+minutes(max);
const yieldNumber = (r,n=r.servings) => r.servingsMax>r.servings ? n+'–'+Math.round(n*r.servingsMax/r.servings) : String(n);
const yieldText = (r,n=r.servings) => yieldNumber(r,n)+' '+(r.servingLabel||'porzioni');
// Migrazione solo delle categorie legacy; conserva le scelte esplicite dell'utente.
function migrateCatalogRecipes(list,migration){
  const version=Number.isInteger(migration)?migration:0;
  if(version>=CATALOG_MIGRATION)return list;
  return list.map(r=>{
    let category=r.category;
    if(version<1&&r.id==='olive-croccanti-panatura-vegana'&&category==='Antipasto')category='Snack';
    if(Array.isArray(r.categories)&&r.categories.length)return {...r,category,categories:[category,...r.categories.filter(c=>c!==r.category&&c!==category)]};
    if(r.id==='mozzarella-vegana-bocconcini'&&category==='Altro')category='Preparazione di base';
    const base=seed.find(x=>x.id===r.id)||state.overrides.find(x=>x.id===r.id);
    return {...r,category,categories:base?.category===category?[...tools.categories(base)]:[category]};
  });
}
const defaultState = () => ({catalogReady:false,catalogMigration:CATALOG_MIGRATION,overrides:[],removed:[],favorites:[],checks:{},shopping:tools.emptyShopping(),menus:[],timer:null,syncBase:null});
let state = defaultState(), persistent = true;
function toast(message){$('toast').textContent=message; clearTimeout(toast.timer); toast.timer=setTimeout(()=>$('toast').textContent='',3500);}
function isRecipe(r){
  return !!r && typeof r.id==='string' && /^[a-zA-Z0-9_-]+$/.test(r.id) &&
    typeof r.title==='string' && r.title.trim() && typeof r.description==='string' &&
    CATEGORIES.includes(r.category) && (r.categories===undefined||(Array.isArray(r.categories)&&r.categories.length>0&&r.categories[0]===r.category&&new Set(r.categories).size===r.categories.length&&r.categories.every(c=>CATEGORIES.includes(c)))) && DIETS.includes(r.diet) && DIFFICULTIES.includes(r.difficulty) &&
    (r.glutenFree===undefined||typeof r.glutenFree==='boolean') &&
    Number.isInteger(r.servings) && r.servings>=1 && r.servings<=100 &&
    (r.servingsMax===undefined||(Number.isInteger(r.servingsMax)&&r.servingsMax>=r.servings&&r.servingsMax<=100)) &&
    (r.servingLabel===undefined||typeof r.servingLabel==='string') &&
    ['prep','cook','rest'].every(k=>Number.isInteger(r[k]) && r[k]>=0 && r[k]<=9999) &&
    (r.cookMax===undefined||(Number.isInteger(r.cookMax)&&r.cookMax>=r.cook&&r.cookMax<=9999)) &&
    (r.restMax===undefined||(Number.isInteger(r.restMax)&&r.restMax>=r.rest&&r.restMax<=9999)) &&
    typeof r.image==='string' && typeof r.ahead==='string' && typeof r.createdAt==='string' &&
    Array.isArray(r.ingredients) && r.ingredients.length>0 && r.ingredients.every(i=>i && (i.amount===null||(Number.isFinite(i.amount)&&i.amount>=0)) && (i.amountMax===undefined||(Number.isFinite(i.amount)&&Number.isFinite(i.amountMax)&&i.amountMax>=i.amount)) && typeof i.name==='string' && i.name.trim() && typeof i.unit==='string') &&
    Array.isArray(r.steps) && r.steps.length>0 && r.steps.every(s=>typeof s==='string'&&s.trim()) &&
    Array.isArray(r.tips) && r.tips.every(s=>typeof s==='string');
}
let legacyData=null;
try{const raw=localStorage.getItem(LEGACY_STORAGE_KEY);if(raw)legacyData=JSON.parse(raw);}catch{persistent=false}
function hydrate(data){
  return {...defaultState(),catalogReady:data.catalogReady===true,
    overrides:Array.isArray(data.overrides)?data.overrides.filter(isRecipe):[],
    removed:Array.isArray(data.removed)?data.removed.filter(x=>typeof x==='string'):[],
    favorites:Array.isArray(data.favorites)?data.favorites.filter(x=>typeof x==='string'):[],
    checks:data.checks&&typeof data.checks==='object'&&!Array.isArray(data.checks)?data.checks:{},
    shopping:tools.cleanShopping(data.shopping),menus:tools.cleanMenus(data.menus),
    timer:data.timer&&Number.isFinite(data.timer.deadline)&&typeof data.timer.label==='string'?data.timer:null,
    syncBase:data.syncBase&&typeof data.syncBase==='object'?data.syncBase:null};
}
if(legacyData){const old=hydrate(legacyData);state.checks=old.checks;state.timer=old.timer;}
function save(notifySync=true){
  if(!state.catalogReady)return false;
  const result=window.CatalogCache.save(state);
  result.done.then(ok=>{persistent=ok;if(!ok)toast('Memoria locale non disponibile. Esporta le ricette per conservarle.');});
  if(notifySync)window.RecipeSync?.schedule();
  return true;
}
function withDietMetadata(r,base){
  // Non attribuire automaticamente il senza glutine a ricette locali modificate.
  if(r.glutenFree!==undefined||!base?.glutenFree)return r;
  const legacy=LEGACY_GF_NAMES[r.id]||{};
  const sameInstructions=JSON.stringify(r.steps)===JSON.stringify(base.steps)&&JSON.stringify(r.tips)===JSON.stringify(base.tips)&&r.ahead===base.ahead;
  const sameIngredients=r.ingredients.length===base.ingredients.length&&r.ingredients.every((ingredient,index)=>ingredient.name===base.ingredients[index].name||ingredient.name===legacy[index]);
  if(!sameInstructions||!sameIngredients)return r;
  return {...r,glutenFree:true,ingredients:r.ingredients.map((ingredient,index)=>({...ingredient,name:base.ingredients[index].name}))};
}
// Production catalog is the full cached database snapshot, not a local seed.
function recipes(){return state.overrides.filter(r=>!state.removed.includes(r.id));}
function matchesDiet(r,diet){return !diet||(diet===GLUTEN_FREE_LABEL?r.glutenFree===true:r.diet===diet);}
function matchesSearch(r,query){return !query||query.split(/\s+/).every(word=>fold([r.title,r.description,...tools.categories(r),r.diet,r.glutenFree===true?GLUTEN_FREE_LABEL:'',...r.ingredients.map(i=>i.name)].join(' ')).includes(word));}
let favoritesOnly=false, triedTab="all", selectedId=null, currentPortions=2, editingId=null;
let installPrompt=null;
function fillSelect(id,options,all){const el=$(id);el.replaceChildren();if(all)el.add(new Option(all,''));options.forEach(o=>el.add(new Option(o,o)));}
const FILTERS={category:CATEGORIES,diet:DIET_FILTERS,difficulty:DIFFICULTIES,time:[['30','Fino a 30 min'],['60','31–60 min'],['90','61–90 min'],['120','91–120 min'],['over','Oltre 2 ore']]};
function checkboxes(container,options,selected=[]){
  container.innerHTML=options.map(o=>{const [value,label]=Array.isArray(o)?o:[o,o];return '<label class="choice"><input type="checkbox" value="'+safeText(value)+'" '+(selected.includes(value)?'checked':'')+'> <span>'+safeText(label)+'</span></label>';}).join('');
}
function choices(id){return [...$(id).querySelectorAll('input:checked')].map(e=>e.value);}
function updateFilterLabels(){Object.keys(FILTERS).forEach(id=>{const picked=choices(id);$(id).querySelector('[data-selection]').textContent=picked.length?(picked.length===1?$(id).querySelector('input:checked').nextElementSibling.textContent:picked.length+' selezionati'):(id==='time'?'Qualsiasi':'Tutte');});}
Object.entries(FILTERS).forEach(([id,options])=>checkboxes($(id).querySelector('.filter-options'),options));
$('diet').querySelector('.filter-options').insertAdjacentHTML('beforeend','<small>Senza glutine restringe ulteriormente le altre scelte.</small>');
fillSelect('edit-diet',DIETS);fillSelect('edit-difficulty',DIFFICULTIES);
function imageSource(recipe){const value=recipe.image.trim();if(/^assets\/[a-zA-Z0-9_.-]+$/.test(value))return value;try{const u=new URL(value);return u.protocol==='https:'?u.href:'';}catch{return '';}}
function photo(r){const url=imageSource(r);return '<div class="photo"><span class="photo-placeholder">'+safeText(r.title)+'</span>'+(url?'<img src="'+safeText(url)+'" alt="'+safeText(r.title)+'" '+(selectedId?'':'loading="lazy"')+' decoding="async">':'')+'</div>';}
function bindImageErrors(scope){scope.querySelectorAll('img').forEach(img=>{const hide=()=>img.hidden=true;img.addEventListener('error',hide,{once:true});if(img.complete&&!img.naturalWidth)hide();});}
function badge(r){return '<div class="badges">'+tools.categories(r).map(c=>'<span class="badge category-badge">'+safeText(c)+'</span>').join('')+'<span class="badge diet">'+safeText(r.diet)+'</span>'+(r.glutenFree===true?'<span class="badge gluten-free">Senza glutine</span>':'')+'</div>';}
function isFavorite(id){return window.Activity?.get(id).tried??state.favorites.includes(id);}
function doubleLiked(id){const a=window.Activity?.get(id);return Boolean(a?.boccia&&a?.letizia);}
function difficultyHtml(r){return '<span class="difficulty-dot '+fold(r.difficulty)+'"></span>'+safeText(r.difficulty);}
function renderCatalog(){
  const query=fold($('search').value.trim()),filters=Object.fromEntries(Object.keys(FILTERS).map(id=>[id,choices(id)]));
  updateFilterLabels();
  const status=$('tried-filter').value;
  let list=recipes().filter(r=>(!favoritesOnly||(isFavorite(r.id)&&(triedTab!=='liked'||doubleLiked(r.id))))&&(favoritesOnly||!status||(status==='untried'?!isFavorite(r.id):status==='liked'?doubleLiked(r.id):isFavorite(r.id)))&&tools.match(r,filters)&&matchesSearch(r,query));
  $('tried-tabs').hidden=!favoritesOnly;$('tried-filter-label').hidden=favoritesOnly;
  $('tried-all').setAttribute('aria-pressed',String(triedTab==='all'));$('tried-liked').setAttribute('aria-pressed',String(triedTab==='liked'));
  if($('sort').value==='title')list.sort((a,b)=>a.title.localeCompare(b.title,'it'));
  else if($('sort').value==='cooks')list.sort((a,b)=>(window.Activity?.get(b.id).cooks||0)-(window.Activity?.get(a.id).cooks||0)||a.title.localeCompare(b.title,'it'));
  else if($('sort').value==='time')list.sort((a,b)=>total(a)-total(b));
  else list.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
  $('recipe-count').textContent=list.length;
  $('collection-title').firstChild.textContent=favoritesOnly?(triedTab==='liked'?'Preferiti ':'Ricette provate '):'Tutte le ricette ';
  setNavigation(favoritesOnly?'favorites':'all');
  $('recipe-list').innerHTML=list.map(r=>'<article class="recipe-card">'+photo(r)+'<div class="card-body">'+badge(r)+'<h3><a href="#ricetta/'+encodeURIComponent(r.id)+'">'+safeText(r.title)+'</a></h3><p>'+safeText(r.description)+'</p><div class="card-metadata"><span>◷ '+timeRange(totalMin(r),total(r))+'</span><span>'+difficultyHtml(r)+'</span><span>'+safeText(yieldText(r))+'</span></div>'+(window.Activity?.controls(r.id)||'')+'<a class="card-link" href="#ricetta/'+encodeURIComponent(r.id)+'">Apri ricetta →</a></div></article>').join('');
  $('empty').hidden=list.length>0;bindImageErrors($('recipe-list'));
}
function toggleFavorite(id){const a=window.Activity?.get(id);if(a){if(a.tried&&(a.boccia||a.letizia)&&!confirm('Segnare come da provare? Verranno rimossi entrambi i pollici.'))return;window.Activity.change(id,'tried',!a.tried);}else{state.favorites=isFavorite(id)?state.favorites.filter(x=>x!==id):[...state.favorites,id];save();if(selectedId)renderDetail();else renderCatalog();}}
function resetFilters(){$('search').value='';$('tried-filter').value='';Object.keys(FILTERS).forEach(id=>{$(id).open=false;$(id).querySelectorAll('input').forEach(e=>e.checked=false);});renderCatalog();}
function catalog(favorites){favoritesOnly=favorites;triedTab="all";selectedId=null;if(location.hash){history.replaceState(null,'',location.pathname+location.search);}showCatalog();resetFilters();}
function setNavigation(active){['all','favorites','menus','shopping'].forEach(id=>{const el=$('nav-'+id);el.classList.toggle('active',id===active);el.setAttribute('aria-pressed',String(id===active));});}
function switchView(id){['catalog','detail','workspace','cooking'].forEach(v=>$(v).hidden=v!==id);if(id!=='cooking')window.Workspace?.releaseWake();}
function showCatalog(){switchView('catalog');document.title='Il Ricettario delle Palline';renderCatalog();}
function openRoute(){
  if(!state.catalogReady)return;
  if(window.Workspace?.route(location.hash))return;
  const match=location.hash.match(/^#ricetta\/([a-zA-Z0-9_-]+)$/);
  if(match){const r=recipes().find(r=>r.id===match[1]);if(r){if(selectedId!==r.id)currentPortions=r.servings;selectedId=r.id;renderDetail();window.scrollTo(0,0);return;}}
  selectedId=null;showCatalog();
}
function checkData(r){const x=state.checks[r.id];return {ingredients:Array.isArray(x?.ingredients)?x.ingredients:[],steps:Array.isArray(x?.steps)?x.steps:[]};}
function renderDetail(){
  const r=recipes().find(r=>r.id===selectedId);if(!r){catalog(false);return;}
  switchView('detail');setNavigation(favoritesOnly?'favorites':'all');document.title=r.title+' | Il Ricettario delle Palline';
  const checks=checkData(r);
  $('detail').innerHTML='<a href="#" class="back">← Tutte le ricette</a><article><div class="detail-hero">'+photo(r)+'<div class="detail-intro">'+badge(r)+'<h1>'+safeText(r.title)+'</h1><p>'+safeText(r.description)+'</p><div class="detail-btns"><button class="button primary" id="start-cooking">▶ Modalità cucina</button><button class="button subtle" id="add-shopping">＋ Spesa</button><button class="button subtle" id="add-menu">＋ Menu</button><button class="button subtle" id="edit-recipe">Modifica</button><button class="button subtle" id="print-recipe">Stampa</button><button class="button subtle danger" id="delete-recipe">Elimina</button></div></div></div><div id="activity-detail">'+(window.Activity?.detail(r)||'')+'</div><div class="details-stats">'+[['Preparazione',minutes(r.prep)],['Cottura',timeRange(r.cook,r.cookMax??r.cook)],['Riposo',timeRange(r.rest,r.restMax??r.rest)],['Tempo totale',timeRange(totalMin(r),total(r))],['Difficoltà',difficultyHtml(r)]].map(([label,value])=>'<div class="stat"><small>'+label+'</small><strong>'+value+'</strong></div>').join('')+'</div>'+(r.glutenFree===true?'<p class="gluten-notice">'+safeText(GLUTEN_FREE_NOTICE)+'</p>':'')+'<div class="detail-columns"><section class="panel"><div class="panel-head"><h2>Ingredienti</h2><div class="servings"><button id="portion-minus" aria-label="Riduci porzioni" '+(currentPortions<=1?'disabled':'')+'>−</button><strong id="portion-number">'+yieldNumber(r,currentPortions)+'</strong><button id="portion-plus" aria-label="Aumenta porzioni" '+(currentPortions>=100?'disabled':'')+'>+</button> '+safeText(r.servingLabel||'porzioni')+'</div></div><ul id="ingredient-list" class="ingredient-list">'+r.ingredients.map((i,n)=>'<li class="'+(checks.ingredients.includes(n)?'checked':'')+'"><label><input type="checkbox" data-check="ingredients" data-index="'+n+'" '+(checks.ingredients.includes(n)?'checked':'')+'><span class="check-text"><b data-qty="'+n+'">'+quantity(i,r)+'</b> '+safeText(i.name)+'</span></label><button type="button" class="ingredient-alt" data-substitute="'+n+'" data-id="'+safeText(r.id)+'" aria-label="Alternative per '+safeText(i.name)+'">Alternative</button></li>').join('')+'</ul></section><section class="panel"><div class="panel-head"><h2>Procedimento</h2><span class="progress" id="step-progress">'+checks.steps.filter(n=>Number.isInteger(n)&&n>=0&&n<r.steps.length).length+' / '+r.steps.length+' completati</span></div><ol class="step-list">'+r.steps.map((s,n)=>'<li class="'+(checks.steps.includes(n)?'checked':'')+'"><label><span class="step-no">'+(n+1)+'</span><input type="checkbox" data-check="steps" data-index="'+n+'" '+(checks.steps.includes(n)?'checked':'')+' aria-label="Completa passaggio '+(n+1)+'"><span class="check-text">'+safeText(s)+'</span></label></li>').join('')+'</ol><button id="reset-checks" class="text-button">Azzera checklist</button></section></div><div class="notes">'+(r.ahead?'<section class="note"><h3>Preparazione in anticipo</h3><p>'+safeText(r.ahead)+'</p></section>':'')+(r.tips.length?'<section class="note"><h3>Consigli</h3><ul>'+r.tips.map(t=>'<li>'+safeText(t)+'</li>').join('')+'</ul></section>':'')+'</div></article>';
  bindImageErrors($('detail'));
  $('portion-minus').onclick=()=>changePortions(-1,r);
  $('portion-plus').onclick=()=>changePortions(1,r);
  $('start-cooking').onclick=()=>window.Workspace.startCooking(r,currentPortions);
  $('add-shopping').onclick=()=>window.Workspace.addShopping(r,currentPortions);
  $('add-menu').onclick=()=>window.Workspace.pickMenu(r,currentPortions);
  $('edit-recipe').onclick=()=>openEditor(r);
  $('print-recipe').onclick=()=>window.print();
  $('delete-recipe').onclick=()=>{if(confirm('Eliminare questa ricetta dalla raccolta condivisa?')){state.overrides=state.overrides.filter(x=>x.id!==r.id);state.removed=[...new Set([...state.removed,r.id])];state.favorites=state.favorites.filter(id=>id!==r.id);delete state.checks[r.id];save();catalog(false);toast('Ricetta eliminata.');}};
  $('reset-checks').onclick=()=>{delete state.checks[r.id];save();renderDetail();};
  $('detail').querySelectorAll('[data-check]').forEach(input=>input.onchange=()=>{
    const check=checkData(r),type=input.dataset.check,index=Number(input.dataset.index);check[type]=input.checked?[...new Set([...check[type],index])]:check[type].filter(x=>x!==index);
    state.checks[r.id]=check;save();input.closest('li').classList.toggle('checked',input.checked);$('step-progress').textContent=check.steps.length+' / '+r.steps.length+' completati';
  });
}
function quantity(i,r){let q=i.amount===null?'':numberFormat.format(i.amount*currentPortions/r.servings);if(i.amountMax>i.amount)q+='–'+numberFormat.format(i.amountMax*currentPortions/r.servings);return safeText([q,i.unit].filter(Boolean).join(' '));}
function changePortions(delta,r){currentPortions=Math.max(1,Math.min(100,currentPortions+delta));$('portion-number').textContent=yieldNumber(r,currentPortions);$('portion-minus').disabled=currentPortions<=1;$('portion-plus').disabled=currentPortions>=100;$('ingredient-list').querySelectorAll('[data-qty]').forEach(el=>el.innerHTML=quantity(r.ingredients[Number(el.dataset.qty)],r));}
function clearGlutenFree(){ $('edit-gluten-free').checked=false; }
function addIngredient(i={amount:null,unit:'',name:''}){
  const row=document.createElement('div');row.className='ingredient-row';row.innerHTML='<input aria-label="Quantità" type="number" min="0" step="any" placeholder="q.b." value="'+safeText(i.amount??'')+'"><input aria-label="Quantità massima (facoltativa)" type="number" min="0" step="any" placeholder="max" value="'+safeText(i.amountMax??'')+'"><input aria-label="Unità" placeholder="g / ml" value="'+safeText(i.unit)+'"><input aria-label="Nome ingrediente" placeholder="Ingrediente" value="'+safeText(i.name)+'" required><button type="button" class="icon-button" aria-label="Rimuovi ingrediente">×</button>';row.querySelector('input[aria-label="Nome ingrediente"]').oninput=clearGlutenFree;row.querySelector('button').onclick=()=>{clearGlutenFree();if($('ingredient-editor').children.length>1)row.remove();else row.querySelectorAll('input').forEach(x=>x.value='');};$('ingredient-editor').append(row);
}
let importEditorCallback=null,coverObjectURL='',coverUploading=false;
function clearCoverFile(){
  if(coverObjectURL)URL.revokeObjectURL(coverObjectURL);
  coverObjectURL='';$('edit-cover-file').value='';$('edit-cover-code').value='';$('edit-cover-code').required=false;$('edit-cover-code-field').hidden=true;$('edit-cover-status').textContent='';
}
function refreshCoverPreview(){
  const url=coverObjectURL||imageSource({image:$('edit-image').value});
  const img=$('edit-cover-preview');img.hidden=!url;
  $('edit-cover-placeholder').hidden=!!url;
  if(url)img.src=url;else img.removeAttribute('src');
  $('edit-cover-remove').disabled=!url&&!$('edit-image').value;
}
$('edit-cover-preview').onerror=()=>{ $('edit-cover-preview').hidden=true;$('edit-cover-placeholder').hidden=false; };
$('edit-cover-file').onchange=()=>{
  const file=$('edit-cover-file').files[0];
  if(coverObjectURL)URL.revokeObjectURL(coverObjectURL);coverObjectURL='';
  $('edit-cover-status').textContent='';
  if(file&&file.size>30*1024*1024){clearCoverFile();$('edit-cover-status').textContent='Scegli una foto fino a 30 MB.';refreshCoverPreview();return;}
  if(file){coverObjectURL=URL.createObjectURL(file);$('edit-cover-code-field').hidden=false;$('edit-cover-code').required=true;$('edit-cover-code').value=$('import-code')?.value||'';}
  else clearCoverFile();
  refreshCoverPreview();
};
$('edit-image').oninput=()=>{clearCoverFile();refreshCoverPreview();};
$('edit-cover-remove').onclick=()=>{clearCoverFile();$('edit-image').value='';refreshCoverPreview();};
$('editor').addEventListener('close',clearCoverFile);
$('editor').addEventListener('cancel',e=>{if(coverUploading)e.preventDefault();});

function openEditor(r=null,onImportEdit=null){
  importEditorCallback=onImportEdit;
  editingId=r?.id||null;$('recipe-form').reset();$('editor-title').textContent=onImportEdit?'Verifica ricetta importata':r?'Modifica ricetta':'Nuova ricetta';$('form-error').textContent='';
  const values={title:r?.title||'',description:r?.description||'',diet:r?.diet||'Vegana',difficulty:r?.difficulty||'Facile',servings:r?.servings??2,'servings-max':r?.servingsMax??'','serving-label':r?.servingLabel??'',prep:r?.prep??20,cook:r?.cook??0,'cook-max':r?.cookMax??'',rest:r?.rest??0,'rest-max':r?.restMax??'',image:r?.image||'',steps:r?.steps.join('\n')||'',ahead:r?.ahead||'',tips:r?.tips.join('\n')||''};Object.entries(values).forEach(([key,value])=>$('edit-'+key).value=value);
  checkboxes($('edit-category'),CATEGORIES,r?tools.categories(r):['Primo']);
  $('edit-gluten-free').checked=r?.glutenFree===true;$('ingredient-editor').replaceChildren();(r?.ingredients||[{}]).forEach(i=>addIngredient(i));clearCoverFile();$('edit-cover-upload').hidden=!r||!!onImportEdit;$('edit-cover-first').hidden=!!r&&!onImportEdit;refreshCoverPreview();$('editor').showModal();$('edit-title').focus();
}
const lineList=id=>$(id).value.split('\n').map(s=>s.trim()).filter(Boolean);
$('recipe-form').onsubmit=async e=>{
  e.preventDefault();if(coverUploading)return;const old=recipes().find(r=>r.id===editingId);
  const ingredients=[...$('ingredient-editor').children].map(row=>{const [amount,max,unit,name]=row.querySelectorAll('input');return {amount:amount.value===''?null:Number(amount.value),...(max.value===''?{}:{amountMax:Number(max.value)}),unit:unit.value.trim(),name:name.value.trim()};});
  const get=key=>$('edit-'+key).value.trim();
  const categories=choices('edit-category');if(!categories.length){$('form-error').textContent='Seleziona almeno una tipologia di piatto.';return;}
  const primary=categories.includes(old?.category)?old.category:categories[0];
  const r={id:old?.id||('ricetta-'+(crypto.randomUUID?.()||Date.now().toString(36))),title:get('title'),description:get('description'),category:primary,categories:[primary,...categories.filter(c=>c!==primary)],diet:get('diet'),glutenFree:$('edit-gluten-free').checked,difficulty:get('difficulty'),servings:Number(get('servings')),...(get('servings-max')?{servingsMax:Number(get('servings-max'))}:{}),...(get('serving-label')?{servingLabel:get('serving-label')}:{}),prep:Number(get('prep')),cook:Number(get('cook')),...(get('cook-max')?{cookMax:Number(get('cook-max'))}:{}),rest:Number(get('rest')),...(get('rest-max')?{restMax:Number(get('rest-max'))}:{}),image:get('image'),ingredients,steps:lineList('edit-steps'),ahead:get('ahead'),tips:lineList('edit-tips'),createdAt:old?.createdAt||new Date().toISOString()};
  const file=$('edit-cover-file').files[0];
  if(!isRecipe(r)|| (!file&&r.image&&!imageSource(r))){$('form-error').textContent='Controlla i campi obbligatori, i valori minimi e massimi (il massimo non può essere inferiore al minimo), e l’eventuale URL della foto (HTTPS).';return;}
  if(file){
    if(!old||importEditorCallback){$('form-error').textContent='Salva prima la ricetta e riaprila per caricare la foto.';return;}
    if(!navigator.onLine){$('form-error').textContent='Serve una connessione per caricare la foto. La ricetta non è stata modificata.';return;}
    const form=$('recipe-form'),submit=form.querySelector('button[type="submit"]');coverUploading=true;form.inert=true;submit.textContent='Caricamento foto…';$('edit-cover-status').textContent='Caricamento immagine in corso…';$('form-error').textContent='';
    try{
      r.image=await window.Activity.uploadCover(old.id,file,$('edit-cover-code').value);
      if(!imageSource(r))throw Error('Il server non ha restituito un’immagine valida.');
    }catch(err){
      $('form-error').textContent=err.message||'Caricamento non riuscito. Riprova.';$('edit-cover-status').textContent='Foto non salvata.';return;
    }finally{coverUploading=false;form.inert=false;submit.textContent='Salva ricetta';}
    if(!recipes().some(x=>x.id===old.id)){$('form-error').textContent='La ricetta è stata eliminata da un altro dispositivo.';return;}
  }
  if(importEditorCallback){const done=importEditorCallback;importEditorCallback=null;done(r);$('editor').close();return;}
  state.overrides=[...state.overrides.filter(x=>x.id!==r.id),r];state.removed=state.removed.filter(id=>id!==r.id);if(old&&JSON.stringify([old.ingredients,old.steps])!==JSON.stringify([r.ingredients,r.steps]))delete state.checks[r.id];const ok=save();$('editor').close();selectedId=null;location.hash='ricetta/'+r.id;openRoute();if(ok)toast('Ricetta salvata. Sincronizzazione in corso se online.');
};
$('close-editor').onclick=$('cancel-editor').onclick=()=>$('editor').close();$('add-ingredient').onclick=()=>{clearGlutenFree();addIngredient();};['edit-steps','edit-tips','edit-ahead'].forEach(id=>$(id).oninput=clearGlutenFree);$('new-recipe').onclick=()=>openEditor();$('nav-all').onclick=()=>catalog(false);$('nav-favorites').onclick=()=>catalog(true);$('reset-filters').onclick=resetFilters;$('empty-reset').onclick=()=>catalog(false);
$('tried-all').onclick=()=>{triedTab='all';renderCatalog();};$('tried-liked').onclick=()=>{triedTab='liked';renderCatalog();};
[...Object.keys(FILTERS),'sort','tried-filter'].forEach(id=>$(id).onchange=renderCatalog);document.addEventListener('click',e=>{document.querySelectorAll('.multi-filter[open]').forEach(el=>{if(!el.contains(e.target))el.open=false;});});document.querySelectorAll('.multi-filter').forEach(el=>el.addEventListener('toggle',()=>{if(el.open)document.querySelectorAll('.multi-filter[open]').forEach(other=>{if(other!==el)other.open=false;});}));$('search').oninput=renderCatalog;document.addEventListener('click',e=>{const fav=e.target.closest('[data-favorite]');if(fav)toggleFavorite(fav.dataset.favorite);});window.addEventListener('hashchange',openRoute);
$('export-data').onclick=()=>{
  const data={version:1,catalogMigration:CATALOG_MIGRATION,recipes:recipes(),favorites:state.favorites,activity:window.Activity?.backup()||[],pantry:window.Pantry?.items()||[],menus:state.menus,shopping:state.shopping,exportedAt:new Date().toISOString()};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='ricettario-boccia.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Backup esportato.');
};
$('import-data').onclick=()=>$('import-file').click();
$('import-file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{if(file.size>5*1024*1024)throw Error();const parsed=JSON.parse(await file.text());if(parsed.version!==1||!Array.isArray(parsed.recipes)||!parsed.recipes.every(isRecipe)||new Set(parsed.recipes.map(r=>r.id)).size!==parsed.recipes.length)throw Error();if(!confirm('Importare '+parsed.recipes.length+' ricette? Le ricette con lo stesso ID verranno aggiornate.'))return;const incoming=new Map(migrateCatalogRecipes(parsed.recipes,parsed.catalogMigration).map(r=>[r.id,{...r,categories:r.categories||[r.category]}]));state.overrides=[...state.overrides.filter(r=>!incoming.has(r.id)),...incoming.values()];state.removed=state.removed.filter(id=>!incoming.has(id));for(const id of incoming.keys())delete state.checks[id];if(Array.isArray(parsed.favorites))state.favorites=[...new Set([...state.favorites,...parsed.favorites.filter(id=>typeof id==='string')])];if(Array.isArray(parsed.menus)){const incomingMenus=tools.cleanMenus(parsed.menus);state.menus=[...state.menus.filter(m=>!incomingMenus.some(x=>x.id===m.id)),...incomingMenus];}if(parsed.shopping&&confirm('Sostituire anche la lista della spesa con quella del backup?'))state.shopping=tools.cleanShopping(parsed.shopping);const ok=save();catalog(false);if(ok)toast('Backup importato.');}catch{toast('File non valido. Seleziona un backup JSON del ricettario.');}finally{e.target.value='';}
};
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('install').hidden=false;});$('install').onclick=async()=>{if(!installPrompt)return;await installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$('install').hidden=true;};window.addEventListener('appinstalled',()=>{$('install').hidden=true;installPrompt=null;toast('Ricettario installato.');});
let serviceWorkerRegistration=null;
$('refresh-app').onclick=async()=>{
  $('refresh-app').disabled=true;
  try { if(serviceWorkerRegistration)await serviceWorkerRegistration.update(); } catch {}
  // A unique navigation URL also bypasses cached HTML in a browser without a controller.
  const next=new URL(location.href);next.searchParams.set('refresh',Date.now().toString());
  location.replace(next.href);
};
if('serviceWorker' in navigator&&location.protocol!=='file:'){
  let hadController=Boolean(navigator.serviceWorker.controller),reloading=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    const wasControlled=hadController;hadController=Boolean(navigator.serviceWorker.controller);
    if(wasControlled&&!reloading){
      if(!selectedId&&!$('editor').open&&!$('recipe-importer').open&&!$('extras-dialog').open&&!$('photo-dialog').open&&$('workspace').hidden&&$('cooking').hidden){reloading=true;location.reload();}
      else toast('Aggiornamento disponibile: torna alle ricette e premi Aggiorna.');
    }
  });
  const checkUpdate=()=>serviceWorkerRegistration?.update().catch(()=>{});
  window.addEventListener('load',async()=>{
    try{serviceWorkerRegistration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});}catch{}
  });
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkUpdate();});
}

if(!persistent)toast('Memoria locale non disponibile. Esporta le ricette per conservarle.');

