const {chromium}=require('playwright'),assert=require('node:assert/strict'),seed=require('./fixture.cjs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
 const backend={revision:0,payload:{version:1,overrides:seed,removed:[],favorites:[],menus:[],shopping:{entries:[],manual:[],checked:{}}}},events=[],pantryEvents=[];
 const context=await browser.newContext({viewport:{width:360,height:800},serviceWorkers:'block'});
 await context.route('https://*.supabase.co/rest/v1/**',async route=>{
 const req=route.request(),u=req.url();let data=backend;
 if(u.includes('ricettario_pantry_events')){if(req.method()==='POST'){const e=req.postDataJSON();if(!pantryEvents.some(a=>a.event_id===e.event_id))pantryEvents.push({...e,sequence:pantryEvents.length+1});data={};}else data=pantryEvents;}
 else if(u.includes('ricettario_activity_events')){if(req.method()==='POST'){const e=req.postDataJSON();if(!events.some(a=>a.event_id===e.event_id))events.push({...e,sequence:events.length+1});data={};}else data=events;}
 else if(u.includes('ricettario_apply_catalog')){const b=req.postDataJSON();if(b.expected_revision===backend.revision){backend.payload=b.payload;backend.revision++;}else data=null;}
 await route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(data)});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:8765/');await page.locator('.recipe-card').first().waitFor();
 const id='millefoglie-patate-funghi',card=page.locator('.recipe-card').filter({has:page.locator('[data-favorite="'+id+'"]')});
 await card.locator('[data-vote="boccia"]').click();await card.locator('[data-vote="letizia"]').click();
 await page.locator('#nav-favorites').click();await page.locator('#tried-liked').click();assert.equal(await page.locator('.recipe-card').count(),1);
 await page.locator('.card-link').click();await page.locator('[data-cooked]').click();await page.waitForFunction(()=>document.querySelector('.cook-count')?.textContent.includes('1 volta'));
 const original=JSON.stringify(backend.payload.overrides.find(r=>r.id===id));
 await page.locator('[data-substitute]').first().click();assert.equal(await page.locator('#extras-dialog').isVisible(),true);
 await page.locator('#manual-sub').click();assert.equal(await page.locator('#alternative-form').isVisible(),true);assert.equal(await page.locator('#editor').isVisible(),false);
 await page.locator('#alternative-name').fill('Patate dolci');await page.locator('#alternative-quantity').fill('500 g');await page.locator('#alternative-note').fill('Ottime, leggermente dolci');await page.locator('#alternative-form button[type=submit]').click();
 assert.match(await page.locator('#saved-alternatives').textContent(),/Patate dolci/);assert.match(await page.locator('#saved-alternatives').textContent(),/500 g/);
 await page.locator('#manual-sub').click();await page.locator('#alternative-name').fill('Zucca');await page.locator('#alternative-form button[type=submit]').click();assert.equal(await page.locator('#saved-alternatives [data-alt-edit]').count(),2);
 await page.locator('#saved-alternatives [data-alt-edit]').first().click();await page.locator('#alternative-note').fill('Provata e approvata');await page.locator('#alternative-form button[type=submit]').click();assert.match(await page.locator('#saved-alternatives').textContent(),/Provata e approvata/);
 await page.locator('#saved-alternatives [data-alt-remove]').last().click();assert.equal(await page.locator('#saved-alternatives [data-alt-edit]').count(),1);
 await page.locator('#close-extras').click();await page.locator('[data-substitute]').nth(1).click();assert.equal(await page.locator('#saved-alternatives [data-alt-edit]').count(),0);await page.locator('#close-extras').click();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('ricettario-activity-v1')).pending.length===0);
 // A fresh device receives the alternative without changing the catalog.
 const second=await context.newPage();await second.addInitScript(()=>localStorage.removeItem('ricettario-activity-v1'));await second.goto('http://127.0.0.1:8765/#ricetta/'+id);await second.locator('[data-substitute]').first().waitFor();await second.evaluate(()=>Activity.sync());await second.locator('[data-substitute]').first().click();await second.locator('#saved-alternatives [data-alt-edit]').first().waitFor();assert.match(await second.locator('#saved-alternatives').textContent(),/Patate dolci/);await second.close();
 assert.equal(JSON.stringify(backend.payload.overrides.find(r=>r.id===id)),original);
 await page.locator('[data-substitute]').first().click();assert.match(await page.locator('#saved-alternatives').textContent(),/Provata e approvata/);await page.locator('#close-extras').click();
 await page.locator('#start-cooking').click();await page.locator('#read-step').waitFor();await page.locator('#stop-voice').click();await page.locator('#cooking .back').click();
 await page.locator('#nav-all').click();
 const resultIds=()=>page.locator('#extra-results .extra-recipe-title').evaluateAll(as=>as.map(a=>decodeURIComponent(a.hash.split('/')[1])));
 const any=()=>page.getByRole('radio',{name:/Almeno uno degli ingredienti/}),all=()=>page.getByRole('radio',{name:/Tutti gli ingredienti insieme/});
 await page.locator('[data-extra="dinner"]').click();assert.ok(await any().isChecked());
 // The user's actual example: each single ingredient contributes its own recipes.
 await page.locator('#pantry-input').fill('pere, noci, cioccolato');await page.locator('#find-dinner').click();assert.equal(await page.locator('.pantry-chip').count(),3);
 const exactAny=await resultIds();assert.ok(exactAny.length>0&&exactAny.length<seed.length);assert.ok(exactAny.every(id=>seed.find(r=>r.id===id).ingredients.some(i=>/\b(?:per[ae]|noci|cioccolato)\b/i.test(i.name))));
 for(const item of ['pere','noci','cioccolato'])assert.ok(exactAny.some(id=>seed.find(r=>r.id===id).ingredients.some(i=>new RegExp(item==='pere'?'\\bper[ae]\\b':'\\b'+item+'\\b','i').test(i.name))));
 await all().check();assert.equal((await resultIds()).length,0);await any().check();assert.deepEqual((await resultIds()).sort(),exactAny.sort());
 await page.getByRole('button',{name:'Rimuovi noci',exact:true}).click();
 const pearChocolate=await resultIds();assert.ok(pearChocolate.length>0);await all().check();assert.ok((await resultIds()).length<pearChocolate.length);
 await any().check();assert.deepEqual((await resultIds()).sort(),pearChocolate.sort());
 // Use a pair that co-occurs, to confirm the stricter mode is still useful.
 await page.getByRole('button',{name:'Rimuovi pere',exact:true}).click();await page.getByRole('button',{name:'Rimuovi cioccolato',exact:true}).click();
 await page.locator('#pantry-input').fill('patate, funghi');await page.locator('#find-dinner').click();const anyIds=await resultIds();assert.ok(anyIds.length>0&&anyIds.length<seed.length);
 await all().check();let ids=await resultIds();assert.ok(ids.length>0&&ids.length<anyIds.length);assert.ok(ids.every(id=>{const r=seed.find(x=>x.id===id);return r.ingredients.some(i=>/patat/i.test(i.name))&&r.ingredients.some(i=>/fungh/i.test(i.name));}));
 await page.locator('#pantry-input').fill('ingrediente inesistente');await page.locator('#find-dinner').click();assert.equal(await page.locator('.pantry-chip').count(),3);assert.equal((await resultIds()).length,0);
 await any().check();assert.deepEqual((await resultIds()).sort(),anyIds.sort());
 await page.getByRole('button',{name:'Rimuovi ingrediente inesistente',exact:true}).click();
 await page.getByRole('button',{name:'Rimuovi patate',exact:true}).click();
 await page.locator('#extra-time').selectOption('30');ids=await resultIds();assert.ok(ids.length>0);assert.ok(ids.every(id=>seed.find(r=>r.id===id).ingredients.some(i=>/fungh/i.test(i.name))));
 await page.locator('#excluded-input').fill('funghi');await page.locator('#excluded-add').click();assert.equal((await resultIds()).length,0);await page.getByRole('button',{name:'Rimuovi funghi',exact:true}).last().click();
 assert.equal(await page.locator('#extras-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 await page.locator('#close-extras').click();
 await page.locator('[data-extra="menu"]').click();await page.locator('#generate-menu').click();assert.ok(await page.locator('.generated-course .extra-recipe').count()>1);await page.locator('#save-generated').click();await page.locator('#workspace .planner-entry').first().waitFor();
 await page.locator('#nav-all').click();await page.locator('[data-extra="stats"]').click();assert.match(await page.locator('#extras-body').textContent(),/1 volta/);await page.locator('#close-extras').click();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('ricettario-activity-v1')).pending.length===0);
 assert.equal(events.filter(e=>e.kind==='cook').length,1);assert.equal(events.filter(e=>e.kind==='alternative_set').length,3);assert.equal(events.filter(e=>e.kind==='alternative_remove').length,1);assert.deepEqual(errors,[]);
 await page.screenshot({path:'/tmp/ricettario-v36-mobile.png',fullPage:false});
 console.log('Mobile: independent votes, favorites, stats, pantry, dinner, menu, substitutions, cooking controls, sync OK');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
