# Il Ricettario delle Palline

PWA personale in italiano, con catalogo condiviso, ricerca, filtri multipli, preferiti, menu, lista della spesa, modalità cucina e timer.

## Avvio e pubblicazione

Non serve alcun framework né build. Dalla radice del progetto:

```bash
python3 -m http.server 8080
```

Aprire http://localhost:8080. HTTPS o localhost sono necessari per installare la PWA e usare il service worker. GitHub Pages pubblica il ramo main, cartella root. Per distribuire una modifica all'interfaccia, incrementare la VERSION in sw.js e aggiornare i parametri v in index.html. Per modificare o aggiungere ricette **non occorre più un commit**.

## Dati e sincronizzazione — versione 22

Supabase è l'unica fonte autorevole. L'app non carica più alcun catalogo JavaScript iniziale. Le 47 ricette (incluse le personalizzazioni già sincronizzate), preferiti, menu e lista della spesa sono stati migrati nel progetto Club42-Quiz. Tutte le tabelle sono isolate per prefisso ricettario_:

| Tabella | Contenuto |
|---|---|
| ricettario_recipes | Ricette e metadati, ingredienti, procedimento e consigli JSONB; percorso foto |
| ricettario_recipe_ids | Identità stabili e tombstone per le ricette eliminate |
| ricettario_categories | Tipologie |
| ricettario_recipe_categories | Relazione molti-a-molti ordinata |
| ricettario_favorites | Preferiti |
| ricettario_menus / ricettario_menu_recipes | Menu, ricette ordinate, porzioni |
| ricettario_shopping_entries / ricettario_shopping_manual / ricettario_shopping_checks | Spesa, voci manuali e spunte |
| ricettario_catalog_meta | Revisione incrementale e ultimo aggiornamento |

Le RPC ricettario_get_catalog e ricettario_apply_catalog leggono/scrivono una rappresentazione del catalogo, in SQL con security invoker. La scrittura è atomica con controllo della revisione; le modifiche dirette alle tabelle incrementano la revisione tramite trigger. Il merge a tre vie conserva le modifiche indipendenti e chiede una scelta per quelle incompatibili sulla stessa voce. Polling ogni 10 secondi quando l'app è visibile, oltre a riapertura, ritorno online e salvataggio.

**Offline:** dopo il primo download online, IndexedDB conserva il catalogo completo, la baseline di sincronizzazione, i dati locali e le modifiche ancora da inviare. Un journal locale protegge le scritture prima del commit IndexedDB (o funziona da fallback se IndexedDB non è disponibile). Il service worker conserva HTML, CSS, JS e le 47 immagini originali. Foto esterne potrebbero richiedere rete. Timer e checklist di cucina rimangono personali. Se il browser cancella i propri dati, le modifiche non ancora inviate possono andare perdute; esportare un backup quando necessario.

**Accesso diretto:** per scelta del proprietario, non c'è autenticazione. Chiunque raggiunga l'endpoint del ricettario può leggere e modificare i suoi dati. La chiave nel client è esclusivamente publishable. Non usare dati sensibili. Nessuna autorizzazione o tabella Quiz è stata cambiata.

## Migrazione storica

- supabase/ricettario-shared.sql: schema v21 storico.
- supabase/ricettario-relational.sql: schema relazionale v22.
- supabase/ricettario-cutover.sql: migrazione atomica e verificata delle ricette originali e delle variazioni condivise; contiene il seed congelato solo come materiale di migrazione/backup, non è caricato dall'app. Non rieseguire sul database già migrato.
- ricettario_shared_state è conservata come copia storica in sola lettura per anon. ricettario_legacy_seed permette ai dispositivi v21 di migrare eventuali personalizzazioni locali non ancora condivise. La vecchia chiave localStorage non viene sovrascritta. Aggiornare le installazioni v21 prima di apportare nuove modifiche.

## Funzionamento

Le ricette hanno ID stabili, titoli, più categorie, alimentazione, difficoltà, porzioni, tempi in minuti, foto, ingredienti strutturati, procedimento e note. Gli ingredienti con amount null sono q.b.; amountMax, servingsMax, cookMax e restMax permettono intervalli. glutenFree è una proprietà indipendente. Per celiaci verificare prodotti e contaminazioni.

Le tipologie e i filtri nello stesso gruppo si sommano (OR); fra gruppi si combinano (AND). Senza glutine è un requisito aggiuntivo. La spesa aggrega ingredienti e unità compatibili. I menu calcolano l'orario indicativo di inizio preparazione, senza pianificare attrezzature. La modalità cucina offre checklist e timer con scadenza, ma l'avviso non è garantito a PWA sospesa o chiusa.

## Test

```bash
node tests/gluten-free.cjs
node tests/planner.cjs
node tests/sync.cjs
# smoke browser, con backend simulato e server statico sulla porta 8765
node tests/smoke.cjs
```

Il fixture dei test deriva dalla migrazione SQL congelata, non dal catalogo runtime. I test browser non scrivono nel database di produzione.

## Versione 23

L'orario del servizio si conferma con Salva orario. I polling senza differenze mantengono le referenze dei menu e non sostituiscono le bozze dei campi.

## Versione 24

La modalità cucina mantiene il Wake Lock già presente; il timer usa un allarme Web Audio generato in locale, con tre note ripetute fino al pulsante Ferma allarme. Si abilita il contesto audio dal gesto Avvia timer. Il suono dipende dal volume multimediale e dal supporto del browser; in caso di blocco audio compare Attiva suono. La PWA sospesa o chiusa non può garantire un allarme in background.

## Versione 26 — importazione ricette

Il pulsante **Importa ricette** è distinto dal backup JSON. PDF (fino a 60 pagine, 25 MB), immagini (fino a 10, 25 MB totali), link HTTPS e testo incollato generano bozze modificabili. PDF.js e Tesseract.js sono caricati su richiesta da CDN con versioni fissate; la prima lettura richiede rete. Il testo estratto è modificabile e può essere rielaborato. Il riconoscimento locale si basa sulle intestazioni Ingredienti/Procedimento; impaginazioni complesse e manoscritti possono richiedere revisione. Il salvataggio richiede conferma esplicita, assegna nuovi ID e blocca titoli duplicati senza sovrascrivere. Il senza glutine si conferma solo nel normale editor; i pinoli riconosciuti sono evidenziati. Le immagini dei siti con JSON-LD vengono proposte come URL modificabile; non vengono generate nuove immagini. Le altre ricette possono usare un URL immagine scelto nell’editor.

La funzione `ricettario-import` in `supabase/functions/ricettario-import/index.ts` restituisce esclusivamente bozze e non accede al database. Configurare da Supabase Edge Function Secrets `RICETTARIO_GEMINI_API_KEY` (progetto Google AI Studio Free, **senza fatturazione**) e `RICETTARIO_IMPORT_CODE` (codice segreto lungo almeno 12 caratteri). Il codice viene richiesto alla sola importazione remota e non viene conservato; la chiave API non è presente nel frontend. L’endpoint verifica il codice nel proprio handler, limita dimensioni/richieste e permette richieste browser dall'origine GitHub Pages; il fetch HTML senza AI è limitato ai domini di cucina elencati nel codice, con redirect controllati. Per URL pubblici altrimenti non leggibili è disponibile Gemini URL Context se selezionato. Limiti/free quota del fornitore e blocchi dei siti si traducono in errori espliciti, con possibilità di incollare il testo ed elaborarlo localmente. Gemini riceve il testo estratto o il link quando l’utente lo abilita; attivando anche la lettura diretta, legge file PDF/foto (massimo 6 MB complessivi, con ridimensionamento delle foto nel browser). Non inviare documenti riservati. Il modello scelto è `gemini-3.5-flash-lite`; non è attivata fatturazione da questa app.

Test aggiuntivi: `node tests/importer.cjs`, `node tests/importer-edge.cjs`, `node tests/importer-browser.cjs` (browser + backend/API simulati). I test non salvano dati reali.

## Versione 29 — In cucina, in due

- **Provati**: stato da provare/provata e due pollici indipendenti (Boccia verde, Letizia bordeaux). Preferiti è il sottoinsieme con entrambi i voti positivi. Migrazione dei 7 preferiti precedenti a provati, senza voti inventati.
- I voti e le cucinate sono registrati nel journal append-only `ricettario_activity_events`; UUID idempotenti, coda offline locale, polling 20 secondi e sincronizzazione al ritorno online. La sincronizzazione originaria resta invariata e i vecchi client non cancellano il nuovo journal. Il conteggio è basato su registrazioni esplicite; annullare una prova non elimina la cronologia delle cucinate.
- Galleria condivisa: JPEG ridimensionati e compressi nel browser, limite server 700 KB, bucket pubblico `ricettario-photos`. Caricamento/rimozione richiedono rete e codice di importazione esistente verificato dalla funzione `ricettario-photo`; nessuna chiave privilegiata è esposta al client. Non caricare immagini private. Le foto personali possono richiedere rete anche in visualizzazione. L'export contiene i metadati del journal come riferimento, non il backup binario delle foto; l'import JSON tradizionale non riproduce gli eventi.
- Dispensa del miracolo e Cosa cucino stasera?: confronto indicativo di ingredienti, elementi mancanti, filtri per tempo/difficoltà/tipo di pasto/alimentazione/stato. La dispensa è locale al dispositivo, non tiene conto delle quantità.
- Menu senza ritegno: generazione con occasioni e portate distinte, salvataggio nei menu condivisi, possibilità di menu parziale spiegata esplicitamente.
- Lettura vocale nativa italiana in modalità cucina, manuale o automatica, arrestabile; disponibilità di voci e funzionamento offline dipendono dal dispositivo. Piano B: alternative curate, modificabili come bozza, senza inferire automaticamente allergeni o senza glutine. Palmarès della forchetta: conteggi e classifica dalle cucinate registrate.
- Migrazione: `supabase/ricettario-activity.sql` già applicata alla produzione; non rieseguire. Funzione Edge `supabase/functions/ricettario-photo/index.ts` già distribuita.
- Test: `node tests/intelligence.cjs`, `node tests/intelligence-browser.cjs` (server statico porta 8765, browser e backend simulato).

## Versione 30 — Filtro ingredienti della cena

«Cosa cucino stasera?» richiede tutti gli ingredienti selezionati per impostazione predefinita, oppure almeno uno con l'apposita scelta. Senza ingredienti, si applicano soltanto gli altri filtri. La corrispondenza è calcolata sui nomi degli ingredienti, inclusi quelli facoltativi o di base, indipendentemente dal calcolo della copertura della dispensa. Il testo digitato viene aggiunto anche premendo «Trova ricette» o cambiando un filtro. Il riconoscimento è testuale e usa la normalizzazione italiana già configurata, senza confondere ad esempio i ceci con la farina di ceci.

## Versione 31 — Alternative provate per ingrediente

Piano B permette ora di registrare, modificare e rimuovere più alternative provate (nome, quantità facoltativa, nota) direttamente nel dialog dell'ingrediente, senza modificare la ricetta, i passaggi o i metadati alimentari. Le idee automatiche possono precompilare una nuova alternativa ma non sono considerate provate fino al salvataggio esplicito. Le alternative sono condivise, accodate offline e salvate nel journal delle attività mediante gli eventi `alternative_set` e `alternative_remove`. La migrazione `supabase/ricettario-alternatives.sql` è già stata applicata; non rieseguire. Il legame è per ID ricetta e nome normalizzato dell'ingrediente (indipendente dall'ordine della lista; rinominare l'ingrediente crea un nuovo riferimento). L'export del journal conserva anche le alternative come riferimento; come per gli altri eventi, l'import tradizionale non riproduce il journal.

## Versione 33 — Identità visiva delle Palline

Nuovo marchio approvato (cuore blu e rosso, posate e ricettario): logo nell'intestazione, favicon, icone PWA 192×192 e 512×512 e versione maskable 512×512 con margine adattivo. I nomi delle nuove risorse evitano di riutilizzare i file precedenti in cache. Il manifest mantiene lo stesso ID applicativo e la PWA conserva i dati e l'origine esistenti. Il launcher può aggiornare l'icona con i propri tempi di cache.

## Versione 34 — Quali ricette vuoi vedere?

Nella dispensa e in «Cosa cucino stasera?» le due scelte sono disponibili direttamente sotto gli ingredienti: **Almeno uno degli ingredienti** (predefinita, unione dei risultati) e **Tutti gli ingredienti insieme** (solo ricette che contengono ogni ingrediente selezionato). I risultati indicano quali ingredienti sono stati trovati. I filtri per tempo, alimentazione, tipologia e difficoltà continuano a restringere l'elenco. Senza ingredienti, la cena usa soltanto gli altri filtri e la dispensa invita a compilare la lista. La ricerca distingue anche noci e noce moscata.

## Versione 35 — Monogramma S/L

L'opzione 11 scelta da Simone sostituisce il logo, la favicon e le icone PWA con il monogramma dorato S/L e le palline rossa e blu su fondo verde. Nuove risorse `icon-monogram-*`, inclusa la variante maskable con margine adattivo; invariati ID, scope, dati condivisi e funzionalità.

## Versione 36 — Due funzioni distinte: dispensa e idee per la cena

- **Dispensa del miracolo:** inventario condiviso con nome, quantità facoltativa e scadenza facoltativa. Aggiunta, modifica, rimozione e filtro del contenuto. Solo ricette con tutti gli ingredienti obbligatori presenti; le righe raggruppate e le alternative esplicite vengono valutate correttamente. L'opzione locale per acqua, sale, pepe, oli comuni, erbe aromatiche e spezie riconosciute è attiva per impostazione predefinita. Non include salse, semi, cacao né oli speciali. Gli ingredienti con scadenza passata sono esclusi; le ricette che usano ingredienti in scadenza entro tre giorni sono prioritarie e filtrabili. Le quantità sono informative: non verifica grammi, certificazioni o consumo effettivo.
- **Cosa cucino stasera?:** ricerca indipendente dall'inventario con ingredienti desiderati (almeno uno/tutti), esclusi, tempo, difficoltà, stato, alimentazione e livello di sbatti. Preferenze per ricette mai provate, doppio pollice o ricette più apprezzate/cucinate; «Sorprendici!» sceglie una ricetta casuale fra i risultati. La ricerca non è una verifica degli allergeni.
- **Sincronizzazione dispensa:** journal append-only isolato `ricettario_pantry_events`, con soli permessi anonimi SELECT/INSERT e RLS, come da scelta di condivisione senza account. Le modifiche sono accodate offline, scaricate al primo accesso e ogni 20 secondi a pagina visibile. Gli ingredienti locali della precedente dispensa vengono importati una volta senza ripristinare quelli già rimossi. In caso di modifiche concorrenti allo stesso ingrediente prevale l'ultimo evento ricevuto; le modifiche a ingredienti distinti si conservano. Il backup JSON esporta anche una fotografia dell'inventario, a titolo informativo; la normale importazione ricette non ripristina automaticamente la dispensa. La migrazione `supabase/ricettario-pantry.sql` è già stata applicata in Club42-Quiz; non rieseguire.
- Test: `node tests/pantry.cjs`, `node tests/pantry-sync.cjs`, `node tests/intelligence.cjs`, `node tests/icon.cjs`. Test UI con backend simulato: `node tests/pantry-browser.cjs` e `node tests/intelligence-browser.cjs` su server statico localhost:8765 con Playwright/Chromium.


## Immagine principale della ricetta (v38)

Nell'editor di una ricetta già salvata si può scegliere una foto dal dispositivo, vederne l'anteprima, rimuoverla o inserire un URL HTTPS. Il caricamento richiede rete e il codice condiviso già utilizzato dalla galleria; il browser comprime in JPEG, la funzione Edge valida codice, ricetta e dimensioni, poi salva un oggetto immutabile nella stessa cartella con prefisso `cover-`. Il riferimento viene salvato in `ricettario_recipes.image` attraverso la sincronizzazione ordinaria. Non viene creato un evento della galleria. La rimozione dall'editor toglie il riferimento senza cancellare il file dal bucket (utile per non invalidare i backup); le immagini caricate possono richiedere rete. Per una ricetta nuova/importata, salva prima la ricetta e poi riapri l'editor dopo la sincronizzazione. La foto illustrativa della carbonara è in `assets/carbonara-vegana.webp`, inclusa nella cache offline.

## Versione 39 — importazione social e video

- La scheda Link riconosce Instagram (Reel/post), TikTok (anche link brevi) e YouTube/Shorts. Per YouTube il link viene normalizzato e inviato come video pubblico all'API Gemini; per Instagram e TikTok Gemini URL Context tenta di leggere esclusivamente il testo pubblico accessibile, senza scaricare il video né aggirare login o protezioni. Se la fonte non è leggibile, aggiungere la descrizione o selezionare un proprio video autorizzato, conservando il link nel campo fonte.
- La scheda Testo supporta testo incollato e file TXT caricati localmente (max 120 KB).
- La scheda Video accetta MP4, WebM e MOV: Gemini opzionale analizza audio e immagini per file fino a 6 MB, con il codice condiviso già esistente; l'OCR locale campiona fino a 12 fotogrammi per video fino a 25 MB / 3 minuti. Non è una trascrizione audio, può perdere scritte brevi: correggere e rielaborare il testo estratto. Non vengono caricati automaticamente file senza consenso AI.
- La PWA registra un Web Share Target GET per link/testo pubblico su browser e sistemi operativi compatibili (ad esempio Chrome Android). Non accetta file condivisi direttamente. Potrebbe richiedere reinstallazione; i parametri vengono rimossi dall'URL client dopo la ricezione, ma possono apparire nei log di navigazione: non condividere testo privato. Non analizza né salva automaticamente.
- Nessun nuovo account, download social o servizio a pagamento. L'accesso Gemini resta limitato dalla quota e configurazione del progetto Free; i risultati sono bozze da verificare.

## Versione 40 — link Instagram condivisi

Riconosce anche gli URL pubblici /share/ (incluse le varianti /share/reel/ e /share/p/). Il backend prova a risolvere i redirect HTTP su domini Instagram consentiti, senza credenziali, senza oltrepassare login o protezioni; se l’accesso è bloccato propone il link diretto, la descrizione o il video autorizzato. La lettura del contenuto dipende sempre dalla disponibilità pubblica.

### Rettifica backend v40 — lettura Instagram in due fasi

Per i link Instagram, prima viene usato il tool ufficiale URL Context di GenerateContent senza schema JSON; si verifica esplicitamente che il risultato indichi successo per lo stesso post. Solo allora una seconda chiamata Interactions organizza il testo in una bozza strutturata. In caso di errore di accesso, metadata assenti, URL diverso, testo mancante o quota esaurita non viene creata una ricetta e si restituisce una diagnosi distinta. Le richieste restano protette dal codice condiviso e dalla quota del modello già configurato; non sono stati aggiunti servizi o modalità a pagamento. Non occorre aggiornare la PWA: la modifica è solo sul backend.
