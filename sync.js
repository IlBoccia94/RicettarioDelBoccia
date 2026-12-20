'use strict';
(function(){
  const core=window.SyncCore, config=window.RICETTARIO_SYNC_CONFIG;
  const empty=core.empty;
  function enableCatalog(){
    document.querySelector('.topbar')?.removeAttribute('inert');
    $('catalog').removeAttribute('inert');
    openRoute();
  }
  function legacySnapshot(original,delta,migration){
    // Historical seed comes from the frozen Supabase migration backup only.
    seed=original;
    const merged=new Map(original.map(r=>[r.id,r]));
    const valid=(delta?.overrides||[]).filter(isRecipe);
    for(const r of migrateCatalogRecipes(valid,migration)){
      const normalized=withDietMetadata(r,merged.get(r.id));
      merged.set(r.id,{...normalized,categories:normalized.categories||[normalized.category]});
    }
    seed=[];
    return core.snapshot({...delta,overrides:[...merged.values()]});
  }
  async function initialize(remote){
    if(state.catalogReady)return;
    if(legacyData){
      const records=await request('GET','ricettario_legacy_seed?id=eq.1&select=recipes');
      const original=records[0]?.recipes;
      if(!Array.isArray(original)||!original.every(isRecipe))throw Error('Backup di migrazione non disponibile');
      const old=hydrate(legacyData);
      const local=legacySnapshot(original,old,legacyData.catalogMigration);
      const base=legacySnapshot(original,old.syncBase||empty(),legacyData.catalogMigration);
      state.catalogReady=true;
      applySnapshot(local,base);
      state.checks=old.checks;state.timer=old.timer;save(false);
    }else{
      state.catalogReady=true;applySnapshot(remote,remote);
    }
    enableCatalog();
  }
  const getLocal=()=>core.snapshot(state);
  const endpoint=config?.url?.replace(/\/$/,'')+'/rest/v1/';
  let initialized=false, running=false,timer=null,conflict=null,requested=false,lastObserved=getLocal(),lastPoll=0,nextChoice=null;
  const errorMessage=e=>e?.name==='AbortError'?'Tempo di risposta superato':e?.message||'Connessione non disponibile';
  function status(mode,message){
    $('sync-status').dataset.state=mode;$('sync-message').textContent=message;
    $('sync-resolve').hidden=mode!=='conflict';
    $('sync-now').disabled=mode==='working';
  }
  function validIds(list){return Array.isArray(list)&&list.every(id=>typeof id==='string'&&/^[a-zA-Z0-9_-]+$/.test(id))&&list.length===new Set(list).size;}
  function validate(s){
    if(!s||s.version!==1||!Array.isArray(s.overrides)||!s.overrides.every(isRecipe)||!validIds(s.overrides.map(r=>r.id))||!validIds(s.removed)||!validIds(s.favorites)||!Array.isArray(s.menus)||!s.shopping||typeof s.shopping!=='object'||!Array.isArray(s.shopping.entries)||!Array.isArray(s.shopping.manual)||!s.shopping.checked||typeof s.shopping.checked!=='object'||Array.isArray(s.shopping.checked))throw Error('Dati condivisi non validi');
    const menus=tools.cleanMenus(s.menus),shopping=tools.cleanShopping(s.shopping);
    if(!core.equal(menus,s.menus)||!core.equal(shopping,s.shopping))throw Error('Dati condivisi non validi');
    return core.snapshot(s);
  }
  function baseline(){try{return state.syncBase?validate(state.syncBase):empty();}catch{return empty();}}
  function busy(){
    const a=document.activeElement,serve=$('serve-time');
    // Keep an uncommitted time-picker draft intact, including native mobile pickers.
    const timeDraft=!$('workspace').hidden&&serve&&serve.value!==serve.dataset.saved;
    return $('editor').open||$('extras-dialog').open||$('photo-dialog').open||$('menu-picker').open||!$('cooking').hidden||Boolean(timeDraft)||
      (!$('workspace').hidden&&a?.matches('input:not([type=checkbox]),textarea,select')&&viewContains(a));
  }
  const viewContains=a=>$('workspace').contains(a);
  function rerender(){
    if(!$('catalog').hidden)renderCatalog();
    else if(!$('detail').hidden){const r=recipes().find(x=>x.id===selectedId);if(r)renderDetail();else catalog(false);}
    else if(!$('workspace').hidden)window.Workspace?.route(location.hash);
  }
  function applySnapshot(s,base){
    const changed=!core.equal(getLocal(),s);
    const nextBase=core.snapshot(base),baseChanged=!core.equal(state.syncBase,nextBase);
    // An unchanged poll must not replace the menu objects captured by form handlers.
    // Replace shared data only if it actually changed, then rebind the UI.
    if(changed){
      const oldRecipes=new Map(state.overrides.map(r=>[r.id,r]));
      const newRecipes=new Map(s.overrides.map(r=>[r.id,r]));
      for(const id of new Set([...oldRecipes.keys(),...newRecipes.keys(),...s.removed])){
        if(!core.equal(oldRecipes.get(id),newRecipes.get(id))||s.removed.includes(id))delete state.checks[id];
      }
      state.overrides=s.overrides;state.removed=s.removed;state.favorites=s.favorites;
      state.menus=s.menus;state.shopping=s.shopping;
    }
    state.syncBase=nextBase;lastObserved=getLocal();
    if(changed||baseChanged)save(false);
    if(changed)rerender();
  }
  async function request(method,query,body){
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
    try{
      const headers={apikey:config.publishableKey,Accept:'application/json'};
      if(body!==undefined){headers['Content-Type']='application/json';headers.Prefer='return=representation';}
      const res=await fetch(endpoint+query,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:controller.signal});
      if(!res.ok){
        if(res.status===401||res.status===403)throw Error('Accesso al database non disponibile');
        if(res.status===404)throw Error('Database condiviso non ancora configurato');
        if(res.status===429)throw Error('Troppe richieste: riproverò più tardi');
        throw Error('Errore database '+res.status);
      }
      return await res.json();
    }finally{clearTimeout(timeout);}
  }
  function rowData(row){
    if(!Number.isSafeInteger(row?.revision)||row.revision<0)throw Error('Raccolta condivisa non disponibile');
    return {snapshot:validate(row.payload),revision:row.revision};
  }
  function names(items){
    return items.map(x=>{
      const l=x.local?.override||x.local,r=x.remote?.override||x.remote;
      return '<div class="conflict-item"><strong>'+safeText(x.kind+': '+(l?.title||r?.title||l?.name||r?.name||x.key))+'</strong><small>Locale: '+safeText(l?.removed?'Eliminata':l===undefined?'Rimossa':l?.title||l?.name||'Modificata')+' · Condivisa: '+safeText(r?.removed?'Eliminata':r===undefined?'Rimossa':r?.title||r?.name||'Modificata')+'</small></div>';
    }).join('');
  }
  function showConflict(c){
    conflict=c;status('conflict','Modifiche contemporanee da risolvere');
    $('sync-conflict-list').innerHTML=names(c.items);
  }
  function resolve(choice){
    if(!conflict)return;
    $('sync-conflict').close();
    // Only authorize resolution of the exact conflict observed, never of future changes.
    nextChoice={choice,items:conflict.items};conflict=null;run(true);
  }
  async function run(force=false){
    requested=false;
    if(!initialized)return;
    if(running){requested=true;return;}
    if(!config?.publishableKey||!config?.url){status('error','Sincronizzazione non configurata');return;}
    if(!navigator.onLine){status('offline',state.catalogReady?'Offline · modifiche salvate qui':'Prima apertura: collegati a Internet per scaricare il ricettario');return;}
    if(document.visibilityState==='hidden'&&!force)return;
    if(busy()){status('pending','Sincronizzazione in attesa');return;}
    if(conflict&&!force)return;
    running=true;status('working','Sincronizzazione…');lastPoll=Date.now();
    try{
      for(let attempt=0;attempt<3;attempt++){
        const remote=rowData(await request('POST','rpc/ricettario_get_catalog',{}));
        if(!state.catalogReady)await initialize(remote.snapshot);
        if(busy())return status('pending','Sincronizzazione in attesa');
        const base=baseline(),local=getLocal();
        let merged=core.merge(base,local,remote.snapshot);
        if(merged.conflicts.length){
          if(nextChoice&&core.equal(nextChoice.items,merged.conflicts))merged=core.merge(base,local,remote.snapshot,nextChoice.choice);
          else{nextChoice=null;showConflict({items:merged.conflicts});return;}
        }
        nextChoice=null;
        if(core.equal(merged.snapshot,remote.snapshot)){
          applySnapshot(remote.snapshot,remote.snapshot);conflict=null;status('ok','Sincronizzato');return;
        }
        const sent=merged.snapshot;
        // A conditional update implements optimistic locking; a stale revision writes zero rows.
        const pushed=await request('POST','rpc/ricettario_apply_catalog',{expected_revision:remote.revision,payload:sent});
        if(!pushed)continue;
        const accepted=rowData(pushed);
        // Keep edits made in this tab while the upload was in flight. They will be uploaded next.
        const after=getLocal(),reconciled=core.merge(local,after,accepted.snapshot);
        if(reconciled.conflicts.length){
          // The accepted version is already remote. Leave local data untouched, keep original base
          // so the conflict is reproducible and never silently lose the edit.
          const reproducible=core.merge(base,after,accepted.snapshot);
          if(reproducible.conflicts.length){showConflict({items:reproducible.conflicts});return;}
          status('pending','Modifiche in attesa');requested=true;return;
        }
        if(busy()){
          // Avoid overwriting an open draft. Keep original baseline; retry safely when it closes.
          status('pending','Sincronizzazione in attesa');return;
        }
        applySnapshot(reconciled.snapshot,accepted.snapshot);
        conflict=null;
        if(!core.equal(reconciled.snapshot,accepted.snapshot)){requested=true;status('pending','Modifiche in attesa');}
        else status('ok','Sincronizzato');
        return;
      }
      status('pending','Raccolta aggiornata altrove · nuovo tentativo');
      requested=true;
    }catch(error){status(navigator.onLine?'error':'offline',navigator.onLine?'Non sincronizzato · '+errorMessage(error):'Offline · modifiche salvate qui');}
    finally{running=false;if(requested&&!conflict){clearTimeout(timer);timer=setTimeout(()=>run(),700);}}
  }
  function schedule(){
    const local=getLocal();if(core.equal(local,lastObserved))return;lastObserved=local;
    if(!navigator.onLine){status('offline',state.catalogReady?'Offline · modifiche salvate qui':'Prima apertura: collegati a Internet per scaricare il ricettario');return;}
    if(conflict)return;
    status('pending','Modifiche in attesa');clearTimeout(timer);timer=setTimeout(()=>run(),350);
  }
  $('sync-now').onclick=()=>run(true);
  $('sync-resolve').onclick=()=>{if(conflict&&!$('sync-conflict').open)$('sync-conflict').showModal();};
  $('sync-conflict-close').onclick=()=>$('sync-conflict').close();
  $('sync-keep-local').onclick=()=>resolve('local');$('sync-keep-remote').onclick=()=>resolve('remote');
  window.addEventListener('online',()=>run(true));window.addEventListener('offline',()=>status('offline','Offline · modifiche salvate qui'));
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')run();});
  window.addEventListener('focus',()=>{if(Date.now()-lastPoll>2000)run();});
  document.addEventListener('focusout',()=>{if(!busy())setTimeout(()=>{if(!busy()&&Date.now()-lastPoll>1000)run();},150);});
  // A second tab can update the same browser storage. Reload its shared state rather than
  // writing an old snapshot over it. Do not disturb an open editor.
  window.addEventListener('storage',e=>{
    if(e.key!==STORAGE_KEY||!e.newValue||!state.catalogReady||running||busy())return;
    try{
      const incoming=JSON.parse(e.newValue),shared=validate(core.snapshot(incoming));
      const b=baseline(),l=getLocal(),merged=core.merge(b,l,shared);
      if(merged.conflicts.length){run(true);return;}
      if(!core.equal(l,merged.snapshot)){applySnapshot(merged.snapshot,b);schedule();run();}
    }catch{}
  });
  setInterval(()=>{if(document.visibilityState==='visible'&&!busy())run();},10000);
  window.RecipeSync={schedule,run};
  (async()=>{
    const cached=await window.CatalogCache.load();
    if(cached?.catalogReady){
      try{validate(core.snapshot(cached));if(cached.syncBase)validate(cached.syncBase);Object.assign(state,hydrate(cached));lastObserved=getLocal();enableCatalog();}
      catch{status('error','Cache non valida: ricaricamento dal database');}
    }
    initialized=true;
    run(true);
  })();
})();
