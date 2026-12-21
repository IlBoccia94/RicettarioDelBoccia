(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.PantryCore=api;})(typeof window==='object'?window:globalThis,function(){
'use strict';
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const aliases=[['patate','patata'],['funghi','fungo'],['zucchine','zucchina'],['melanzane','melanzana'],['cipolle','cipolla'],['pere','pera'],['pomodori','pomodoro'],['ceci','cece','cecio'],['lenticchie','lenticchia'],['noci','noce'],['nocciole','nocciola'],['carote','carota'],['porri','porro'],['spinaci','spinacio'],['limoni','limone'],['mandorle','mandorla'],['pistacchi','pistacchio'],['anacardi','anacardio'],['olive','oliva'],['olio evo','olio extravergine di oliva','olio extravergine d oliva','olio di oliva'],['panna vegetale','panna vegana']];
function key(value){
 let n=normalize(value);
 for(const [main,...alts] of aliases)for(const alt of alts)n=n.replace(new RegExp('(^| )'+alt+'(?= |$)','g'),'$1'+main);
 // Nutmeg is not a walnut, despite the Italian name.
 n=n.replace(/^noci moscata\b/,'noce moscata');
 return n.slice(0,200);
}
const optional=s=>/\b(?:facoltativ[oaie]|opzional[ei]|a piacere)\b/.test(normalize(s));
const qualifier=/^(?:per\b|piu\b|peso\b|ben\b|non\b|molto\b|circa\b|fredd[oaie]\b|cald[oaie]\b|tiepid[oaie]\b|scolat[oaie]\b|sgocciolat[oaie]\b|a\s+(?:temperatura|fette|cubetti)\b|da\s+(?:servire|decorare)\b)/;
function groups(value){
 const raw=String(value||'').trim();
 if(!raw||/\b(?:facoltativ[ie]|opzionali)\b/.test(normalize(raw)))return [];
 // Protect optional markers in a parenthesis, so a mixed row cannot make all
 // other ingredients optional by accident (e.g. sale e peperoncino facoltativo).
 let s=raw.replace(/\([^)]*\)/g,m=>optional(m)?' facoltativo ':'').replace(/^mix di\s+/i,'');
 const chunks=s.split(/[,;]|\s+e\s+(?!non\b|scolat[oaie]\b|ben\b|pulit[oaie]\b|sgocciolat[oaie]\b|tritat[oaie]\b|verde\s+chiaro\b|pezz[io]\b)/i)
 .map(x=>x.trim()).filter(x=>x&&!qualifier.test(normalize(x)));
 if(!chunks.length)return optional(raw)?[]:[[raw]];
 return chunks.filter(chunk=>!optional(chunk)).map(chunk=>{
  let choices=chunk.split(/\s+(?:o|oppure)\s+/i).map(x=>x.trim()).filter(Boolean);
  if(choices.length>1){
   if(/^farina\b/i.test(choices[0])&&/^di\s+/i.test(choices[1]))choices[1]='farina '+choices[1];
   if(/^funghi\b/i.test(choices[0])&&/^misti$/i.test(choices[1]))choices[1]='funghi misti';
   if(/^sciroppo\b/i.test(choices[0])&&/^acero$/i.test(choices[1]))choices[1]="sciroppo d'acero";
   if(/^zucchero\b/i.test(choices[0])&&/^agave$/i.test(choices[1]))choices[1]="sciroppo d'agave";
  }
  return choices;
 }).filter(a=>a.length);
}
const specCache=new Map();
function spec(value){
 if(specCache.has(value))return specCache.get(value);
 let n=key(String(value||'').replace(/\([^)]*\)/g,''));
 n=n.replace(/^(?:qualche|un pizzico di|una manciata di) /,'')
 .replace(/\b(?:tritat[oaie]|grattugiat[oaie]|fresc[oaie]|tostat[oaie]|sgusciat[oaie]|denocciolat[oaie]|sgocciolat[oaie]|scolat[oaie]|medio|medi|medie|grande|grandi|piccol[oaie]|maturo|soda|inter[oaie]|pulit[oaie]|gia|molto|ben|finemente|macinat[oaie]|essiccat[oaie]|fredd[oaie]|tiepida|cald[oaie]|farinose|sbucciat[oaie]|facoltativ[oaie]|q b)\b/g,' ')
 .replace(/\b(?:per (?:la |il |gli |lo |le )?(?:base|salsa|glassa|panatura|pastella|ripieno|besciamella|crepes|salamoia|impasto|piano|stampini|infarinare|spennellare|decorare|servire|deglassare|friggere)|di cottura(?: della pasta)?|in polvere|in fiocchi|in cimette|a lamelle|in due fette spesse|[0-9]+ pezzi)\b/g,' ')
 .replace(/\s+/g,' ').trim();
 n=n.replace(/^(acqua(?: frizzante)?|sale(?: fino| grosso)?) per .+$/,'$1').replace(/\bcon dicitura senza glutine\b/,'senza glutine');
 if(specCache.size>2048)specCache.clear();specCache.set(value,n);
 return n;
}
const spiceNames=['alloro','basilico','cannella','coriandolo','cumino','curcuma','erba cipollina','noce moscata','origano','paprika','paprika affumicata','pepe','pepe nero','pepe bianco','pepe rosa','peperoncino','prezzemolo','rosmarino','salvia','timo','zafferano','zenzero','maggiorana','aneto','chiodi di garofano','cardamomo','curry','menta','dragoncello','finocchietto','anice','anice stellato','sumac','pimento','ginepro','semi di finocchio','paprika dolce','paprika piccante','peperoncino in fiocchi','garam masala','curry in polvere','ras el hanout','harissa in polvere','spezie','spezie miste','mix di spezie','erbe aromatiche','erbe provenzali','santoreggia','cerfoglio','zaatar','vaniglia','vaniglia in polvere','pepe verde','pepe di sichuan'];
const spices=new Set(spiceNames);
function basic(value){
 const s=spec(value).replace(/ senza glutine$/,'');
 return /^(?:sale(?: fino| grosso)?|acqua(?: frizzante)?|olio(?: evo| di semi| di girasole| di arachidi| di mais)?)$/.test(s)||spices.has(s);
}
function sameFood(required,stored){
 const n=spec(required),a=spec(stored);
 if(!n||!a)return false;if(n===a)return true;
 // Never silently substitute certified products, plant products or distinct processed foods.
 if(n.includes('senza glutine')&&!a.includes('senza glutine'))return false;
 const nc=n.replace(/\b(?:senza glutine)\b/g,'').trim(),ac=a.replace(/\b(?:senza glutine)\b/g,'').trim();
 if(nc===ac)return true;
 if(/^olio(?: |$)/.test(nc)&&nc==='olio')return /^(?:olio|olio evo|olio di semi|olio di girasole|olio di arachidi|olio di mais)$/.test(ac);
 // Only a small set of generic produce names safely cover descriptive variants.
 if(['patate','funghi','ceci','lenticchie','noci','nocciole','carote','porri','zucchine','spinaci','pere','melanzane','avocado','zucca','aglio','limoni'].includes(ac)){
  if(ac==='patate'&&/\bdolci?\b/.test(nc))return false;
  if(ac==='noci'&&/\b(?:moscata|cocco|pecan|brasile)\b/.test(nc))return false;
  return nc===ac||nc.startsWith(ac+' ')&&/^(?:champignon|misti|cotti|cotte|crudi|crude|non salati|non salate|non trattato|scorza)$/.test(nc.slice(ac.length+1));
 }
 // A specific variety also satisfies its generic recipe ingredient.
 if(['funghi','cipolle','pomodori','olive','patate','riso','pere'].includes(nc)&&ac.startsWith(nc+' ')){
  if(/\b(?:secchi|secche|dolci|cocco|concentrato|sott olio)\b/.test(ac))return false;
  return true;
 }
 return false;
}
function dateKey(date=new Date()){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');}
function validDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return false;const d=new Date(s+'T00:00:00Z');return !isNaN(d)&&d.toISOString().slice(0,10)===s;}
function daysUntil(expires,today=dateKey()){return validDate(expires)?Math.round((Date.parse(expires)-Date.parse(today))/86400000):Infinity;}
function eventMap(events){const map=new Map(),seen=new Set();for(const e of events){if(!e?.event_id||seen.has(e.event_id)||!e.item_key)continue;seen.add(e.event_id);if(e.kind==='remove')map.set(e.item_key,null);else if(e.kind==='set'&&e.name)map.set(e.item_key,{key:e.item_key,name:e.name,quantity:e.quantity||'',expires:e.expires||''});}return map;}
function inventory(events){return [...eventMap(events).values()].filter(Boolean).sort((a,b)=>a.name.localeCompare(b.name,'it'));}
function stockCoverage(recipe,items,assumeBasics=true,today=dateKey()){
 const active=items.filter(i=>daysUntil(i.expires,today)>=0),missing=[],used=new Map(),required=[];
 const rows=(recipe.ingredients||[]).map(i=>({name:i.name,choices:groups(i.name),linked:false}));
 // A separately listed alternative can replace its original ingredient, rather
 // than requiring both (e.g. agar agar instead of carrageenan).
 for(const row of rows){
  const target=String(row.name||'').match(/solo in alternativa (?:alla|al|alle|ai|a)\s+([^)]*)/i)?.[1];
  if(!target||row.choices.length!==1)continue;
  const n=normalize(target);const original=rows.find(x=>x!==row&&x.choices.length===1&&x.choices[0].some(c=>normalize(c).startsWith(n+' ')||normalize(c)===n));
  if(original){original.choices[0]=[...original.choices[0],...row.choices[0]];row.linked=true;}
 }
 for(const row of rows.filter(r=>!r.linked)){
  for(const choices of row.choices){
   if(assumeBasics&&choices.some(basic))continue;
   required.push(choices);
   const item=active.filter(i=>choices.some(c=>sameFood(c,i.name))).sort((a,b)=>daysUntil(a.expires,today)-daysUntil(b.expires,today))[0];
   if(item)used.set(item.key||key(item.name),item);else missing.push(choices.join(' oppure '));
  }
 }
 return {ready:(recipe.ingredients||[]).length>0&&missing.length===0,missing,required,used:[...used.values()],expiring:[...used.values()].filter(i=>daysUntil(i.expires,today)<=3),earliest:Math.min(Infinity,...[...used.values()].map(i=>daysUntil(i.expires,today)))};
}
function suggestions(recipes){return [...new Set(recipes.flatMap(r=>(r.ingredients||[]).flatMap(i=>groups(i.name).flat())).map(s=>s.trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'it'));}
return {key,groups,basic,sameFood,dateKey,validDate,daysUntil,eventMap,inventory,stockCoverage,suggestions};
});
