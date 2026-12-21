const assert=require('node:assert/strict'),I=require('../intelligence-core.js'),seed=require('./fixture.cjs');
const id='abc',e=(kind,value,seq)=>({kind,value,event_id:String(seq),recipe_id:id});
let m=I.activity([e('boccia',true,1),e('letizia',true,2),e('cook',null,3),e('cook',null,3)],[]);
assert.deepEqual(m.get(id),{tried:true,boccia:true,letizia:true,cooks:1,photos:[],alternatives:[]});
m=I.activity([e('tried',false,4)],[id]);assert.equal(m.get(id).tried,false);
m=I.activity([e('boccia',true,1),e('letizia',true,2),e('tried',false,4),e('cook',null,5)],[]);
assert.equal(m.get(id).tried,true);assert.equal(m.get(id).boccia,false);assert.equal(m.get(id).cooks,1);
m=I.activity([{...e('photo_add',null,1),photo_id:'p'},{...e('photo_remove',null,2),photo_id:'p'}]);assert.equal(m.get(id).photos.length,0);
// Alternative events are independent of cooking history and scoped to the original ingredient.
const key=I.ingredientKey('Panna Vegetale'),alt=(kind,seq,fields={})=>({...e(kind,null,seq),ingredient_key:key,alternative_id:'alt-1',...fields});
const saveAlt=alt('alternative_set',11,{alternative_name:'Crema di anacardi',alternative_quantity:'100 ml',alternative_note:'Buona'});
const editAlt=alt('alternative_set',12,{alternative_name:'Crema di mandorle',alternative_quantity:'80 ml',alternative_note:'Più densa'});
const otherAlt=alt('alternative_set',13,{ingredient_key:I.ingredientKey('Patate'),alternative_id:'alt-2',alternative_name:'Zucca',alternative_quantity:'',alternative_note:''});
const alts=I.activity([saveAlt,saveAlt,editAlt,otherAlt]);assert.equal(alts.get(id).alternatives.length,2);assert.equal(alts.get(id).alternatives[0].name,'Crema di mandorle');assert.equal(alts.get(id).alternatives[0].quantity,'80 ml');assert.equal(alts.get(id).tried,false);
const removed=I.activity([saveAlt,editAlt,otherAlt,alt('alternative_remove',14)]);assert.equal(removed.get(id).alternatives.length,1);assert.equal(removed.get(id).alternatives[0].key,'patate');
assert.equal(I.ingredientKey(' PANNA   vegetale '),key);
const recipe={id:'a',title:'Test',prep:10,cook:2,rest:0,ingredients:[{name:'patate grandi'},{name:'funghi champignon'},{name:'farina di ceci'},{name:'sale'},{name:'paprika (facoltativa)'}],categories:['Primo'],diet:'Vegana',difficulty:'Facile'};
const coverage=I.coverage(recipe,['patata','fungo','ceci']);assert.equal(coverage.have.length,2);assert.equal(coverage.missing.length,1);assert.equal(coverage.missing[0].name,'farina di ceci');
assert.equal(I.suggest([recipe],{time:10}).length,0);assert.equal(I.suggest([recipe],{time:15,category:'Primo',available:['patate']}).length,1);
// Dinner must exclude recipes without the selected ingredients, not just rank them lower.
const noMatch={...recipe,id:'b',title:'Patate e funghi nel titolo, ma non negli ingredienti',ingredients:[{name:'riso'},{name:'sale, pepe e rosmarino'}]};
const oneMatch={...recipe,id:'c',ingredients:[{name:'patate farinose'}]};
const catalog=[recipe,noMatch,oneMatch];
const search=(available,ingredientMatch='all',extra={})=>I.suggest(catalog,{available,ingredientMatch,...extra}).map(x=>x.r.id).sort();
assert.deepEqual(search(['funghi']),['a']);
assert.deepEqual(search(['patate grandi']),['a','c']);
assert.deepEqual(search(['patate','funghi']),['a']);
assert.deepEqual(search(['patate','funghi'],'any'),['a','c']);
assert.deepEqual(search(['ingrediente inesistente']),[]);
assert.deepEqual(search(['patate','ingrediente inesistente']),[]);
assert.deepEqual(search(['paprika']),['a']); // optional ingredient still counts
assert.deepEqual(search(['pepe']),['b']); // combined ingredient row
assert.deepEqual(search(['sale']),['a','b']); // basics still count even when assumed available
assert.deepEqual(search(['ceci']),[]); // flour is not the whole ingredient
assert.deepEqual(search(['farina di ceci']),['a']);
assert.deepEqual(search(['funghi'],'all',{time:5}),[]);
assert.deepEqual(search(['funghi'],'all',{category:'Dolce'}),[]);
assert.deepEqual(search([]),['a','b','c']); // no ingredient filter is valid
const fungus=I.suggest(seed,{available:['funghi'],ingredientMatch:'all'});
assert.ok(fungus.length>0&&fungus.length<seed.length);
assert.ok(fungus.every(x=>x.r.ingredients.some(i=>/fungh/i.test(i.name))));
const ingredientExample=['pere','noci','cioccolato'];const oneAtATime=new Set(ingredientExample.flatMap(i=>I.suggest(seed,{available:[i],ingredientMatch:'any'}).map(x=>x.r.id)));
const anyExample=I.suggest(seed,{available:ingredientExample,ingredientMatch:'any'});
assert.deepEqual(new Set(anyExample.map(x=>x.r.id)),oneAtATime);
assert.ok(anyExample.length>0&&anyExample.length>I.suggest(seed,{available:ingredientExample,ingredientMatch:'all'}).length);
const nutmeg={...recipe,id:'nutmeg',ingredients:[{name:'sale, pepe e noce moscata'}]};
assert.equal(I.suggest([nutmeg],{available:['noci'],ingredientMatch:'any'}).length,0);
assert.equal(I.suggest([nutmeg],{available:['noce moscata'],ingredientMatch:'any'}).length,1);
for(const p of I.presets){const {items}=I.menu(seed,p,{diet:'Vegana'},()=>.5);const chosen=items.filter(x=>x.recipe);assert.equal(new Set(chosen.map(x=>x.recipe.id)).size,chosen.length);assert.ok(chosen.length);for(const x of chosen)assert.ok(I.categories(x.recipe).some(c=>x.course.split(' / ').includes(c)));}
assert.ok(I.alternatives('Philadelphia vegetale').length);assert.ok(I.alternatives('pinoli').every(x=>!x.name.includes('pinoli')));
console.log('Intelligence: activity reducer, pantry, filters, menu and alternatives OK');
