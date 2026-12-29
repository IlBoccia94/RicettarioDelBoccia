const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),{stripTypeScriptTypes}=require('node:module');
const core=require('../importer-core');
const id='abcdefghijk';
const instagramShared='https://www.instagram.com/share/RBVwWK3cp/';
assert.equal(core.socialLink('https://www.instagram.com/share/RBVwWK3cp').url,instagramShared);
assert.equal(core.socialLink('https://www.instagram.com/share/reel/RBVwWK3cp/?igsh=abc').url,'https://www.instagram.com/share/reel/RBVwWK3cp/');
assert.equal(core.socialLink('https://instagram.com/share/p/RBVwWK3cp?utm_source=abc').url,'https://www.instagram.com/share/p/RBVwWK3cp/');
assert.equal(core.socialLink('https://www.instagram.com/share/').url,'');
assert.deepEqual(core.socialLink('https://www.youtube.com/shorts/'+id+'?si=tracking'),{platform:'YouTube',url:'https://www.youtube.com/watch?v='+id,video:true});
assert.equal(core.socialLink('https://youtu.be/'+id).url,'https://www.youtube.com/watch?v='+id);
assert.equal(core.socialLink('https://www.instagram.com/reel/C0abc/?igsh=abc').url,'https://www.instagram.com/reel/C0abc/');
assert.equal(core.socialLink('https://vm.tiktok.com/ZABC/?x=1').url,'https://vm.tiktok.com/ZABC/');
assert.equal(core.socialLink('https://www.tiktok.com/@chef/video/1234?x=1').url,'https://www.tiktok.com/@chef/video/1234');
assert.equal(core.socialLink('https://instagram.com.evil.example/reel/abc/'),null);
assert.equal(core.socialLink('https://www.youtube.com/playlist?list=abc').url,'');
assert.equal(core.sharedInput('?share_title=Instagram&share_text=https%3A%2F%2Fwww.instagram.com%2Freel%2Fabc%2F').text,'');
assert.equal(core.sharedInput('?share_text=Ingredienti%0A100g+ceci').text,'Ingredienti\n100g ceci');
assert.equal(core.sharedInput('?share_url=javascript:alert(1)').url,'');
assert.equal(core.sharedInput('?refresh=123'),null);
let handler, payload, calls=0;
const env={RICETTARIO_IMPORT_CODE:'secret-for-tests-123',RICETTARIO_GEMINI_API_KEY:'fake'};
const context={Deno:{env:{get:k=>env[k]},serve:fn=>handler=fn},Response,Request,URL,TextEncoder,TextDecoder,AbortSignal,crypto,atob,console,fetch:async(url,opts)=>{
 calls++;payload=JSON.parse(opts.body);
 assert.ok(String(url).startsWith('https://generativelanguage.googleapis.com/'));
 return new Response(JSON.stringify({steps:[{type:'model_output',content:[{type:'text',text:JSON.stringify({recipes:[{title:'Test',ingredients:['100 g ceci'],steps:['Cuoci']}]})}]}]}));
}};
vm.runInNewContext(stripTypeScriptTypes(fs.readFileSync(require('path').join(__dirname,'../supabase/functions/ricettario-import/index.ts'),'utf8')),context);
const req=body=>new Request('https://example.test',{method:'POST',headers:{origin:'https://ilboccia94.github.io','x-import-code':env.RICETTARIO_IMPORT_CODE},body:JSON.stringify(body)});
(async()=>{
 let r=await handler(req({mode:'youtube',url:'https://www.youtube.com/watch?v='+id}));assert.equal(r.status,200);assert.equal(payload.input[1].type,'video');assert.equal(payload.input[1].uri,'https://www.youtube.com/watch?v='+id);assert.equal(payload.tools,undefined);
 r=await handler(req({mode:'youtube',url:'https://evil.example/watch?v='+id}));assert.equal(r.status,422);assert.equal(calls,1);
 const data=Buffer.from([0,0,0,24,102,116,121,112,105,115,111,109,0,0,0,0,0,0,0,0,0,0,0,0]).toString('base64');
 r=await handler(req({mode:'media',files:[{mime:'video/mp4',data}]}));assert.equal(r.status,200);assert.equal(payload.input[1].type,'video');
 r=await handler(req({mode:'media',files:[{mime:'video/mp4',data:'JVBERi0='}]}));assert.equal(r.status,400);
 r=await handler(req({mode:'url',url:'https://www.instagram.com/reel/abc/'}));assert.equal(r.status,422);assert.ok(payload.tools[0].urlContext);
 // Separate runtime: test public share redirects, block login/external redirects,
 // and ensure only canonical public links go to Gemini.
 let shareHandler,redirectTo='/reel/DhN8bP0q4tQ/?igsh=tracking',shareStatus=302,googleRequests=0,instagramRequests=0;
 vm.runInNewContext(stripTypeScriptTypes(fs.readFileSync(require('path').join(__dirname,'../supabase/functions/ricettario-import/index.ts'),'utf8')),{...context,Deno:{env:{get:k=>env[k]},serve:fn=>shareHandler=fn},fetch:async(url,opts)=>{
  if(String(url).startsWith('https://www.instagram.com/')){
   instagramRequests++;assert.equal(opts.redirect,'manual');assert.equal(opts.method,'GET');assert.ok(!opts.headers.Cookie);
   return new Response(null,{status:shareStatus,headers:redirectTo?{location:redirectTo}:{}});
  }
  googleRequests++;assert.ok(String(url).startsWith('https://generativelanguage.googleapis.com/'));payload=JSON.parse(opts.body);
  if(String(url).endsWith(':generateContent')){
   assert.ok(payload.tools[0].urlContext);assert.equal(payload.generationConfig.responseMimeType,undefined);
   const target=payload.contents[0].parts[0].text.match(/https:\/\/www.instagram.com[^\s]+/)[0];
   return new Response(JSON.stringify({candidates:[{urlContextMetadata:{urlMetadata:[{retrievedUrl:target,urlRetrievalStatus:'URL_RETRIEVAL_STATUS_SUCCESS'}]},content:{parts:[{text:'Farinata test; 100 g ceci; cuoci.'}]},finishReason:'STOP'}]}));
  }
  assert.equal(payload.tools,undefined);assert.ok(payload.input.includes('100 g ceci'));
  return new Response(JSON.stringify({steps:[{type:'model_output',content:[{type:'text',text:JSON.stringify({recipes:[{title:'Test',ingredients:['100 g ceci'],steps:['Cuoci']}]})}]}]}));
 }});
 r=await shareHandler(req({mode:'url',url:instagramShared}));assert.equal(r.status,200);assert.equal((await r.json()).source,'https://www.instagram.com/reel/DhN8bP0q4tQ/');assert.ok(payload.input.includes('Farinata test'));
 redirectTo='https://evil.example/';r=await shareHandler(req({mode:'url',url:instagramShared}));assert.equal(r.status,422);assert.equal(googleRequests,2);
 redirectTo='/accounts/login/';r=await shareHandler(req({mode:'url',url:instagramShared}));assert.equal(r.status,422);assert.equal(googleRequests,2);
 shareStatus=403;redirectTo='';r=await shareHandler(req({mode:'url',url:instagramShared}));assert.equal(r.status,422);assert.equal(googleRequests,2);
 shareStatus=200;r=await shareHandler(req({mode:'url',url:instagramShared}));assert.equal(r.status,200);assert.equal((await r.json()).source,instagramShared);assert.equal(googleRequests,4);
 shareStatus=302;redirectTo='/share/RBVwWK3cp/';r=await shareHandler(req({mode:'url',url:instagramShared}));assert.equal(r.status,422);assert.equal(googleRequests,4);assert.equal(instagramRequests,6);
 let diagnosticHandler,diagnostic='error',structuredCalls=0;
 const actual='https://www.instagram.com/reel/DhN8bP0q4tQ/';
 vm.runInNewContext(stripTypeScriptTypes(fs.readFileSync(require('path').join(__dirname,'../supabase/functions/ricettario-import/index.ts'),'utf8')),{...context,Deno:{env:{get:k=>env[k]},serve:fn=>diagnosticHandler=fn},fetch:async(url,opts)=>{
  if(String(url).endsWith(':generateContent')){
   const candidate={urlContextMetadata:{urlMetadata:[{retrievedUrl:diagnostic==='wrong'?'https://www.instagram.com/reel/other/':actual,urlRetrievalStatus:diagnostic==='error'?'URL_RETRIEVAL_STATUS_ERROR':'URL_RETRIEVAL_STATUS_SUCCESS'}]},content:{parts:[{text:diagnostic==='empty'?'NESSUNA_RICETTA':'100 g ceci; Cuoci.'}]},finishReason:'STOP'};
   if(diagnostic==='missing')delete candidate.urlContextMetadata;
   if(diagnostic==='quota')return new Response(null,{status:429});
   return new Response(JSON.stringify({candidates:[candidate]}));
  }
  structuredCalls++;return new Response(JSON.stringify({steps:[{type:'model_output',content:[{type:'text',text:JSON.stringify({recipes:[{title:'Test',ingredients:['100 g ceci'],steps:['Cuoci']}]})}]}]}));
 }});
 for(const mode of ['error','wrong','missing','empty','quota','success']){
  diagnostic=mode;r=await diagnosticHandler(req({mode:'url',url:actual}));assert.equal(r.status,mode==='success'?200:mode==='quota'?429:422);
  if(mode==='error')assert.match((await r.json()).error,/lettura URL fallita/);
 }
 assert.equal(structuredCalls,1);
 console.log('Social: riconoscimento, share, YouTube video, MIME, fallback URL non confermato OK');
})().catch(err=>{console.error(err);process.exit(1);});
