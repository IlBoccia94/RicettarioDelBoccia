const {chromium}=require('playwright'),assert=require('node:assert/strict'),seed=require('./fixture.cjs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
 const backend={revision:0,payload:{version:1,overrides:seed,removed:[],favorites:[],menus:[],shopping:{entries:[],manual:[],checked:{}}}},events=[];
 const context=await browser.newContext({viewport:{width:360,height:800},serviceWorkers:'block'});
 await context.route('https://*.supabase.co/rest/v1/**',async route=>{
 const req=route.request(),u=req.url();let data=backend;
 if(u.includes('ricettario_activity_events')){if(req.method()==='POST'){const e=req.postDataJSON();if(!events.some(a=>a.event_id===e.event_id))events.push({...e,sequence:events.length+1});data={};}else data=events;}
 else if(u.includes('ricettario_apply_catalog')){const b=req.postDataJSON();if(b.expected_revision===backend.revision){backend.payload=b.payload;backend.revision++;}else data=null;}
 await route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(data)});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:8765/');await page.locator('.recipe-card').first().waitFor();
 const id='millefoglie-patate-funghi',card=page.locator('.recipe-card').filter({has:page.locator('[data-favorite="'+id+'"]')});
 await card.locator('[data-vote="boccia"]').click();await card.locator('[data-vote="letizia"]').click();
 await page.locator('#nav-favorites').click();await page.locator('#tried-liked').click();assert.equal(await page.locator('.recipe-card').count(),1);
 await page.locator('.card-link').click();await page.locator('[data-cooked]').click();await page.waitForFunction(()=>document.querySelector('.cook-count')?.textContent.includes('1 volta'));
 await page.locator('[data-substitute]').first().click();assert.equal(await page.locator('#extras-dialog').isVisible(),true);await page.locator('#close-extras').click();
 await page.locator('#start-cooking').click();await page.locator('#read-step').waitFor();await page.locator('#stop-voice').click();await page.locator('#cooking .back').click();
 await page.locator('#nav-all').click();
 await page.locator('[data-extra="pantry"]').click();await page.locator('#pantry-input').fill('patate, funghi');await page.locator('#pantry-add').click();assert.equal(await page.locator('.pantry-chip').count(),2);assert.ok(await page.locator('.extra-recipe').count()>0);await page.locator('#close-extras').click();
 await page.locator('[data-extra="dinner"]').click();await page.locator('#extra-time').selectOption('30');assert.ok(await page.locator('.extra-recipe').count()>0);await page.locator('#close-extras').click();
 await page.locator('[data-extra="menu"]').click();await page.locator('#generate-menu').click();assert.ok(await page.locator('.generated-course .extra-recipe').count()>1);await page.locator('#save-generated').click();await page.locator('#workspace .planner-entry').first().waitFor();
 await page.locator('#nav-all').click();await page.locator('[data-extra="stats"]').click();assert.match(await page.locator('#extras-body').textContent(),/1 volta/);await page.locator('#close-extras').click();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('ricettario-activity-v1')).pending.length===0);
 assert.equal(events.filter(e=>e.kind==='cook').length,1);assert.deepEqual(errors,[]);
 await page.screenshot({path:'/tmp/ricettario-v29-mobile.png',fullPage:false});
 console.log('Mobile: independent votes, favorites, stats, pantry, dinner, menu, substitutions, cooking controls, sync OK');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
