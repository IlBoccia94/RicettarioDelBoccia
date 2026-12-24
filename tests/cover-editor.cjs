const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const code=src.slice(src.indexOf('let importEditorCallback=null,'),src.indexOf("$('close-editor').onclick="));
assert.ok(code.includes('uploadCover'));
const base={id:'recipe-test',title:'Carbonara vegana',description:'Crema e tofu',category:'Primo',categories:['Primo'],diet:'Vegana',difficulty:'Facile',glutenFree:false,servings:2,prep:20,cook:10,rest:0,image:'assets/old.webp',ingredients:[{name:'Tofu',amount:200,unit:'g'}],steps:['Cuoci'],ahead:'',tips:[],createdAt:'2026-01-01'};
const nodes=new Map();
const mk=id=>({id,_value:'',get value(){return this._value},set value(v){this._value=String(v);if(id==='edit-cover-file'&&v==='')this.files=[]},hidden:false,required:false,disabled:false,checked:false,textContent:'',files:[],children:[],listeners:{},addEventListener(n,f){this.listeners[n]=f},removeAttribute(n){delete this[n]},focus(){},showModal(){this.open=true},close(){this.open=false;this.listeners.close?.()},reset(){},replaceChildren(){this.children=[]},querySelector(){return $('submit')}});
function $(id){if(!nodes.has(id))nodes.set(id,mk(id));return nodes.get(id);}
const state={overrides:[base],removed:[],checks:{}};
const file={size:1280},cover='https://test.supabase.co/storage/v1/object/public/ricettario-photos/recipe-test/cover-test.jpg';
let uploadFail=true,uploads=0,saves=0;
const ctx=vm.createContext({$,state,editingId:null,selectedId:null,URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},navigator:{onLine:true},crypto,location:{hash:''},window:{Activity:{uploadCover:async (id,f,c)=>{uploads++;assert.equal(id,base.id);assert.equal(f,file);assert.equal(c,'test-code-1234567');if(uploadFail)throw Error('Codice non valido.');return cover;}}},CATEGORIES:['Primo'],tools:{categories:r=>r.categories},checkboxes(){},choices:()=>['Primo'],addIngredient(i){$('ingredient-editor').children.push({querySelectorAll:()=>[{value:String(i.amount??'')},{value:''},{value:i.unit},{value:i.name}]})},recipes:()=>state.overrides,isRecipe:r=>!!r.title&&!!r.steps.length,imageSource:r=>/^assets\/|^https:\/\//.test(r.image)?r.image:'',save(){saves++;return true},openRoute(){},toast(){}});
vm.runInContext(code,ctx);
const open=()=>vm.runInContext('openEditor(state.overrides[0])',ctx),submit=()=> $('recipe-form').onsubmit({preventDefault(){}});
(async()=>{
 open();assert.equal($('edit-cover-preview').src,base.image);assert.equal($('edit-cover-code-field').hidden,true);
 $('edit-cover-file').files=[file];$('edit-cover-file').onchange();assert.equal($('edit-cover-preview').src,'blob:test');assert.equal($('edit-cover-code-field').hidden,false);$('edit-cover-code').value='test-code-1234567';
 await submit();assert.equal(uploads,1);assert.equal(saves,0);assert.equal(state.overrides[0].image,base.image);assert.equal($('editor').open,true);assert.equal($('form-error').textContent,'Codice non valido.');
 uploadFail=false;await submit();assert.equal(saves,1);assert.equal(state.overrides[0].image,cover);assert.equal($('editor').open,false);
 $('edit-cover-file').files=[];open();$('edit-cover-remove').onclick();assert.equal($('edit-image').value,'');await submit();assert.equal(saves,2);assert.equal(state.overrides[0].image,'');
 console.log('PASS: image preview, error preserves original, save stores uploaded cover, cover removal');
})().catch(err=>{console.error(err);process.exit(1)});
