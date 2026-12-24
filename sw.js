const VERSION = '38';
const CACHE = 'boccia-ricettario-v'+VERSION;
const scope = new URL(self.registration.scope);
const url = path => new URL(path,scope).href;
const INDEX = url('index.html?v='+VERSION);
const SHELL = [
  'index.html?v='+VERSION,'styles.css?v='+VERSION,'catalog-cache.js?v='+VERSION,'planner.js?v='+VERSION,'app.js?v='+VERSION,'timer-alarm.js?v='+VERSION,'workspace.js?v='+VERSION,'sync-core.js?v='+VERSION,'sync-config.js?v='+VERSION,'sync.js?v='+VERSION,'importer-core.js?v='+VERSION,'recipe-import.js?v='+VERSION,'intelligence-core.js?v='+VERSION,'activity.js?v='+VERSION,'pantry-core.js?v='+VERSION,'pantry.js?v='+VERSION,'extras.js?v='+VERSION,
  'manifest.webmanifest?v='+VERSION,'manifest.webmanifest','assets/millefoglie.webp','assets/tartufini-nocciolata.webp','assets/olive-croccanti.webp','assets/zucchine-ripiene.webp','assets/polpette-glassate.webp','assets/gnocchi-funghi-pomodori-secchi-noci.webp','assets/strudel-patate-funghi.webp',
  'assets/pasta-pere-noci-philadelphia.webp',
  'assets/risotto-zafferano-zucchine-limone.webp',
  'assets/cavolfiore-teriyaki.webp',
  'assets/burger-ceci-cipolla-caramellata.webp',
  'assets/tacos-lenticchie-avocado.webp',
  'assets/curry-ceci-spinaci-cocco.webp',
  'assets/fagottini-spinaci-philadelphia.webp',
  'assets/frittelle-zucchine-ceci.webp',
  'assets/tartellette-cipolla-caramellata.webp',
  'assets/sfogliatine-pere-nocciolata.webp',
  'assets/mousse-fondente-arancia.webp',
  'assets/crocchette-patate-pomodori-secchi.webp','assets/risotto-zucca-porri-nocciole.webp',
  'assets/pasta-pistacchi-pomodori-secchi.webp',
  'assets/lasagne-ragu-lenticchie.webp',
  'assets/pasta-cipolle-caramellate.webp',
  'assets/gnocchi-zafferano-limone-mandorle.webp',
  'assets/parmigiana-melanzane-vegana.webp',
  'assets/tofu-arancia-sesamo.webp',
  'assets/crepes-spinaci-crema-vegetale.webp',
  'assets/wellington-lenticchie-funghi.webp',
  'assets/arancini-zafferano-mozzarella.webp',
  'assets/crostini-pere-ricotta-balsamico.webp',
  'assets/fiori-zucca-fritti-ripieni.webp',
  'assets/tortino-nocciolata-dark.webp',
  'assets/cheesecake-lotus-vegana.webp',
  'assets/tiramisu-vegano-caffe.webp',
  'assets/porridge-letizia.webp',
  'assets/gnocchi-ripieni-funghi.webp',
  'assets/funghi-ostrica-coreana.webp',
  'assets/crocchette-porri-patate.webp',
  'assets/cannelloni-zucca-ricotta.webp',
  'assets/cestini-fillo-patate-dolci.webp',
  'assets/paccheri-datterini-stracciatella.webp',
  'assets/riso-croccante-avocado-tofu.webp',
  'assets/medaglioni-polenta-fonduta.webp',
  'assets/cordon-bleu-seitan.webp',
  'assets/bombette-pizza-filanti.webp',
  'assets/mozzarella-vegana-bocconcini.webp',
  'assets/hummus-ceci-tahina.webp',
  'assets/ragu-vegetale-funghi-noci.webp','assets/besciamella-vegana.webp','assets/farinata-ceci.webp','assets/piadine-fatte-in-casa.webp',
  'assets/carbonara-vegana.webp','assets/icon-botanico-192.png','assets/icon-botanico-512.png','assets/icon-botanico-maskable.png'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(path=>new Request(url(path),{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('boccia-ricettario-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const requestUrl=new URL(event.request.url);
  if(event.request.method!=='GET'||requestUrl.origin!==scope.origin||!requestUrl.pathname.startsWith(scope.pathname))return;
  const isAppNavigation=event.request.mode==='navigate'&&(requestUrl.pathname===scope.pathname||requestUrl.pathname===new URL('index.html',scope).pathname);
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const key=isAppNavigation?INDEX:event.request;
    try{
      // Revalidate so ordinary browser caching cannot hide new deployment assets.
      const response=await fetch(key,{cache:'no-cache'});
      if(response.ok){try{await cache.put(key,response.clone());}catch{}}
      if(response.ok||!isAppNavigation)return response;
      return (await cache.match(key))||response;
    }catch{
      return (await cache.match(key))||Response.error();
    }
  })());
});

