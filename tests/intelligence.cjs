const assert=require('node:assert/strict'),I=require('../intelligence-core.js'),seed=require('./fixture.cjs');
const id='abc',e=(kind,value,seq)=>({kind,value,event_id:String(seq),recipe_id:id});
let m=I.activity([e('boccia',true,1),e('letizia',true,2),e('cook',null,3),e('cook',null,3)],[]);
assert.deepEqual(m.get(id),{tried:true,boccia:true,letizia:true,cooks:1,photos:[]});
m=I.activity([e('tried',false,4)],[id]);assert.equal(m.get(id).tried,false);
m=I.activity([e('boccia',true,1),e('letizia',true,2),e('tried',false,4),e('cook',null,5)],[]);
assert.equal(m.get(id).tried,true);assert.equal(m.get(id).boccia,false);assert.equal(m.get(id).cooks,1);
m=I.activity([{...e('photo_add',null,1),photo_id:'p'},{...e('photo_remove',null,2),photo_id:'p'}]);assert.equal(m.get(id).photos.length,0);
const recipe={id:'a',title:'Test',prep:10,cook:2,rest:0,ingredients:[{name:'patate grandi'},{name:'funghi champignon'},{name:'farina di ceci'},{name:'sale'},{name:'paprika (facoltativa)'}],categories:['Primo'],diet:'Vegana',difficulty:'Facile'};
const coverage=I.coverage(recipe,['patata','fungo','ceci']);assert.equal(coverage.have.length,2);assert.equal(coverage.missing.length,1);assert.equal(coverage.missing[0].name,'farina di ceci');
assert.equal(I.suggest([recipe],{time:10}).length,0);assert.equal(I.suggest([recipe],{time:15,category:'Primo',available:['patate']}).length,1);
for(const p of I.presets){const {items}=I.menu(seed,p,{diet:'Vegana'},()=>.5);const chosen=items.filter(x=>x.recipe);assert.equal(new Set(chosen.map(x=>x.recipe.id)).size,chosen.length);assert.ok(chosen.length);for(const x of chosen)assert.ok(I.categories(x.recipe).some(c=>x.course.split(' / ').includes(c)));}
assert.ok(I.alternatives('Philadelphia vegetale').length);assert.ok(I.alternatives('pinoli').every(x=>!x.name.includes('pinoli')));
console.log('Intelligence: activity reducer, pantry, filters, menu and alternatives OK');
