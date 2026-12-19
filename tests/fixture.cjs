// The fixture is a frozen SQL migration input, never a production JavaScript catalog.
const fs=require('node:fs'),path=require('node:path');
module.exports=JSON.parse(fs.readFileSync(path.join(__dirname,'../supabase/ricettario-cutover.sql'),'utf8').split('$seed$')[1]);
