const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),read=name=>fs.readFileSync(path.join(root,name),'utf8');
const ctx={window:{},localStorage:{getItem:()=>null},Intl,console};vm.createContext(ctx);
vm.runInContext(read('recipes.js'),ctx);
vm.runInContext(read('app.js').split("fillSelect('category'")[0],ctx);
const evaluate=source=>vm.runInContext(source,ctx);
assert(evaluate('seed.every(isRecipe)'));
assert.equal(evaluate('seed.length'),35);
assert.equal(evaluate("recipes().filter(r=>matchesDiet(r,'Senza glutine')).length"),9);
assert.equal(evaluate("recipes().filter(r=>matchesDiet(r,'Vegana')).length"),35);
assert.equal(evaluate("recipes().filter(r=>matchesDiet(r,'Senza glutine')&&r.category==='Primo').length"),2);
assert.equal(evaluate("recipes().filter(r=>matchesSearch(r,'senza glutine')).length"),9);
assert(evaluate("DIET_FILTERS.includes('Senza glutine')&&!DIETS.includes('Senza glutine')"));
assert(evaluate("!matchesDiet(seed.find(r=>r.id==='tartufini-vegani-nocciolata-dark'),'Senza glutine')"));
assert(evaluate("!isRecipe({...seed[0],glutenFree:'sì'})"));
assert(evaluate("isRecipe({...seed[0],glutenFree:false})"));
assert.equal(evaluate("recipes().filter(r=>r.category==='Colazione').length"),1);
assert(evaluate("recipes().some(r=>r.id==='porridge-letizia-nocciolata'&&r.category==='Colazione'&&r.diet==='Vegana'&&matchesSearch(r,'porridge letizia')&&!matchesDiet(r,'Senza glutine'))"));
assert(evaluate("recipes().some(r=>r.id==='olive-croccanti-panatura-vegana'&&r.category==='Snack')"));
const before={window:{}};vm.createContext(before);
if(process.env.LEGACY_SEED){
 vm.runInContext(fs.readFileSync(process.env.LEGACY_SEED,'utf8'),before);
 const original=JSON.stringify(before.window.RECIPE_SEED);
 evaluate("state.overrides="+original);
 assert.equal(evaluate("recipes().filter(r=>matchesDiet(r,'Senza glutine')).length"),9);
 assert(evaluate("recipes().find(r=>r.id==='tacos-lenticchie-avocado').ingredients[0].name.includes('mais')"));
 assert(evaluate("state.overrides.find(r=>r.id==='tacos-lenticchie-avocado').ingredients[0].name==='tortillas piccole vegane'"));
 evaluate("state.overrides.find(r=>r.id==='tacos-lenticchie-avocado').ingredients[0].name='tortillas di frumento'");
 assert(!evaluate("matchesDiet(recipes().find(r=>r.id==='tacos-lenticchie-avocado'),'Senza glutine')"));
 assert.equal(evaluate("recipes().find(r=>r.id==='tacos-lenticchie-avocado').ingredients[0].name"),'tortillas di frumento');
}
evaluate("state.overrides=[]");
const rs=JSON.parse(evaluate('JSON.stringify(seed)'));
for(const r of rs){assert(fs.existsSync(path.join(root,r.image))); assert(read('sw.js').includes(r.image));}
const html=read('index.html'); assert(html.includes('id="edit-gluten-free"')); assert(html.includes('recipes.js?v=15')); assert(read('sw.js').includes("VERSION = '15'"));
console.log('PASS: schema, 35 ricette, 9 senza glutine, filtro e ricerca, categorie, compatibilità legacy, asset e cache.');
