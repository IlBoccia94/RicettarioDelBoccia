const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f));
const manifest=JSON.parse(read('manifest.webmanifest'));
assert.equal(manifest.id,'./');
assert.equal(manifest.name,'Il Ricettario delle Palline');
assert.equal(manifest.icons.length,3);
for(const icon of manifest.icons){
 assert.match(icon.src,/^assets\/icon-botanico-/);
 const png=read(icon.src);assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(png.readUInt32BE(16)+'x'+png.readUInt32BE(20),icon.sizes);
 assert.ok(read('sw.js').toString().includes(icon.src),icon.src+' missing offline precache');
}
assert.ok(manifest.icons.some(i=>i.purpose==='maskable'&&i.sizes==='512x512'));
const html=read('index.html').toString();
assert.match(html,/<img class="logo" src="assets\/icon-botanico-192\.png"/);
assert.match(html,/<link rel="icon" href="assets\/icon-botanico-192\.png">/);
assert.match(html,/<link rel="apple-touch-icon" href="assets\/icon-botanico-192\.png">/);
assert.match(html,/<link rel="manifest" href="manifest\.webmanifest\?v=38">/);
console.log('PASS: new app icon, favicon, header, Android maskable and offline precache');

