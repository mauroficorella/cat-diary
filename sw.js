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
  const cache = await caches.open(CACHE);
  await Promise.all(files.map(([url, response]) => cache.put(url, response)));
}

self.addEventListener('install', (event) => event.waitUntil(refresh().then(() => self.skipWaiting())));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const opening = request.mode === 'navigate';
  if (opening) {
    const later = new Promise((resolve) => setTimeout(resolve, 3000)); // la pagina finisce prima di caricarsi
    event.waitUntil(later.then(refresh).catch(() => {})); // senza rete si riprova alla prossima apertura
  }
  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(opening ? './' : request, { ignoreSearch: true }))
      .then((cached) => cached ?? fetch(request)),
  );
});
