# Il Ricettario del Boccia

Un ricettario personale in italiano, responsive e installabile come **PWA**. Le ricette iniziali sono la millefoglie vegana di patate e funghi e i tartufini vegani alla Nocciolata Dark, con foto illustrative.

## Avvio

Non serve alcun framework né build. Dalla radice del progetto:

```bash
python3 -m http.server 8080
```

Aprire http://localhost:8080. Si può anche aprire index.html direttamente, ma l'installazione e l'uso offline tramite service worker richiedono HTTPS o localhost.

## GitHub Pages

In Settings → Pages, selezionare **Deploy from a branch**, ramo **main**, cartella **/ (root)**, quindi salvare. Attendere la pubblicazione. Su Android/Chrome, usare “Installa app” o il menu del browser; su iOS, Safari → Condividi → Aggiungi alla schermata Home. Il sito è predisposto per un sottopercorso GitHub Pages.

## Funzioni

- Ricerca per nome, ingredienti e indicazione senza glutine; filtri per categoria, alimentazione (compreso Senza glutine), difficoltà e tempo totale; ordinamento.
- Schede con preparazione, cottura, riposo, porzioni, ingredienti, passaggi, consigli e preparazione anticipata.
- Quantità ricalcolate al variare delle porzioni, checklist, preferiti, stampa.
- Creazione, modifica, eliminazione delle ricette e import/export JSON.
- Installazione PWA (browser compatibile), offline dopo la prima apertura online e l'attivazione del service worker.

**Persistenza:** preferiti, checklist e ricette aggiunte/modificate dall'interfaccia sono salvati in localStorage sul singolo browser/dispositivo, non nel repository. Esportare un backup prima di cancellare i dati del browser o cambiare dispositivo. I backup preservano ricette e preferiti; i progressi della checklist sono locali. Le foto HTTPS esterne possono richiedere connessione; gli asset incorporati sono disponibili offline.

## Aggiungere ricette condivise

Modificare l'array `window.RECIPE_SEED` in `recipes.js` tramite commit. Ogni ricetta ha ID stabile, titolo, descrizione, categoria, alimentazione, difficoltà, porzioni, tempi in minuti, foto, ingredienti strutturati, procedimento e note. Gli ingredienti con amount null sono "q.b.". Per gli intervalli si può impostare amountMax (opzionale); servingsMax, cookMax e restMax permettono di indicare rese e tempi di cottura e riposo variabili, servingLabel personalizza l’unità delle porzioni. Le modifiche locali a una ricetta prevalgono sulla versione del repository sul dispositivo.

Per distribuire una nuova versione, incrementare VERSION in `sw.js` e usare lo stesso numero nei parametri v di styles.css, recipes.js e app.js in `index.html`. I file vengono rivalidati quando online e conservati per l’uso offline; il pulsante Aggiorna controlla una nuova versione senza cancellare i dati locali.

Il campo opzionale booleano `glutenFree` identifica ricette senza glutine, indipendentemente da `diet`. La spunta è disponibile nell’editor ed è inclusa nei backup JSON. Le vecchie ricette locali mantengono le proprie modifiche: l’indicazione viene ereditata dal catalogo solo se ingredienti e istruzioni coincidono con una versione verificata. Per persone celiache servono prodotti trasformati con dicitura senza glutine e precauzioni contro contaminazioni, anche quando una ricetta è contrassegnata.

## Versione 20 — menu, spesa e modalità cucina

- Ogni ricetta può appartenere a più tipologie; le 47 ricette iniziali sono state revisionate. Il nuovo filtro **Preparazione di base** identifica hummus e mozzarella vegana. Le tipologie, l'alimentazione, la difficoltà e il tempo sono multiselezione. Nello stesso gruppo le scelte si sommano (OR); fra gruppi si combinano (AND). «Senza glutine» è un requisito aggiuntivo indipendente. I tempi sono fasce non sovrapposte.
- La spesa aggrega ingredienti con lo stesso nome e unità compatibili, ridimensiona le quantità in base alle porzioni, conserva gli intervalli e separa ingredienti diversi. Le ricette già aggiunte vengono aggiornate, non duplicate. Sono disponibili voci manuali, spunte e copia delle voci mancanti. I reparti sono indicativi.
- I menu hanno un nome, ricette ordinate, quantità e orario indicativo del servizio. La cronologia calcola quando cominciare ogni ricetta dal suo tempo totale: non pianifica automaticamente attrezzature o sovrapposizioni.
- La modalità cucina offre un passaggio alla volta, checklist persistente, ingredienti citati (indicativi), elenco completo, preparazione con schermo acceso quando supportato e un timer regolabile. Il timer usa un orario di scadenza, ma l'avviso non è garantito quando l'app è chiusa o sospesa.
- Menu e spesa vengono salvati in memoria locale e inclusi nei backup JSON. I vecchi backup rimangono importabili; le categorie legacy sono migrate senza sovrascrivere le scelte esplicite. I dati personali non sono sincronizzati automaticamente fra dispositivi.

Test: `node tests/gluten-free.cjs`, `node tests/planner.cjs`; per lo smoke test Playwright, avviare un server statico sulla porta 8765 e usare `node tests/smoke.cjs`.
