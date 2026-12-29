/* Recipe import: local, deterministic parsing and normalization. No persistence or network. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.RecipeImportCore=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const categories=['Antipasto','Primo','Secondo','Contorno','Piatto unico','Dessert','Colazione','Snack','Bevanda','Preparazione di base','Altro'];
const diets=['Vegana','Vegetariana','Onnivora','Altro'];
const difficulties=['Facile','Media','Difficile'];
const fold=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const line=s=>String(s??'').replace(/\s+/g,' ').trim();
const titleKey=s=>fold(s);
const ingredientHead=/^(?:ingredienti|ingredients)(?:\b|\s|:)/i;
const stepHead=/^(?:procedimento|preparazione|istruzioni|metodo|instructions|directions|method)(?:\s*[:.]?\s*)$/i;
const notesHead=/^(?:consigli|note|conservazione|tips|notes)(?:\s*[:.]?\s*)$/i;
const metadata=/^(?:(?:tempo|durata|porzioni|dosi|difficolt[aà]|cottura|riposo|preparazione)\s*[:\-]|(?:per\s+)?\d+\s*(?:persone|porzioni|servings|minuti|min|ore|h)\b)/i;
const fractions={'½':'1/2','¼':'1/4','¾':'3/4','⅓':'1/3','⅔':'2/3','⅛':'1/8'};
const unitPattern='(?:chilogramm[oi]|gramm[oi]|millilitr[oi]|litr[oi]|litro|litr[oi]|kg|gr|mg|ml|cl|dl|oz|lb|g|l|cups?|tbsp|tsp|cucchiai[oa]?|cucchiain[oi]|bicchier[ei]|tazz[ae]|spicchi[oa]?|pizzic[oh]i?|fette|fetta|ramett[oi]|bustin[ae]|pugn[oi]|mazz[oi]|pezzi|pezzo)';
function number(s){if(s==null||s==='')return null;const t=String(s).replace(',', '.').trim();const m=t.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);const n=m?Number(m[1]||0)+Number(m[2])/Number(m[3]):Number(t);return Number.isFinite(n)&&n>=0?n:null;}
function ingredient(s){
 if(s&&typeof s==='object'&&!Array.isArray(s)){
  const name=line(s.name).slice(0,500);if(!name)return null;const amount=number(s.amount),max=number(s.amountMax);return {name,unit:line(s.unit).slice(0,50),amount,...(amount!==null&&max!==null&&max>amount?{amountMax:max}:{})};
 }
 let t=line(s).replace(/^[-•*▪–]\s*/, '').replace(/(\d)([½¼¾⅓⅔⅛])/g,'$1 $2').replace(/[½¼¾⅓⅔⅛]/g,c=>fractions[c]);if(!t)return null;
 const num='(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:[.,]\\d+)?)';
 const front=new RegExp('^('+num+')(?:\\s*[-–—]\\s*('+num+'))?\\s*(.+)$','i');
 const tail=new RegExp('^(.+?)\\s+('+num+')(?:\\s*[-–—]\\s*('+num+'))?\\s*('+unitPattern+')?$','i');
 let m=t.match(front), amount,max,unit,name;
 if(m){amount=number(m[1]);max=number(m[2]);const remaining=m[3].trim();const u=remaining.match(new RegExp('^('+unitPattern+')(?=\\s|$)\\s*','i'));unit=u?u[1]:'';name=(u?remaining.slice(u[0].length).replace(/^(?:di|of)\s+|^d['’]/i,''):remaining).trim();if(!name){name=t;amount=null;max=null;unit='';}}else if((m=t.match(tail))){name=m[1];amount=number(m[2]);max=number(m[3]);unit=m[4]||'';}
 else {name=t.replace(/\s+q\.?\s*b\.?$/i,'').replace(/^q\.?\s*b\.?\s*(?:di\s+)?/i,'');amount=null;max=null;unit=/\bq\.?\s*b\.?\s*$/i.test(t)?'q.b.':'';}
 return {name:line(name).slice(0,500)||t.slice(0,500),amount,unit,...(amount!==null&&max!==null&&max>amount?{amountMax:max}:{})};
}
function integer(v,max,min=0){if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isInteger(n)&&n>=min&&n<=max?n:null;}
function isoMinutes(v){if(typeof v==='number')return integer(v,9999);const match=String(v??'').match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);return match?integer(Number(match[1]||0)*1440+Number(match[2]||0)*60+Number(match[3]||0)+Math.ceil(Number(match[4]||0)/60),9999):null;}
function safeUrl(s){try{const u=new URL(String(s));return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}}
// Exact host matches; never treat lookalike domains as social platforms.
function socialLink(value){
 const safe=safeUrl(value);if(!safe)return null;
 const u=new URL(safe);if(u.port)return null;const host=u.hostname.toLowerCase(),path=u.pathname;
 if(['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(host)){
  const id=host==='youtu.be'?path.split('/')[1]:path==='/watch'?u.searchParams.get('v'):path.match(/^\/(?:shorts|embed|live)\/([\w-]+)\/?$/)?.[1];
  return {platform:'YouTube',url:/^[\w-]{11}$/.test(id||'')?'https://www.youtube.com/watch?v='+id:'',video:true};
 }
 if(['instagram.com','www.instagram.com','m.instagram.com'].includes(host)){
  const m=path.match(/^\/(reel|reels|p|tv)\/([\w-]+)\/?$/i);
  const share=path.match(/^\/share\/(?:reel\/|p\/)?[\w-]{1,128}\/?$/);
  return {platform:'Instagram',url:m?'https://www.instagram.com/'+(m[1]==='reels'?'reel':m[1])+'/'+m[2]+'/':share?'https://www.instagram.com'+path.replace(/\/$/,'')+'/':'',video:true};
 }
 if(['tiktok.com','www.tiktok.com','m.tiktok.com','vm.tiktok.com','vt.tiktok.com'].includes(host)){
  const full=path.match(/^\/@[\w.-]+\/video\/\d+\/?$/),short=/^\/[\w-]+\/?$/.test(path)&&['vm.tiktok.com','vt.tiktok.com'].includes(host),t=/^\/t\/[\w-]+\/?$/.test(path);
  return {platform:'TikTok',url:full?'https://www.tiktok.com'+path:short||t?'https://'+host+path:'',video:true};
 }
 return null;
}
function sharedInput(search){
 const p=new URLSearchParams(search),title=(p.get('share_title')||'').slice(0,200),text=(p.get('share_text')||'').slice(0,120000),url=(p.get('share_url')||'').slice(0,2048);
 if(!title&&!text&&!url)return null;
 const embedded=text.match(/https:\/\/[^\s<>"']+/i)?.[0]?.replace(/[),.;!]+$/,'')||'';
 const link=safeUrl(url)||safeUrl(embedded);
 const body=text.replace(embedded,'').trim();return {url:link,text:[(!link||body)?title:'',body].filter(Boolean).join('\n').trim().slice(0,120000)};
}
function parseYield(s){const m=String(s??'').match(/(?:^|\b)(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?(?:\s*([\p{L}]+))?/u);return m?{servings:integer(m[1],100,1),servingsMax:integer(m[2],100,1),servingLabel:m[3]||''}:{};}
function normalize(raw,source=''){
 if(!raw||typeof raw!=='object')return null;
 const title=line(raw.title??raw.name).slice(0,120),ingredients=(Array.isArray(raw.ingredients)?raw.ingredients:[]).slice(0,200).map(ingredient).filter(Boolean);
 const steps=(Array.isArray(raw.steps)?raw.steps:[]).map(line).filter(Boolean).slice(0,100).map(s=>s.slice(0,5000));
 if(!title||(!ingredients.length&&!steps.length))return null;
 const cats=[...new Set((Array.isArray(raw.categories)?raw.categories:[raw.category]).filter(c=>categories.includes(c)))];
 const warnings=[];const servings=integer(raw.servings,100,1),prep=integer(raw.prep,9999),cook=integer(raw.cook,9999),rest=integer(raw.rest,9999);
 if(servings===null)warnings.push('Porzioni non rilevate: verifica il valore proposto (2).');
 if(prep===null||cook===null||rest===null)warnings.push('Tempi mancanti: i campi non rilevati sono a 0 min.');
 if(!cats.length)warnings.push('Tipologia da verificare.');
 if(!diets.includes(raw.diet))warnings.push('Alimentazione da verificare.');
 if(!difficulties.includes(raw.difficulty))warnings.push('Difficoltà non rilevata: verifica il valore proposto.');
 if(!ingredients.length||!steps.length)warnings.push('Ricetta incompleta: aggiungi ingredienti e procedimento.');
 if(/\bpinol[io]\b|\bpine nuts?\b/i.test([title,...ingredients.map(i=>i.name),...steps].join(' ')))warnings.push('Attenzione: contiene o menziona pinoli!');
 const tips=(Array.isArray(raw.tips)?raw.tips:[]).map(line).filter(Boolean).slice(0,30);if(source&&!tips.includes('Fonte: '+source))tips.push('Fonte: '+source);
 const category=cats[0]||'Altro';
 const recipe={title,description:line(raw.description).slice(0,400),category,categories:cats.length?cats:[category],diet:diets.includes(raw.diet)?raw.diet:'Altro',glutenFree:false,difficulty:difficulties.includes(raw.difficulty)?raw.difficulty:'Media',servings:servings??2,prep:prep??0,cook:cook??0,rest:rest??0,image:safeUrl(raw.image),ingredients,steps,ahead:line(raw.ahead),tips};
 const sm=integer(raw.servingsMax,100,1),cm=integer(raw.cookMax,9999),rm=integer(raw.restMax,9999);
 if(sm>recipe.servings)recipe.servingsMax=sm;if(cm>recipe.cook)recipe.cookMax=cm;if(rm>recipe.rest)recipe.restMax=rm;if(raw.servingLabel)recipe.servingLabel=line(raw.servingLabel).slice(0,30);
 return {recipe,warnings};
}
function parseText(text,source=''){
 const lines=String(text??'').replace(/\r/g,'').replace(/\u00a0/g,' ').split('\n').map(s=>s.trim());
 const heads=[];lines.forEach((s,i)=>{if(ingredientHead.test(s))heads.push(i);});
 const titleAt=heads.map((h,n)=>{const start=n?heads[n-1]+1:0;for(let i=h-1;i>=start;i--){const s=lines[i];if(s&&!metadata.test(s)&&!stepHead.test(s)&&!notesHead.test(s)&&!/^[-•*\d]|^pagina\s+\d+$/i.test(s))return i;}return -1;});
 return heads.map((h,n)=>{
  const end=n+1<heads.length?(titleAt[n+1]>h?titleAt[n+1]:heads[n+1]):lines.length;
  const title=(titleAt[n]>=0?lines[titleAt[n]]:'Ricetta '+(n+1)).replace(/^(?:ricetta\s*[:.-]|#+)\s*/i,'');const pre=lines.slice(Math.max(0,titleAt[n]),h+1).join(' ');
  const y=parseYield(pre.match(/(?:per|porzioni\s*:|dosi\s*:|servings\s*:|ingredienti per)\s*\d+(?:\s*[-–]\s*\d+)?\s*(?:persone|porzioni|servings)?/i)?.[0]);
  const time=(label)=>{const m=pre.match(new RegExp(label+'\\s*[:=]?\\s*(\\d+)\\s*(ore|h|minuti|min)?','i'));return m?Number(m[1])*(m[2]&&/^(ore|h)$/i.test(m[2])?60:1):null;};
  const ingredients=[],steps=[],tips=[];let section='ingredients';
  const body=lines.slice(h+1,end);const inline=lines[h].match(/^ingredient[is]\s*:\s*(.+)$/i);if(inline)body.unshift(inline[1]);
  for(const s of body){if(!s||/^pagina\s*\d+$/i.test(s))continue;if(stepHead.test(s)){section='steps';continue;}if(notesHead.test(s)){section='tips';continue;}
   if(section==='ingredients'&&/^(?:passaggio\s+)?\d+[.)]\s+\D/i.test(s))section='steps';
   if(section==='ingredients')ingredients.push(s);else if(section==='steps'){const m=s.match(/^(?:passaggio\s+)?\d+[.)]\s*(.*)/i);if(m||!steps.length)steps.push(m?m[1]:s);else if(/^[•*-]\s/.test(s))steps.push(s.replace(/^[•*-]\s*/,''));else steps[steps.length-1]+=' '+s;}else tips.push(s);
  }
  return normalize({title,ingredients,steps,tips,...y,prep:time('preparazione'),cook:time('cottura'),rest:time('riposo')},source);
 }).filter(Boolean);
}
function jsonLdRecipes(value,source=''){
 const nodes=[];function visit(v,depth=0){if(depth>14||!v||typeof v!=='object')return;if(Array.isArray(v)){v.forEach(x=>visit(x,depth+1));return;}if([v['@type']].flat().some(t=>String(t).split('/').pop()==='Recipe'))nodes.push(v);for(const k of ['@graph','mainEntity','itemListElement','item','mainEntityOfPage'])visit(v[k],depth+1);}visit(value);
 const out=[];for(const x of nodes){let steps=[];function walk(s){if(Array.isArray(s)){s.forEach(walk);return;}if(typeof s==='string'){steps.push(line(s));return;}if(s?.itemListElement)walk(s.itemListElement);else if(s?.text)steps.push(line(s.text));}walk(x.recipeInstructions);
 const im=[x.image].flat().filter(Boolean)[0];const image=typeof im==='string'?im:im?.url||im?.contentUrl;
 const cats=(Array.isArray(x.recipeCategory)?x.recipeCategory:[x.recipeCategory]).map(c=>{const f=fold(c);return categories.find(k=>fold(k)===f)||({appetizer:'Antipasto',starter:'Antipasto',dessert:'Dessert',breakfast:'Colazione',snack:'Snack',side:'Contorno','side dish':'Contorno'})[f];}).filter(Boolean);
 const d=[x.suitableForDiet].flat().map(String).join(' ');const diet=/VeganDiet/i.test(d)?'Vegana':/VegetarianDiet/i.test(d)?'Vegetariana':undefined;
 const result=normalize({title:x.name,description:x.description,ingredients:x.recipeIngredient,steps,...parseYield([x.recipeYield].flat()[0]),prep:isoMinutes(x.prepTime),cook:isoMinutes(x.cookTime),rest:null,image,categories:cats,diet},source);if(result)out.push(result);}
 return out;
}
return {parseText,ingredient,normalize,jsonLdRecipes,titleKey,safeUrl,socialLink,sharedInput,categories,diets,difficulties};
});
