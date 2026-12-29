# Il diario del gatto

Una web app per seguire la crescita del proprio gatto. Si installa sulla schermata Home dell'iPhone, funziona anche senza rete e si usa allo stesso modo dal computer.

- **Diario**: foto e ricordi in ordine di età. Scegliendo più foto insieme, l'app legge il giorno dello scatto e crea una pagina per ogni giorno.
- **Crescita**: confronto fra due foto ("Allora e adesso"), una foto per ogni mese di vita, grafico del peso.
- **Salute**: visite, vaccini, operazioni e altro, con note e foto del libretto. Richiami e appuntamenti compaiono in alto finché non vengono registrati.
- **Scheda del gatto**: dati, microchip, veterinario, backup.

## Dove finiscono i dati

Foto e note restano **solo sul dispositivo** su cui le inserisci (IndexedDB): non c'è un server e non c'è un account. Ne seguono due cose:

- Telefono e computer hanno diari separati. Per portare le voci da uno all'altro si usa il backup: il ripristino aggiunge ciò che manca e non cancella niente.
- Se si perde il telefono si perde il diario, a meno di avere un backup. L'app lo ricorda quando manca da più di un mese.

Il backup è un file ZIP con `diario.json` e una cartella `foto` di normali JPEG. Le foto sono ridotte a 2048 pixel sul lato lungo: gli originali vanno tenuti nel rullino.

L'app non manda notifiche: i richiami si vedono aprendola.

## Metterla online

Per installarla su iPhone serve un indirizzo `https`. Sono file statici, senza compilazione: basta pubblicare la cartella principale del repository.

- **Cloudflare Pages** o **Netlify**: collega il repository, lascia vuoto il comando di build e indica `/` come cartella da pubblicare. Funziona anche con un repository privato.
- **GitHub Pages**: Settings → Pages → Deploy from a branch → `main`, `/ (root)`. Con un repository privato richiede un piano a pagamento.

Chi conosce l'indirizzo può aprire l'app, ma trova un diario vuoto: i tuoi dati non sono lì.

Poi, dall'iPhone: apri l'indirizzo in Safari, tocca Condividi, scegli «Aggiungi alla schermata Home» e comincia **dalla nuova icona**. I dati di Safari e quelli dell'icona sono separati.

L'indirizzo va scelto una volta sola: i dati sono legati a quello. Per cambiarlo, fai un backup dal vecchio e ripristinalo nel nuovo.

## Lavorarci

```sh
npm start   # http://localhost:8000
npm test    # richiede Node 22
```

Non ci sono dipendenze da installare.

| Percorso | Contenuto |
|---|---|
| `js/app.js` | avvio e navigazione |
| `js/store.js`, `js/db.js` | dati in memoria e IndexedDB |
| `js/images.js`, `js/backup.js` | preparazione delle foto, backup e ripristino |
| `js/views/` | le schede e i moduli |
| `js/lib/` | funzioni pure, coperte dai test |
| `sw.js` | uso senza rete |

L'app installata si apre dalla copia locale e scarica gli aggiornamenti in sottofondo: una modifica si vede dalla **seconda** apertura. Ogni nuovo file va aggiunto all'elenco in `sw.js` (un test lo controlla).

Icone dell'interfaccia: [Lucide](https://lucide.dev), licenza ISC.
