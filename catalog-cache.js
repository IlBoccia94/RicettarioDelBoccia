/* IndexedDB holds the complete last downloaded catalog, merge baseline and pending edits.
   A short-lived localStorage journal protects a write if the app closes before IDB commits.
   The v21 key is never overwritten, so a failed migration is recoverable. */
(function(root){
  'use strict';
  const JOURNAL='ricettario-boccia-v22-journal', DB='ricettario-boccia', STORE='catalog';
  let dbPromise,queue=Promise.resolve();
  function open(){
    if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
      if(!root.indexedDB)return reject(Error('IndexedDB non disponibile'));
      const req=root.indexedDB.open(DB,1);
      req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE);};
      req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();dbPromise=null;};resolve(req.result);};
      req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Cache bloccata'));
    }).catch(e=>{dbPromise=null;throw e;});
    return dbPromise;
  }
  async function load(){
    let journal=null;
    try{journal=JSON.parse(localStorage.getItem(JOURNAL));}catch{}
    if(journal?.catalogReady)return journal;
    try{
      const db=await open();
      return await new Promise((resolve,reject)=>{
        const req=db.transaction(STORE).objectStore(STORE).get('shared');
        req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);
      });
    }catch{return null;}
  }
  function save(state){
    const raw=JSON.stringify(state);let journalOk=false;
    try{localStorage.setItem(JOURNAL,raw);journalOk=true;}catch{}
    queue=queue.catch(()=>{}).then(async()=>{
      const db=await open();
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(JSON.parse(raw),'shared');
        tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
      });
      try{if(localStorage.getItem(JOURNAL)===raw)localStorage.removeItem(JOURNAL);}catch{}
      return true;
    }).catch(()=>journalOk);
    return {journalOk,done:queue};
  }
  root.CatalogCache={load,save,JOURNAL,flush:()=>queue};
})(window);
