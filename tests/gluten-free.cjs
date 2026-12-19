const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),read=name=>fs.readFileSync(path.join(root,name),'utf8');
const ctx={window:{},localStorage:{getItem:()=>null},Intl,console};vm.createContext(ctx);
vm.runInContext(read('recipes.js'),ctx);
vm.runInContext(read('app.js').split("fillSelect('category'")[0],ctx);
const evaluate=source=>vm.runInContext(source,ctx);
assert(evaluate('seed.every(isRecipe)'));
assert.equal(evaluate('seed.length'),47);
assert.equal(evaluate("recipes().filter(r=>matchesDiet(r,'Senza glutine')).length"),13);
assert.equal(evaluate("recipes().filter(r=>matchesDiet(r,'Vegana')).length"),47);
assert.equal(evaluate("recipes().filter(r=>matchesDiet(r,'Senza glutine')&&r.category==='Primo').length"),2);
assert.equal(evaluate("recipes().filter(r=>matchesSearch(r,'senza glutine')).length"),13);
assert(evaluate("DIET_FILTERS.includes('Senza glutine')&&!DIETS.includes('Senza glutine')"));
assert(evaluate("!matchesDiet(seed.find(r=>r.id==='tartufini-vegani-nocciolata-dark'),'Senza glutine')"));
assert(evaluate("!isRecipe({...seed[0],glutenFree:'sì'})"));
assert(evaluate("isRecipe({...seed[0],glutenFree:false})"));
assert.equal(evaluate("recipes().filter(r=>r.category==='Colazione').length"),1);
assert(evaluate("recipes().some(r=>r.id==='porridge-letizia-nocciolata'&&r.category==='Colazione'&&r.diet==='Vegana'&&matchesSearch(r,'porridge letizia')&&!matchesDiet(r,'Senza glutine'))"));
assert(evaluate("recipes().some(r=>r.id==='olive-croccanti-panatura-vegana'&&r.category==='Snack')"));
assert(evaluate("recipes().some(r=>r.id==='gnocchi-ripieni-funghi'&&r.category==='Primo'&&r.difficulty==='Media'&&r.diet==='Vegana')"));
assert(evaluate("recipes().some(r=>r.id==='funghi-ostrica-coreana'&&r.category==='Secondo'&&r.difficulty==='Media'&&r.diet==='Vegana')"));
assert(evaluate("recipes().some(r=>r.id==='crocchette-porri-patate'&&r.category==='Secondo'&&r.difficulty==='Media'&&r.diet==='Vegana')"));
assert(evaluate("recipes().some(r=>r.id==='cannelloni-zucca-ricotta'&&r.category==='Primo'&&r.difficulty==='Media'&&r.diet==='Vegana')"));
assert(evaluate("recipes().some(r=>r.id==='cestini-fillo-patate-dolci'&&r.category==='Antipasto'&&r.difficulty==='Facile'&&r.diet==='Vegana'&&r.glutenFree===false)"));
assert(evaluate("recipes().some(r=>r.id==='paccheri-datterini-stracciatella'&&r.category==='Primo'&&r.difficulty==='Facile'&&r.diet==='Vegana'&&r.glutenFree===false)"));
assert(evaluate("recipes().some(r=>r.id==='riso-croccante-avocado-tofu'&&r.category==='Antipasto'&&r.difficulty==='Media'&&r.diet==='Vegana'&&r.glutenFree===true)"));
assert(evaluate("recipes().some(r=>r.id==='medaglioni-polenta-fonduta'&&r.category==='Antipasto'&&r.difficulty==='Media'&&r.diet==='Vegana'&&r.glutenFree===true)"));
assert(evaluate("recipes().some(r=>r.id==='cordon-bleu-seitan'&&r.category==='Secondo'&&r.difficulty==='Media'&&r.diet==='Vegana'&&r.glutenFree===false)"));
assert(evaluate("recipes().some(r=>r.id==='bombette-pizza-filanti'&&r.category==='Antipasto'&&r.difficulty==='Facile'&&r.diet==='Vegana'&&r.glutenFree===false)"));
assert(evaluate("recipes().some(r=>r.id==='mozzarella-vegana-bocconcini'&&r.category==='Altro'&&r.difficulty==='Media'&&r.diet==='Vegana'&&r.glutenFree===true)"));
assert(evaluate("recipes().some(r=>r.id==='hummus-ceci-tahina'&&r.category==='Antipasto'&&r.difficulty==='Facile'&&r.diet==='Vegana'&&r.glutenFree===true)"));
// Simula un dispositivo con il backup importato prima del cambio di categoria.
const olive=JSON.parse(evaluate("JSON.stringify(seed.find(r=>r.id==='olive-croccanti-panatura-vegana'))"));
const oldOlive={...olive,category:'Antipasto',description:'Nota personalizzata'};
const other=JSON.parse(evaluate('JSON.stringify(seed[0])'));
const legacy={overrides:[oldOlive,other],removed:['tartufini-vegani-nocciolata-dark'],favorites:[olive.id],checks:{[olive.id]:{ingredients:[0],steps:[1]}}};
function launchWithStorage(initial){
 let raw=JSON.stringify(initial);
 const local={window:{},localStorage:{getItem:()=>raw,setItem:(key,value)=>{raw=value;}},Intl,console};vm.createContext(local);
 vm.runInContext(read('recipes.js'),local);
 vm.runInContext(read('app.js').split("fillSelect('category'")[0],local);
 return {evaluate:source=>vm.runInContext(source,local),stored:()=>JSON.parse(raw)};
}
const migrated=launchWithStorage(legacy),saved=migrated.stored();
assert.equal(migrated.evaluate("recipes().find(r=>r.id==='olive-croccanti-panatura-vegana').category"),'Snack');
assert.equal(saved.catalogMigration,1);
assert.deepEqual(saved.overrides,[{...oldOlive,category:'Snack'},other]);
assert.deepEqual(saved.removed,legacy.removed);assert.deepEqual(saved.favorites,legacy.favorites);assert.deepEqual(saved.checks,legacy.checks);
const updatedAgain=launchWithStorage({...saved,overrides:[oldOlive,other]});
assert.equal(updatedAgain.evaluate("recipes().find(r=>r.id==='olive-croccanti-panatura-vegana').category"),'Antipasto');
assert.equal(migrated.evaluate("migrateCatalogRecipes([{id:'olive-croccanti-panatura-vegana',category:'Antipasto'}],undefined)[0].category"),'Snack');
assert.equal(migrated.evaluate("migrateCatalogRecipes([{id:'olive-croccanti-panatura-vegana',category:'Antipasto'}],1)[0].category"),'Antipasto');
const before={window:{}};vm.createContext(before);
if(process.env.LEGACY_SEED){
 vm.runInContext(fs.readFileSync(process.env.LEGACY_SEED,'utf8'),before);
 const original=JSON.stringify(before.window.RECIPE_SEED);
 evaluate("state.overrides="+original);
 assert.equal(evaluate("recipes().filter(r=>matchesDiet(r,'Senza glutine')).length"),13);
 assert(evaluate("recipes().find(r=>r.id==='tacos-lenticchie-avocado').ingredients[0].name.includes('mais')"));
 assert(evaluate("state.overrides.find(r=>r.id==='tacos-lenticchie-avocado').ingredients[0].name==='tortillas piccole vegane'"));
 evaluate("state.overrides.find(r=>r.id==='tacos-lenticchie-avocado').ingredients[0].name='tortillas di frumento'");
 assert(!evaluate("matchesDiet(recipes().find(r=>r.id==='tacos-lenticchie-avocado'),'Senza glutine')"));
 assert.equal(evaluate("recipes().find(r=>r.id==='tacos-lenticchie-avocado').ingredients[0].name"),'tortillas di frumento');
}
evaluate("state.overrides=[]");
const rs=JSON.parse(evaluate('JSON.stringify(seed)'));
for(const r of rs){assert(fs.existsSync(path.join(root,r.image))); assert(read('sw.js').includes(r.image));}
const html=read('index.html'); assert(html.includes('id="edit-gluten-free"')); assert(html.includes('recipes.js?v=19')); assert(read('sw.js').includes("VERSION = '19'"));
console.log('PASS: schema, 47 ricette, 13 senza glutine, filtro e ricerca, categorie, compatibilità legacy, asset e cache.');
