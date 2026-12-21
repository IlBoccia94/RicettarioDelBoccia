const {chromium}=require('playwright'),assert=require('node:assert/strict'),seed=require('./fixture.cjs'),P=require('../pantry-core');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
 const backend={revision:0,payload:{version:1,overrides:seed,removed:[],favorites:[],menus:[],shopping:{entries:[],manual:[],checked:{}}}},events=[],pantry=[];
 const errors=[];
 async function setup(legacy=false){
  const context=await browser.newContext({viewport:{width:360,height:800},serviceWorkers:'block'});
  if(legacy)await context.addInitScript(()=>{if(!localStorage.getItem('ricettario-pantry-shared-v1'))localStorage.setItem('ricettario-pantry-v1',JSON.stringify(['patate']));});
  await context.route('https://*.supabase.co/rest/v1/**',async route=>{
   const req=route.request(),u=req.url();let data=backend;
   const journal=u.includes('ricettario_pantry_events')?pantry:u.includes('ricettario_activity_events')?events:null;
   if(journal){if(req.method()==='POST'){const e=req.postDataJSON();if(!journal.some(a=>a.event_id===e.event_id))journal.push({...e,sequence:journal.length+1});data={};}else data=journal;}
   else if(u.includes('ricettario_apply_catalog')){const b=req.postDataJSON();if(b.expected_revision===backend.revision){backend.payload=b.payload;backend.revision++;}else data=null;}
   await route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(data)});
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.goto('http://127.0.0.1:8765/');await page.locator('.recipe-card').first().waitFor();
  await page.locator('[data-extra="pantry"]').click();await page.waitForFunction(()=>window.Pantry.loaded());
  return {page,context};
 }
 const a=await setup(true),page=a.page,recipe='millefoglie-patate-funghi';
 const has=async(p,id)=>p.locator('#extra-results .extra-recipe-title[href="#ricetta/'+id+'"]').count();
 const add=async(p,name,expiry='')=>{await p.locator('#stock-name').fill(name);await p.locator('#stock-expiry').fill(expiry);await p.locator('#stock-save').click();assert.equal(await p.locator('#stock-error').textContent(),'');};
 assert.equal(await page.locator('#stock-list .stock-item').count(),1);assert.equal(await has(page,recipe),0);
 for(const name of ['funghi champignon','panna vegetale da cucina','Philadelphia vegetale','aglio','pangrattato'])await add(page,name);
 assert.equal(await has(page,recipe),1);
 await page.locator('#pantry-basics').uncheck();assert.equal(await has(page,recipe),0);await page.locator('#pantry-basics').check();assert.equal(await has(page,recipe),1);
 await page.locator('[data-stock-edit="patate"]').click();await page.locator('#stock-expiry').fill('2000-01-01');await page.locator('#stock-save').click();assert.equal(await has(page,recipe),0);assert.match(await page.locator('#stock-expiries').textContent(),/Scaduti/);
 await page.locator('[data-stock-edit="patate"]').click();await page.locator('#stock-expiry').fill(P.dateKey());await page.locator('#stock-save').click();assert.equal(await has(page,recipe),1);await page.locator('#stock-rescue').check();assert.equal(await has(page,recipe),1);assert.match(await page.locator('#stock-expiries').textContent(),/Da usare presto/);await page.locator('#stock-rescue').uncheck();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('ricettario-pantry-shared-v1')).pending.length===0);
 // A separate browser context has independent storage and downloads exactly the same inventory.
 const b=await setup();assert.equal(await b.page.locator('#stock-list .stock-item').count(),6);assert.equal(await has(b.page,recipe),1);
 await b.page.getByRole('button',{name:'Rimuovi aglio',exact:true}).click();assert.equal(await has(b.page,recipe),0);await b.page.waitForFunction(()=>JSON.parse(localStorage.getItem('ricettario-pantry-shared-v1')).pending.length===0);
 await page.evaluate(()=>Pantry.sync());await page.waitForFunction(()=>!Pantry.items().some(i=>i.name==='aglio'));assert.equal(await has(page,recipe),0);
 // Offline edits are queued and persist across reload; another device gets them after reconnecting.
 await a.context.setOffline(true);await add(page,'aglio');assert.equal(await has(page,recipe),1);assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ricettario-pantry-shared-v1')).pending.length),1);
 await a.context.setOffline(false);await page.evaluate(()=>Pantry.sync());await page.waitForFunction(()=>JSON.parse(localStorage.getItem('ricettario-pantry-shared-v1')).pending.length===0);
 await b.page.evaluate(()=>Pantry.sync());await b.page.waitForFunction(()=>Pantry.items().some(i=>i.name==='aglio'));assert.equal(await has(b.page,recipe),1);
 // Dinner uses a separate temporary search, can suggest without stock, and excludes selected food.
 await page.locator('#close-extras').click();await page.locator('[data-extra="dinner"]').click();assert.equal(await page.locator('#pantry-chips button').count(),0);assert.ok(await page.locator('#extra-results .extra-recipe').count()>0);
 await page.locator('#pantry-input').fill('patate, funghi');await page.locator('#find-dinner').click();assert.ok(await has(page,recipe));
 await page.locator('#excluded-input').fill('funghi');await page.locator('#excluded-add').click();assert.equal(await has(page,recipe),0);
 assert.ok(await page.locator('#extra-results .extra-recipe').count()>0);await page.locator('#surprise-dinner').click();assert.equal(await page.locator('#dinner-surprise .extra-recipe').count(),1);
 assert.equal(await page.locator('#extras-dialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
 await page.locator('#close-extras').click();await page.locator('[data-extra="pantry"]').click();assert.equal(await page.locator('#stock-list .stock-item').count(),6);assert.equal(await has(page,recipe),1);
 assert.equal(await page.locator('#extras-dialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
 assert.deepEqual(errors,[]);await page.screenshot({path:'/tmp/pantry-mobile-v36.png'});console.log('PASS: mobile pantry, complete ingredients, expiry, two-device sync, offline queue and independent dinner');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
