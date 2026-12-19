const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const x={window:{},Intl};vm.createContext(x);
for(const f of ['planner.js','sync-core.js'])vm.runInContext(read(f),x);
const core=x.window.SyncCore,seed=require("./fixture.cjs");
const plain=v=>JSON.parse(JSON.stringify(v));
const A=plain(seed[0]),B=plain(seed[1]);
const base=core.empty();
const snap=(overrides=[],favorites=[],extra={})=>core.snapshot({overrides,favorites,...extra});
assert(core.equal({a:1,b:[2]},{b:[2],a:1}));
assert(core.equal(core.merge(base,snap([A],['a']),snap([B],['b'])).snapshot,snap([A,B],['a','b'])));
const shared=snap([A],['a']);
assert(core.equal(core.merge(shared,snap([{...A,title:'Locale'}],[]),snap([A,B],['a','b'])).snapshot,snap([{...A,title:'Locale'},B],['b'])));
const local=snap([{...A,title:'Locale'}],['a']),remote=snap([{...A,title:'Remoto'}],['b']);
const conflict=core.merge(shared,local,remote);
assert.equal(conflict.conflicts.length,1);assert.equal(conflict.conflicts[0].kind,'Ricetta');
assert.equal(core.merge(shared,local,remote,'local').snapshot.overrides[0].title,'Locale');
assert.equal(core.merge(shared,local,remote,'remote').snapshot.overrides[0].title,'Remoto');
assert.equal(core.merge(shared,snap([],[],{removed:[A.id]}),remote).conflicts.length,1);
const menu1={id:'a',name:'Menu 1',serve:'',entries:[]},menu2={id:'b',name:'Menu 2',serve:'',entries:[]};
assert.equal(core.merge(base,snap([],[],{menus:[menu1]}),snap([],[],{menus:[menu2]})).snapshot.menus.length,2);
assert.equal(core.merge(base,snap([],[],{shopping:{entries:[{recipeId:A.id,portions:2}],manual:[],checked:{}}}),snap([],[],{shopping:{entries:[{recipeId:B.id,portions:4}],manual:[],checked:{}}})).snapshot.shopping.entries.length,2);

// Run the browser sync controller against a mock CAS backend, two independent devices.
const backend={revision:0,payload:plain(base),patchRace:null,requests:0};
function device(initial){
  const elements=new Map();const $=id=>{if(!elements.has(id))elements.set(id,{hidden:true,open:false,dataset:{},textContent:'',disabled:false,close(){this.open=false;},showModal(){this.open=true;},contains(){return false;},removeAttribute(){}});return elements.get(id);};
  $('catalog').hidden=false;
  const state={...plain(initial),catalogReady:true,checks:{},syncBase:null};
  const document={visibilityState:'hidden',activeElement:null,addEventListener(){},querySelector(){return null;}};
  const window={CatalogCache:{load:async()=>state},SyncCore:core,RICETTARIO_SYNC_CONFIG:{url:'https://mock.invalid',publishableKey:'mock'},addEventListener(){}};
  const nav={onLine:false};
  const ctx={window,document,navigator:nav,$,state,tools:x.window.RecipeTools,isRecipe:r=>!!r&&r.title&&r.id,STORAGE_KEY:'test',
    hydrate:x=>x,openRoute(){},selectedId:null,recipes:()=>[],renderCatalog(){},renderDetail(){},catalog(){},save(){return true;},safeText:s=>String(s),
    setTimeout:()=>0,clearTimeout(){},setInterval(){},AbortController,console,
    fetch:async(url,options)=>{
      backend.requests++;
      if(!nav.onLine)throw Error('offline');
      const current=()=>({revision:backend.revision,payload:plain(backend.payload)});
      let rows;
      if(url.endsWith('ricettario_apply_catalog')){
        if(backend.patchRace){backend.patchRace();backend.patchRace=null;}
        const expected=JSON.parse(options.body).expected_revision;
        if(expected!==backend.revision)rows=null;
        else{backend.payload=JSON.parse(options.body).payload;backend.revision++;rows=current();}
      } else rows=current();
      return {ok:true,json:async()=>rows};
    }};
  vm.createContext(ctx);vm.runInContext(read('sync.js'),ctx);
  return {state,nav,$,run:async()=>{await new Promise(r=>setImmediate(r));document.visibilityState='visible';await window.RecipeSync.run(true);await new Promise(r=>setImmediate(r));}};
}
(async()=>{
  const d1=device(snap([A],[A.id])),d2=device(base);
  await new Promise(r=>setImmediate(r));d1.nav.onLine=true;d2.nav.onLine=true;
  await d1.run();assert.equal(backend.payload.overrides.length,1);
  await d2.run();assert.equal(d2.state.overrides[0].title,A.title);assert.deepEqual(plain(d2.state.favorites),[A.id]);
  d1.nav.onLine=false;d1.state.overrides.push(B);await d1.run();assert.equal(d1.$('sync-status').dataset.state,'offline');assert.equal(backend.payload.overrides.length,1);
  d2.state.favorites.push(B.id);await d2.run();d1.nav.onLine=true;await d1.run();assert.equal(backend.payload.overrides.length,2);assert.equal(backend.payload.favorites.length,2);
  await d2.run();assert.equal(d2.state.overrides.length,2);
  d1.state.overrides[0].title='Uno';d2.state.overrides[0].title='Due';
  await d1.run();await d2.run();assert.equal(d2.$('sync-status').dataset.state,'conflict');assert.equal(d2.state.overrides[0].title,'Due');assert.equal(backend.payload.overrides[0].title,'Uno');
  d2.$('sync-keep-remote').onclick();await new Promise(r=>setImmediate(r));assert.equal(d2.state.overrides[0].title,'Uno');
  // CAS retry: another device adds an independent favourite just before the write.
  d2.state.menus.push(menu1);
  backend.patchRace=()=>{backend.payload.favorites.push('additional');backend.revision++;};
  await d2.run();
  assert(backend.payload.favorites.includes('additional'));assert.equal(backend.payload.menus.length,1);assert.equal(d2.$('sync-status').dataset.state,'ok');
  // Wait for another no-op synchronization while the menu form is open. It must
  // preserve the reference to the menu used by event handlers.
  const menuRef=d2.state.menus[0];
  await d2.run();
  assert.strictEqual(d2.state.menus[0],menuRef);
  menuRef.serve='20:30';
  await d2.run();
  assert.equal(backend.payload.menus[0].serve,'20:30');
  await d1.run();assert.equal(d1.state.menus[0].serve,'20:30');
  console.log('PASS: merge a tre vie, due dispositivi, preferiti, offline, conflitti, revisione concorrente, menu e spesa.');
})().catch(err=>{console.error(err);process.exit(1);});
