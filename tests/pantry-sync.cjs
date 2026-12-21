const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),P=require('../pantry-core');
const script=fs.readFileSync(path.join(__dirname,'../pantry.js'),'utf8'),backend=[];
let counter=0;
function device(storage=new Map()){
 const navigator={onLine:true},w={PantryCore:P,RICETTARIO_SYNC_CONFIG:{url:'https://mock.invalid',publishableKey:'mock'},addEventListener(){}};
 const ctx={window:w,navigator,document:{visibilityState:'visible',addEventListener(){}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},crypto:{randomUUID:()=>String(++counter)},$:()=>null,toast:()=>{},setInterval:()=>0,setTimeout:()=>0,clearTimeout(){},AbortSignal,fetch:async(url,options)=>{
  if(!navigator.onLine)throw Error('offline');const u=new URL(url);
  if(options.method==='POST'){let e=JSON.parse(options.body);if(!backend.some(x=>x.event_id===e.event_id))backend.push({...e,sequence:backend.length+1});return {ok:true};}
  let offset=Number(u.searchParams.get('offset'))||0;return {ok:true,json:async()=>backend.slice(offset,offset+500)};
 },URL,console};
 vm.createContext(ctx);vm.runInContext(script,ctx);return {p:w.Pantry,storage,navigator};
}
const tick=()=>new Promise(r=>setImmediate(r));
async function flush(d){for(let i=0;i<20;i++){await d.p.sync();await tick();if(d.p.status().startsWith('Dispensa sincronizzata')&&!JSON.parse(d.storage.get('ricettario-pantry-shared-v1')).pending.length)return;}throw Error(d.p.status());}
(async()=>{
 const legacy=new Map([['ricettario-pantry-v1',JSON.stringify(['Patate','Funghi'])]]),a=device(legacy);await flush(a);assert.deepEqual(Array.from(a.p.items(),i=>i.name),['Funghi','Patate']);assert.equal(backend.length,2);
 const b=device();await flush(b);assert.deepEqual(Array.from(b.p.items(),i=>i.name),['Funghi','Patate']);
 assert.ok(a.p.save({name:'Patate',expires:'2026-12-23',quantity:'500 g'},'patate'));await flush(a);await flush(b);assert.equal(b.p.items().find(i=>i.key==='patate').expires,'2026-12-23');
 assert.ok(b.p.remove('funghi'));await flush(b);await flush(a);assert.ok(!a.p.items().some(i=>i.key==='funghi'));
 // A stale local v1 list must not resurrect deletions.
 const c=device(new Map([['ricettario-pantry-v1',JSON.stringify(['Funghi','Noci'])]]));await flush(c);assert.ok(!c.p.items().some(i=>i.key==='funghi'));assert.ok(c.p.items().some(i=>i.key==='noci'));
 a.navigator.onLine=false;assert.ok(a.p.save({name:'Aglio'}));assert.ok(a.p.items().some(i=>i.key==='aglio'));assert.ok(!b.p.items().some(i=>i.key==='aglio'));
 const reloaded=device(a.storage);reloaded.navigator.onLine=false;assert.ok(reloaded.p.items().some(i=>i.key==='aglio'));assert.equal(JSON.parse(a.storage.get('ricettario-pantry-shared-v1')).pending.length,1);
 reloaded.navigator.onLine=true;await flush(reloaded);await flush(b);assert.ok(b.p.items().some(i=>i.key==='aglio'));
 assert.equal(backend.filter(e=>e.item_key==='aglio').length,1);
 console.log('PASS: shared journal, independent devices, legacy migration, deletion protection, offline persistence and reconnect');
})().catch(e=>{console.error(e);process.exit(1);});
