(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.RecipeIntelligence=api;})(typeof window==='object'?window:globalThis,function(){
'use strict';
const blank=()=>({tried:false,boccia:false,letizia:false,cooks:0,photos:[],alternatives:[]});
const ingredientKey=name=>String(name||'').normalize('NFC').toLocaleLowerCase('it-IT').replace(/\s+/g,' ').trim().slice(0,500);
function activity(events,legacy=[]){
 const map=new Map(legacy.map(id=>[id,{...blank(),tried:true}])),seen=new Set();
 for(const e of events){if(!e||!e.recipe_id||!e.event_id||seen.has(e.event_id))continue;seen.add(e.event_id);
 const s=map.get(e.recipe_id)||blank();map.set(e.recipe_id,s);
 if(e.kind==='tried'){s.tried=e.value===true;if(!s.tried){s.boccia=false;s.letizia=false;}}
 if(e.kind==='boccia'||e.kind==='letizia'){s[e.kind]=e.value===true;if(e.value)s.tried=true;}
 if(e.kind==='cook'){s.tried=true;s.cooks++;}
 if(e.kind==='photo_add'&&e.photo_id&&!s.photos.some(p=>p.id===e.photo_id))s.photos.push({id:e.photo_id,caption:e.caption||''});
 if(e.kind==='photo_remove')s.photos=s.photos.filter(p=>p.id!==e.photo_id);
 if(e.kind==='alternative_set'&&e.alternative_id&&e.ingredient_key&&typeof e.alternative_name==='string'&&e.alternative_name.trim()){
  const entry={id:e.alternative_id,key:e.ingredient_key,name:e.alternative_name,quantity:e.alternative_quantity||'',note:e.alternative_note||''};
  const existing=s.alternatives.findIndex(a=>a.id===entry.id&&a.key===entry.key);
  if(existing<0)s.alternatives.push(entry);else s.alternatives[existing]=entry;
 }
 if(e.kind==='alternative_remove')s.alternatives=s.alternatives.filter(a=>a.id!==e.alternative_id||a.key!==e.ingredient_key);
 }return map;
}
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const aliases=[['patata','patate'],['zucchina','zucchine'],['fungo','funghi'],['cipolla','cipolle'],['pomodoro','pomodori'],['carota','carote'],['cece','ceci','cecio'],['lenticchia','lenticchie'],['noce','noci'],['nocciola','nocciole'],['melanzana','melanzane'],['porro','porri'],['limone','limoni'],['olive','oliva'],['olio evo','olio extravergine di oliva','olio extravergine d oliva'],['aglio','spicchio d aglio'],['panna vegana','panna vegetale'],['spinacio','spinaci'],['fagiolo','fagioli'],['peperone','peperoni'],['pera','pere'],['zucca','zucche'],['mandorla','mandorle'],['pistacchio','pistacchi'],['anacardio','anacardi']];
function canonical(s){let n=normalize(s);for(const group of aliases){for(const x of group.slice(1).sort((a,b)=>b.length-a.length))n=n.replace(new RegExp('(^| )'+x+'(?= |$)','g'),'$1'+group[0]);}return n;}
const optional=s=>/facoltativ|opzional|a piacere/.test(normalize(s));
const staple=s=>/^(sale|pepe(?: nero)?|acqua|olio evo|olio extravergine(?: di oliva)?|olio di oliva)(?: |$)/.test(canonical(s))&&!/aromatizz|sesamo|cocco/.test(canonical(s));
const cleanIngredient=s=>canonical(s).replace(/\b(?:facoltativo|facoltativa|facoltativi|facoltative|q b|tritato|tritata|tritati|tritate|fresco|fresca|freschi|fresche|tostato|tostate|tostati|denocciolato|denocciolate|medio|medi|grande|grandi|piccolo|piccola|piccole|piccoli)\b/g,' ').replace(/\s+/g,' ').trim();
function matches(ingredient,available){
 const n=cleanIngredient(ingredient);
 return available.some(a=>{const x=cleanIngredient(a);if(!x)return false;if(n===x)return true;
 // Named products such as chickpea flour are not the same as chickpeas.
 if(/^(farina|crema|burro|latte|panna|salsa|olio|amido|bevanda|lievito|pangrattato)\b/.test(n)&&!n.startsWith(x+' '))return false;
 if(/\b(secchi|secche|sott olio|concentrato|sur gelati|in scatola)\b/.test(n)&&!n.startsWith(x+' '))return false;
 if(x==='pomodoro'&&/\b(?:secchi|secche)\b/.test(n))return false;
 if(x==='patata'&&/\bdolci?\b/.test(n))return false;
 // A walnut is not nutmeg or coconut, despite the shared word in Italian.
 if(x==='noce'&&/^noce (?:moscat[ae]|di cocco|del brasile|pecan)\b/.test(n))return false;
 return n.startsWith(x+' ')||n.endsWith(' '+x)&&/^(spicchio|foglia|mazzetto|rametto|scorza|succo)\b/.test(n);
 });
}
// Explicit ingredient search is independent of the pantry coverage calculation:
 // optional ingredients and basics still count when the user requests them.
function ingredientMatches(ingredient,requested){
 if(matches(ingredient,[requested]))return true;
 // Some recipes store several ingredients in one row (e.g. "sale, pepe e rosmarino").
 // Split only that row, not arbitrary title or procedure text. Ingredient forms
 // remain distinct: chickpea flour is not chickpeas, dried tomatoes are not fresh.
 const parts=String(ingredient||'').replace(/\([^)]*\)/g,'').split(/[,;]|\s+(?:e|o|oppure)\s+/i);
 return parts.length>1&&parts.some(part=>matches(part,[requested]));
}
// Exclusions are broader than desired-ingredient searches: a derivative (e.g. flour
// made from chickpeas) can contain an ingredient even if it is not the same food.
function excludedIngredientMatches(ingredient,requested){
 if(ingredientMatches(ingredient,requested))return true;
 const n=canonical(ingredient),x=canonical(requested);
 if(!x)return false;
 if(x==='noce'&&/\bnoce (?:moscat[ae]|di cocco|del brasile|pecan)\b/.test(n))return false;
 return (' '+n+' ').includes(' '+x+' ');
}
function coverage(r,available,basics=true){const required=(r.ingredients||[]).filter(i=>!optional(i.name)&&!(basics&&staple(i.name)));const have=required.filter(i=>matches(i.name,available)),missing=required.filter(i=>!matches(i.name,available));return {have,missing,required:required.length,ratio:required.length?have.length/required.length:1};}
const categories=r=>Array.isArray(r.categories)&&r.categories.length?r.categories:[r.category];
const time=r=>(+r.prep||0)+(+(r.cookMax??r.cook)||0)+(+(r.restMax??r.rest)||0);
function suggest(recipes,filters={}){
 const a=(filters.available||[]).filter(s=>typeof s==='string'&&normalize(s));
 const ingredientMatch=filters.ingredientMatch||(filters.matchOnly?'any':'none');
 return recipes.filter(r=>(!filters.time||time(r)<=filters.time)&&(!filters.difficulty||r.difficulty===filters.difficulty)&&(!filters.category||categories(r).includes(filters.category))&&(!filters.diet||r.diet===filters.diet)&&(!filters.glutenFree||r.glutenFree===true)&&(filters.status!=='untried'||!filters.getActivity?.(r.id).tried)&&(filters.status!=='tried'||filters.getActivity?.(r.id).tried))
 .filter(r=>!(filters.excluded||[]).some(requested=>(r.ingredients||[]).some(i=>excludedIngredientMatches(i.name,requested))))
 .map(r=>({r,...coverage(r,a,filters.basics!==false),matchedIngredients:a.filter(requested=>(r.ingredients||[]).some(i=>ingredientMatches(i.name,requested)))}))
 .filter(x=>ingredientMatch==='all'?x.matchedIngredients.length===a.length:ingredientMatch==='any'?x.matchedIngredients.length>0:true)
 .sort((a,b)=>a.missing.length===0&&b.missing.length!==0?-1:b.missing.length===0&&a.missing.length!==0?1:b.ratio-a.ratio||a.missing.length-b.missing.length||time(a.r)-time(b.r)||a.r.title.localeCompare(b.r.title,'it'));
}
const presets=[
 {id:'maiale',name:'Mangio come un maiale 🐷',description:'Antipasto, primo, secondo, contorno e dolce.',courses:[['Antipasto'],['Primo'],['Secondo'],['Contorno'],['Dessert']]},
 {id:'zero',name:'Non ho un cazzo di fame',description:'Una cosina sola, facile e leggera come idea di menu.',courses:[['Snack','Antipasto','Contorno']],max:25,difficulty:'Facile'},
 {id:'rimorchio',name:'Stasera faccio colpo ❤️',description:'Tre portate per una cena speciale.',courses:[['Antipasto'],['Primo','Secondo'],['Dessert']]},
 {id:'sbatti',name:'Ho fame ma zero sbatti',description:'Un piatto unico o un primo veloce.',courses:[['Piatto unico','Primo','Secondo']],max:30,difficulty:'Facile'},
 {id:'fighetti',name:'Facciamo i fighetti',description:'Tre portate da presentare con stile.',courses:[['Antipasto'],['Secondo','Primo'],['Dessert']]},
 {id:'divano',name:'Divano, film e porcherie',description:'Snack, un piatto sfizioso e un dolce.',courses:[['Snack'],['Piatto unico','Antipasto'],['Dessert']]}
];
function menu(recipes,preset,filters={},random=Math.random){
 const eligible=suggest(recipes,{...filters,time:Math.min(filters.time||Infinity,preset.max||Infinity),difficulty:preset.difficulty||filters.difficulty}).map(x=>x.r);
 const slots=preset.courses.map(c=>eligible.filter(r=>categories(r).some(x=>c.includes(x))).map(r=>({r,k:random()})).sort((a,b)=>a.k-b.k).map(x=>x.r));
 // Maximum distinct-course assignment: try the most constrained slots first.
 const order=slots.map((_,i)=>i).sort((a,b)=>slots[a].length-slots[b].length),assigned=new Map(),byId=new Map();
 function place(i,seen){for(const r of slots[i]){if(seen.has(r.id))continue;seen.add(r.id);const other=byId.get(r.id);if(other===undefined||place(other,seen)){assigned.set(i,r);byId.set(r.id,i);return true;}}return false;}
 for(const i of order)place(i,new Set());
 return {items:preset.courses.map((c,i)=>({course:c.join(' / '),recipe:assigned.get(i)||null})),missing:preset.courses.length-assigned.size};
}
const substitutions=[
 [/panna vegetale|panna da cucina/,'Crema di anacardi non zuccherata','Stesso volume; frulla con poca acqua.'],
 [/philadelphia vegetale|formaggio spalmabile vegetale/,'Tofu vellutato + succo di limone','Stesso peso, frullato; regola sale e consistenza.'],
 [/latte vegetale|bevanda vegetale|latte di soia/,'Bevanda di avena o mandorla non zuccherata','Stesso volume. Per il senza glutine usa avena certificata.'],
 [/pangrattato|panko/,'Pangrattato senza glutine o corn flakes non zuccherati sbriciolati','Stessa quantità indicativa; controlla la doratura.'],
 [/farina di ceci/,'Farina di lenticchie','Stesso peso indicativo; regola l’acqua: la consistenza può variare.'],
 [/salsa di soia/,'Tamari','Stesso volume; verifica sale e dicitura senza glutine.'],
 [/sciroppo d agave|sciroppo d acero/,'Sciroppo d’acero o agave','Stessa quantità; usa quello che non è già previsto.'],
 [/nocciola|nocciole/,'Mandorle tostate','Stesso peso, se la funzione è croccantezza; la crema cambia sapore.'],
 [/\bnoce\b|\bnoci\b/,'Mandorle o nocciole tostate','Stesso peso, tritate.'],
 [/\bceci\b/,'Fagioli cannellini cotti','Stesso peso sgocciolato, soprattutto in creme e ripieni.'],
 [/\bfunghi\b|champignon|pleurotus/,'Funghi champignon, pleurotus o misti','Stesso peso; cuoci finché l’acqua evapora.'],
 [/\bcipolla\b|\bcipolle\b/,'Scalogno','Stesso peso circa; sapore leggermente più delicato.'],
 [/\btofu\b/,'Tempeh','Stesso peso per pezzi rosolati; non adatto a tutte le creme.'],
 [/amido di mais|maizena/,'Fecola di patate','Stesso peso indicativo nelle salse; aggiungi a freddo e addensa gradualmente.'],
 [/\bprezzemolo\b/,'Basilico fresco','A piacere, aggiunto alla fine.'],
 [/succo di limone/,'Aceto di mele','Inizia con metà quantità e assaggia.'],
 [/\bpinoli\b/,'Mandorle o noci','Stesso peso; evita i pinoli.'],
 [/\bpistacchi\b/,'Mandorle tostate','Stesso peso, per un risultato dal sapore diverso.'],
 [/\bpatate\b/,'Patate dolci','Stesso peso per contorni o ripieni; tempi e consistenza possono cambiare.']
];
function alternatives(name){const n=normalize(name);const direct=substitutions.filter(([re])=>re.test(n));if(/farina|crema|burro|latte|panna|bevanda|salsa|sciroppo|amido|succo/.test(n))return direct.filter(([re])=>/farina|panna|philadelphia|formaggio|latte|bevanda|salsa|sciroppo|amido|succo/.test(re.source)).slice(0,1).map(([,name,note])=>({name,note}));return direct.slice(0,2).map(([,name,note])=>({name,note}));}
return {blank,activity,ingredientKey,normalize,coverage,suggest,menu,presets,time,categories,alternatives};
});
