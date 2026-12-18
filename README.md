# Il Ricettario del Boccia

Un ricettario personale in italiano, responsive e installabile come **PWA**. La prima ricetta è la millefoglie vegana di patate e funghi, con foto illustrativa.

## Avvio

Non serve alcun framework né build. Dalla radice del progetto:

```bash
python3 -m http.server 8080
```

Aprire http://localhost:8080. Si può anche aprire index.html direttamente, ma l'installazione e l'uso offline tramite service worker richiedono HTTPS o localhost.

## GitHub Pages

In Settings → Pages, selezionare **Deploy from a branch**, ramo **main**, cartella **/ (root)**, quindi salvare. Attendere la pubblicazione. Su Android/Chrome, usare “Installa app” o il menu del browser; su iOS, Safari → Condividi → Aggiungi alla schermata Home. Il sito è predisposto per un sottopercorso GitHub Pages.

## Funzioni

- Ricerca per nome e ingredienti; filtri per categoria, alimentazione, difficoltà e tempo totale; ordinamento.
- Schede con preparazione, cottura, riposo, porzioni, ingredienti, passaggi, consigli e preparazione anticipata.
- Quantità ricalcolate al variare delle porzioni, checklist, preferiti, stampa.
- Creazione, modifica, eliminazione delle ricette e import/export JSON.
- Installazione PWA (browser compatibile), offline dopo la prima apertura online e l'attivazione del service worker.

**Persistenza:** preferiti, checklist e ricette aggiunte/modificate dall'interfaccia sono salvati in localStorage sul singolo browser/dispositivo, non nel repository. Esportare un backup prima di cancellare i dati del browser o cambiare dispositivo. I backup preservano ricette e preferiti; i progressi della checklist sono locali. Le foto HTTPS esterne possono richiedere connessione; gli asset incorporati sono disponibili offline.

## Aggiungere ricette condivise

Modificare l'array `window.RECIPE_SEED` in `recipes.js` tramite commit. Ogni ricetta ha ID stabile, titolo, descrizione, categoria, alimentazione, difficoltà, porzioni, tempi in minuti, foto, ingredienti strutturati, procedimento e note. Gli ingredienti con amount null sono "q.b.". Le modifiche locali a una ricetta prevalgono sulla versione del repository sul dispositivo.

Per distribuire una nuova versione del service worker, aggiornare il nome della cache in `sw.js` quando cambia la shell statica.
