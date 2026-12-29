// Fa aprire il diario anche senza rete. L'app parte sempre dalla copia locale; dopo
// l'apertura si scarica in blocco la versione pubblicata, che si vede dalla volta dopo.
// Se aggiungi un file all'app, aggiungilo anche a SHELL (lo controlla test/shell.test.js).

const CACHE = 'diario-app';
const SHELL = [
  './',
  'manifest.webmanifest',
  'css/app.css',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'js/app.js',
  'js/backup.js',
  'js/db.js',
  'js/images.js',
  'js/store.js',
  'js/ui.js',
  'js/lib/dates.js',
  'js/lib/exif.js',
  'js/lib/icons.js',
  'js/lib/weight.js',
  'js/lib/zip.js',
  'js/views/cat.js',
  'js/views/chart.js',
  'js/views/diary.js',
  'js/views/forms.js',
  'js/views/growth.js',
  'js/views/health.js',
];

/** Scarica tutto prima di sostituire qualcosa: mai metà app vecchia e metà nuova. */
async function refresh() {
  const files = await Promise.all(SHELL.map(async (url) => [url, await fetch(url, { cache: 'no-cache' })]));
  const broken = files.find(([, response]) => !response.ok);
  if (broken) throw new Error(`Aggiornamento saltato: ${broken[0]} risponde ${broken[1].status}`);
  const copies = await Promise.all(files.map(async ([url, response]) => [url, await forCache(response)]));
  const cache = await caches.open(CACHE);
  await Promise.all(copies.map(([url, response]) => cache.put(url, response)));
}

/**
 * GitHub Pages dice "valido per 10 minuti": riaprendo l'app entro quel tempo il browser
 * riuserebbe i file vecchi che ha in memoria. Così invece li chiede ogni volta a noi.
 */
async function forCache(response) {
  const headers = { 'Content-Type': response.headers.get('Content-Type'), 'Cache-Control': 'no-store' };
  return new Response(await response.blob(), { headers });
}

/** Aspetta che la pagina appena aperta abbia finito di caricarsi con i file che ha. */
const afterLoading = () => new Promise((resolve) => setTimeout(resolve, 3000));

self.addEventListener('install', (event) => {
  const isUpdate = Boolean(self.registration.active);
  event.waitUntil((isUpdate ? afterLoading() : Promise.resolve()).then(refresh).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const opening = request.mode === 'navigate';
  // Senza rete l'aggiornamento non riesce: si riprova alla prossima apertura.
  if (opening) event.waitUntil(afterLoading().then(refresh).catch(() => {}));
  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(opening ? './' : request, { ignoreSearch: true }))
      .then((cached) => cached ?? fetch(request)),
  );
});
