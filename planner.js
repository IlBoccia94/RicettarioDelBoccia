/* Pure helpers for filtering, shopping and cooking. */
(function(root){
  'use strict';
  const categories=r=>Array.isArray(r.categories)&&r.categories.length?r.categories:[r.category];
  const fold=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const total=r=>r.prep+(r.cookMax??r.cook)+(r.restMax??r.rest);
  const timeBucket=n=>n<=30?'30':n<=60?'60':n<=90?'90':n<=120?'120':'over';
  const match=(r,f)=>{
    const diets=f.diet.filter(d=>d!=='Senza glutine');
    return (!f.category.length||categories(r).some(c=>f.category.includes(c)))&&
      (!diets.length||diets.includes(r.diet))&&(!f.diet.includes('Senza glutine')||r.glutenFree===true)&&
      (!f.difficulty.length||f.difficulty.includes(r.difficulty))&&(!f.time.length||f.time.includes(timeBucket(total(r))));
  };
  const idOk=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]+$/.test(id);
  const portionOk=n=>Number.isInteger(n)&&n>=1&&n<=100;
  const entries=x=>Array.isArray(x)?x.filter(e=>e&&idOk(e.recipeId)&&portionOk(e.portions)).map(e=>({recipeId:e.recipeId,portions:e.portions})).filter((e,i,a)=>a.findIndex(v=>v.recipeId===e.recipeId)===i):[];
  const emptyShopping=()=>({entries:[],manual:[],checked:{}});
  function cleanShopping(s){
    if(!s||typeof s!=='object')return emptyShopping();
    return {entries:entries(s.entries),manual:Array.isArray(s.manual)?s.manual.filter(m=>m&&idOk(m.id)&&typeof m.name==='string'&&m.name.trim()&&typeof m.quantity==='string').map(m=>({id:m.id,name:m.name.slice(0,200),quantity:m.quantity.slice(0,100)})).filter((m,i,a)=>a.findIndex(v=>v.id===m.id)===i):[],checked:s.checked&&typeof s.checked==='object'&&!Array.isArray(s.checked)?Object.fromEntries(Object.entries(s.checked).filter(([k,v])=>typeof v==='string')):{}};
  }
  function cleanMenus(menus){
    return Array.isArray(menus)?menus.filter(m=>m&&idOk(m.id)&&typeof m.name==='string'&&m.name.trim()).map(m=>({id:m.id,name:m.name.slice(0,100),serve:/^([01]\d|2[0-3]):[0-5]\d$/.test(m.serve)?m.serve:'',entries:entries(m.entries)})).filter((m,i,a)=>a.findIndex(v=>v.id===m.id)===i):[];
  }
  function upsert(list,recipeId,portions){
    if(!idOk(recipeId)||!portionOk(portions))return list;
    return list.some(e=>e.recipeId===recipeId)?list.map(e=>e.recipeId===recipeId?{recipeId,portions}:e):[...list,{recipeId,portions}];
  }
  const units={'kg':['g',1000],'g':['g',1],'mg':['g',.001],'l':['ml',1000],'litro':['ml',1000],'litri':['ml',1000],'cl':['ml',10],'ml':['ml',1],'cucchiai':['cucchiaio',1],'cucchiaini':['cucchiaino',1],'spicchi':['spicchio',1]};
  const departments=['Ortofrutta','Frigo e surgelati','Dispensa','Olio, spezie e condimenti','Altro'];
  function department(name){
    const n=fold(name);
    if(/(^|\b)(olio|sale|pepe|paprika|rosmarino|timo|salvia|cannella|cumino|curcuma|coriandolo|peperoncino|noce moscata|aceto|salsa di soia|tamari|spezie|senape|origano|lievito alimentare|tahina|scir(o|o)ppo|agave)(\b|$)/.test(n)&&!/pomodori|biscotti|tofu|patate|zucchine|funghi/.test(n))return departments[3];
    if(/ Philadelphia|philadelphia|tofu|seitan|mozzarella|ricotta|stracciatella|feta|panna vegetale|yogurt|burro vegetale|salsiccia vegetale|polpette veggie|pasta sfoglia|pasta fillo|impasto per pizza|latte vegetale|latte di soia|formaggio vegetale|affettato vegetale|gnocchi|surgelat/.test(n))return departments[1];
    if(/secc|sott.olio|farina|pangrattato|panko|riso|pasta|legum|ceci|lenticch|cannellin|noci|nocciole|anacardi|mandorl|pistacchi|biscott|cioccolat|cacao|avena|nocciolata|zucchero|amido|sciroppo|latte di cocco|lievito|pomodor[oi].*(passata|pelat)|passata|tortilla|pane|olive|semi|polenta|cannelloni|paccheri/.test(n))return departments[2];
    if(/patat|zucchin|melanzan|fungh|champignon|pleurotus|cipoll|porr|aglio|avocado|limon|aranci|pera|pere|melograno|spinaci|cavolfior|pomodor|datterin|prezzemol|basilic|carot|sedan|zenzero|lime|fiori di zucca/.test(n))return departments[0];
    return departments[4];
  }
  const fmt=new Intl.NumberFormat('it-IT',{maximumFractionDigits:2});
  const amountText=(a,b,u)=>[a==null?'':fmt.format(a)+(b>a?'–'+fmt.format(b):''),u].filter(Boolean).join(' ');
  function shoppingRows(shopping,recipes){
    const map=new Map(), byId=new Map(recipes.map(r=>[r.id,r]));
    for(const entry of shopping.entries){
      const r=byId.get(entry.recipeId);if(!r)continue;
      for(const i of r.ingredients){
        const name=i.name.trim(),normalized=fold(name).replace(/\s+/g,' '),u=fold(i.unit);
        const [unit,factor]=units[u]||[u,1];
        const qb=i.amount===null, key='ingredient:'+normalized+'|'+(qb?(u==='q.b.'||!u?'qb':unit):unit);
        let row=map.get(key);
        if(!row){row={key,name,unit,min:0,max:0,hasAmount:false,qb:false,sources:new Set(),department:department(name)};map.set(key,row);}
        row.sources.add(r.title);
        if(qb)row.qb=true;else{row.hasAmount=true;row.min+=i.amount*factor*entry.portions/r.servings;row.max+=(i.amountMax??i.amount)*factor*entry.portions/r.servings;}
      }
    }
    const rows=[...map.values()].map(row=>({...row,quantity:row.hasAmount?amountText(row.min,row.max,row.unit)+(row.qb?' + q.b.':''):row.unit&&row.unit!=='q.b.'?row.unit:'q.b.',sources:[...row.sources]}));
    for(const m of shopping.manual)rows.push({key:'manual:'+m.id,name:m.name,quantity:m.quantity,sources:[],department:department(m.name),manualId:m.id});
    return rows.sort((a,b)=>departments.indexOf(a.department)-departments.indexOf(b.department)||a.name.localeCompare(b.name,'it'));
  }
  // Check marks are associated with the actual displayed quantity, not merely a name.
  const signature=row=>JSON.stringify([row.name,row.quantity]);
  const checked=(shopping,row)=>shopping.checked[row.key]===signature(row);
  function stepTimers(step){
    const result=[];
    for(const m of step.matchAll(/\b(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?\s*(minuti|minuto|min\b|ore\b|ora\b|secondi|secondo|sec\b)/gi)){
      const f=/^or/i.test(m[3])?3600:/^s/i.test(m[3])?1:60;
      const seconds=Number(m[2]||m[1])*f;if(seconds>0&&seconds<=86400&&!result.includes(seconds))result.push(seconds);
    }
    return result;
  }
  function stepIngredients(r,step){
    const words=new Set(fold(step).match(/[a-z]{4,}/g)||[]);
    const generic=new Set(['vegetale','vegetali','facoltativo','facoltativa','tritato','tritata','fresco','fresca','senza','intero','intera','tostato','tostate','cucina','affumicata','fondente']);
    return r.ingredients.filter(i=>(fold(i.name).match(/[a-z]{4,}/g)||[]).some(w=>!generic.has(w)&&words.has(w)));
  }
  function timeline(menu,recipes){
    const byId=new Map(recipes.map(r=>[r.id,r]));
    return menu.entries.map(e=>({entry:e,recipe:byId.get(e.recipeId)})).filter(x=>x.recipe).map(x=>{
      const duration=total(x.recipe);let start='';
      if(menu.serve){const [h,m]=menu.serve.split(':').map(Number),raw=h*60+m-duration,day=Math.floor(raw/1440),clock=((raw%1440)+1440)%1440;start=String(Math.floor(clock/60)).padStart(2,'0')+':'+String(clock%60).padStart(2,'0')+(day<0?' ('+(-day===1?'giorno prima':(-day)+' giorni prima')+')':'');}
      return {...x,duration,start};
    }).sort((a,b)=>b.duration-a.duration);
  }
  root.RecipeTools={categories,match,total,timeBucket,portionOk,entries,emptyShopping,cleanShopping,cleanMenus,upsert,shoppingRows,signature,checked,departments,stepTimers,stepIngredients,timeline};
})(typeof window==='undefined'?globalThis:window);
