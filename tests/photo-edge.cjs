const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{stripTypeScriptTypes}=require('node:module');
const env={RICETTARIO_IMPORT_CODE:'test-code-1234567',SUPABASE_URL:'https://test.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'fake-service-role'};
let handler,events=[],stored=new Set(),calls=0;
const fetchMock=async(url,o={})=>{calls++;assert.ok(url.startsWith(env.SUPABASE_URL));assert.equal(o.headers?.apikey,env.SUPABASE_SERVICE_ROLE_KEY);
 if(url.includes('ricettario_recipe_ids'))return Response.json([{id:'pie'}]);
 if(url.includes('ricettario_activity_events')){if(o.method==='POST'){events.push(JSON.parse(o.body));return new Response(null,{status:201});}return Response.json(events.slice(-1));}
 if(url.includes('/storage/v1/object/ricettario-photos/')){if(o.method==='DELETE'){stored.delete(url);return Response.json({});}stored.add(url);return Response.json({});}
 throw Error('Unexpected request');
};
vm.runInNewContext(stripTypeScriptTypes(fs.readFileSync(path.join(__dirname,'../supabase/functions/ricettario-photo/index.ts'),'utf8')),{Deno:{env:{get:k=>env[k]},serve:fn=>handler=fn},Response,Request,URL,TextEncoder,TextDecoder,crypto,Uint8Array,atob,fetch:fetchMock,console});
const id='c291cbe5-4e15-4f71-8efd-1ca1be395ce7',body={action:'upload',recipe_id:'pie',photo_id:id,jpeg:Buffer.from([255,216,255,255,217]).toString('base64'),caption:'Test'};
const req=(code,payload,origin='https://ilboccia94.github.io')=>new Request('https://test.supabase.co',{method:'POST',headers:{origin,'x-import-code':code,'content-type':'application/json'},body:JSON.stringify(payload)});
(async()=>{assert.equal((await handler(req('wrong',body))).status,401);assert.equal(calls,0);assert.equal((await handler(req(env.RICETTARIO_IMPORT_CODE,body,'https://other.example'))).status,403);assert.equal((await handler(req(env.RICETTARIO_IMPORT_CODE,{...body,recipe_id:'../other'}))).status,400);assert.equal(calls,0);assert.equal((await handler(req(env.RICETTARIO_IMPORT_CODE,body))).status,200);assert.equal(events[0].kind,'photo_add');assert.equal(stored.size,1);assert.equal((await handler(req(env.RICETTARIO_IMPORT_CODE,body))).status,200);assert.equal(events.length,1);assert.equal((await handler(req(env.RICETTARIO_IMPORT_CODE,{...body,action:'remove'}))).status,200);assert.equal(events[1].kind,'photo_remove');assert.equal(stored.size,0);console.log('Photo edge: code, origin, restricted path, upload, idempotent retry, deletion OK');})().catch(e=>{console.error(e);process.exit(1);});
