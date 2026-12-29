const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const core=require('../importer-core'),html=fs.readFileSync(require('path').join(__dirname,'../index.html'),'utf8'),js=fs.readFileSync(require('path').join(__dirname,'../recipe-import.js'),'utf8');
function launch(search=''){
 const ids=new Map(),tabs=['pdf','photo','url','video','text'].map(m=>({dataset:{importMode:m},setAttribute(){}}));
 function node(){return {hidden:false,value:'',checked:false,files:[],open:false,textContent:'',disabled:false,children:[],addEventListener(e,fn){this[e]=fn;},replaceChildren(){this.children=[];},append(x){this.children.push(x);},scrollIntoView(){},querySelector(){return node();},showModal(){this.open=true;},close(){this.open=false;}};}
 for(const match of html.matchAll(/\bid="([^"]+)"/g))ids.set(match[1],node());
 const el=id=>{assert.ok(ids.has(id),'Unknown element '+id);return ids.get(id);},modal=el('recipe-importer');
 modal.querySelectorAll=sel=>sel==='[data-import-mode]'?tabs:[...tabs,...sel.split(',').filter(s=>s.startsWith('#')).map(s=>el(s.slice(1)))];
 let requests=[],fail=false,cleaned='';
 const ctx={window:{RecipeImportCore:core,RICETTARIO_SYNC_CONFIG:{url:'https://example.test',publishableKey:'public'}},document:{getElementById:el,createElement:node},navigator:{onLine:true},location:{search,href:'https://example.test/'+search},history:{replaceState(a,b,c){cleaned=c;}},state:{catalogReady:true},recipes:()=>[],toast(){},safeText:String,confirm:()=>true,AbortSignal,AbortController,URL,FileReader:class{readAsDataURL(blob){this.result='data:video/mp4;base64,test';this.onload();}},fetch:async(url,opts)=>{requests.push(JSON.parse(opts.body));return {ok:!fail,json:async()=>fail?{error:'Video non disponibile'}:{recipes:[{title:'Ricetta test',ingredients:['100 g ceci'],steps:['Cuoci']}]}};}};
 vm.runInNewContext(js,ctx);return {el,modal,tabs,requests,setFail:()=>{fail=true;},cleaned:()=>cleaned};
}
(async()=>{
 const a=launch();a.el('import-recipes').onclick();a.tabs[2].onclick();a.el('import-url').value='https://www.instagram.com/reel/abc/';a.el('import-url').input();assert.equal(a.el('import-social').hidden,false);
 await a.el('analyze-import').onclick();assert.match(a.el('import-error').textContent,/Attiva Gemini/);assert.equal(a.requests.length,0);
 a.el('import-social-text').value='Farinata\nIngredienti\n100 g ceci\nProcedimento\nCuoci.';await a.el('analyze-import').onclick();assert.equal(a.el('import-results').children.length,1);assert.match(a.el('import-results').children[0].innerHTML,/Fonte: https:\/\/www.instagram.com\/reel\/abc\//);assert.equal(a.el('save-import').disabled,true);
 const b=launch();b.tabs[2].onclick();b.el('import-url').value='https://youtu.be/abcdefghijk';b.el('import-url').input();b.el('import-ai').checked=true;b.el('import-code').value='test-code-123456';await b.el('analyze-import').onclick();assert.equal(b.requests[0].mode,'youtube');assert.equal(b.el('import-results').children.length,1);
 b.setFail();await b.el('analyze-import').onclick();assert.match(b.el('import-error').textContent,/Incolla la descrizione/);b.el('import-social-video').onclick();assert.equal(b.el('import-video-panel').hidden,false);assert.match(b.el('import-video-source').textContent,/youtube.com/);
 const c=launch('?share_text='+encodeURIComponent('https://vm.tiktok.com/ABC/'));assert.ok(c.modal.open);assert.equal(c.el('import-url').value,'https://vm.tiktok.com/ABC/');assert.equal(c.requests.length,0);assert.equal(c.cleaned(),'https://example.test/');
 const d=launch();d.tabs[3].onclick();d.el('import-video').files=[{name:'video.mp4',type:'video/mp4',size:256}];d.el('import-ai').checked=true;d.el('import-code').value='test-code-123456';await d.el('analyze-import').onclick();assert.equal(d.requests[0].files[0].mime,'video/mp4');assert.equal(d.el('import-results').children.length,1);
 const e=launch();e.tabs[4].onclick();e.el('import-text-file').files=[{name:'ricetta.txt',type:'text/plain',size:100,text:async()=> 'Pasta test\nIngredienti\n100 g pasta\nProcedimento\nCuoci.'}];await e.el('import-text-file').onchange();await e.el('analyze-import').onclick();assert.equal(e.el('import-results').children.length,1);assert.match(e.el('import-results').children[0].innerHTML,/Fonte: ricetta.txt/);
 console.log('UI simulata: link social, testo locale, YouTube, errore e fallback, share target, video diretto e conferma OK');
})().catch(err=>{console.error(err);process.exit(1);});
