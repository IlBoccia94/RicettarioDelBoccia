/* Shared-state three-way merge. No DOM, network, or storage dependencies. */
(function(root){
  'use strict';
  function canonical(value){
    if(Array.isArray(value))return value.map(canonical);
    if(value!==null&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
    return value;
  }
  const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
  const order=(a,b)=>a<b?-1:a>b?1:0;
  const unique=a=>[...new Set(a)].sort(order);
  const by=(a,field)=>a.slice().sort((x,y)=>order(x[field],y[field]));
  function snapshot(s){
    const removed=unique(s.removed||[]);
    return canonical({version:1,overrides:by((s.overrides||[]).filter(r=>!removed.includes(r.id)),'id'),removed,
      favorites:unique(s.favorites||[]).filter(id=>!removed.includes(id)),
      menus:by(s.menus||[],'id'),
      shopping:{entries:by(s.shopping?.entries||[],'recipeId'),manual:by(s.shopping?.manual||[],'id'),checked:s.shopping?.checked||{}}});
  }
  const empty=()=>snapshot({});
  function map(list,field){return new Map(list.map(x=>[x[field],x]));}
  function recipeMap(s){return new Map([...s.overrides.map(r=>[r.id,{override:r}]),...s.removed.map(id=>[id,{removed:true}])]);}
  const setMap=a=>new Map(a.map(k=>[k,true]));
  function mergeMaps(base,local,remote,label,conflicts,choice){
    const result=new Map();
    for(const key of unique([...base.keys(),...local.keys(),...remote.keys()])){
      const b=base.get(key),l=local.get(key),r=remote.get(key);let value;
      if(equal(l,r))value=l;
      else if(equal(l,b))value=r;
      else if(equal(r,b))value=l;
      else{
        conflicts.push({kind:label,key,local:l,remote:r});
        value=choice==='local'?l:r;
      }
      if(value!==undefined)result.set(key,value);
    }
    return result;
  }
  function merge(base,local,remote,choice){
    base=snapshot(base);local=snapshot(local);remote=snapshot(remote);const conflicts=[];
    const m=(b,l,r,label)=>mergeMaps(b,l,r,label,conflicts,choice);
    const rec=m(recipeMap(base),recipeMap(local),recipeMap(remote),'Ricetta');
    const overrides=[],removed=[];
    for(const [id,value] of rec){if(value.removed)removed.push(id);else overrides.push(value.override);}
    const favorites=[...m(setMap(base.favorites),setMap(local.favorites),setMap(remote.favorites),'Preferito').keys()];
    const menus=[...m(map(base.menus,'id'),map(local.menus,'id'),map(remote.menus,'id'),'Menu').values()];
    const entries=[...m(map(base.shopping.entries,'recipeId'),map(local.shopping.entries,'recipeId'),map(remote.shopping.entries,'recipeId'),'Porzioni della spesa').values()];
    const manual=[...m(map(base.shopping.manual,'id'),map(local.shopping.manual,'id'),map(remote.shopping.manual,'id'),'Voce della spesa').values()];
    const checked=Object.fromEntries(m(new Map(Object.entries(base.shopping.checked)),new Map(Object.entries(local.shopping.checked)),new Map(Object.entries(remote.shopping.checked)),'Spunta della spesa'));
    return {snapshot:snapshot({overrides,removed,favorites,menus,shopping:{entries,manual,checked}}),conflicts};
  }
  root.SyncCore={canonical,equal,snapshot,empty,merge};
})(typeof window==='undefined'?globalThis:window);
