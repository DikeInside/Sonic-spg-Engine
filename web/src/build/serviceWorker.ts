/**
 * Gioco offline. Il build (vite.config.ts) elenca i file di `dist/` e scrive `dist/sw.js` con questa
 * funzione; il gioco lo registra solo nella versione pubblicata (src/game/offline.ts).
 *
 * - File del gioco (HTML, JS, sprite, icone): scaricati all'installazione, senza passare dalla cache
 *   HTTP, in una cache che cambia nome a ogni build diverso.
 * - Musica ed effetti (circa 13 MB): scaricati in sottofondo appena la versione è attiva, in una cache
 *   che cambia solo se cambiano loro.
 * - Con la rete, la pagina e i file senza impronta nel nome (sprite, atlante, audio) arrivano dalla
 *   rete, così dopo un aggiornamento codice e grafica sono sempre della stessa versione; senza rete
 *   (o se la rete non risponde entro 3 secondi) arrivano dalla cache.
 * - I file di Vite con l'impronta nel nome (assets/) non cambiano mai: arrivano dalla cache. La cache
 *   della versione precedente resta finché non ne arriva un'altra, così una scheda aperta prima di un
 *   aggiornamento può ancora caricare i suoi file.
 * - Le cache hanno nel nome l'indirizzo del gioco: due copie sullo stesso dominio non si toccano.
 *
 * Questo file non usa moduli di Node: l'elenco e le impronte dei file glieli passa vite.config.ts.
 */

/** Cartelle con i file pesanti, scaricati in sottofondo. */
export const OFFLINE_MEDIA_DIRS: readonly string[] = ['music/', 'orbinaut_audio/'];

/** Cartelle pubblicate che il gioco non usa (immagini per l'installazione della web app). */
export const OFFLINE_SKIP_DIRS: readonly string[] = ['screenshots/'];

/** Cartella dei file di Vite con l'impronta nel nome: non cambiano mai. */
export const OFFLINE_IMMUTABLE_DIR = 'assets/';

/** Prefisso dei nomi delle cache: all'attivazione si toccano solo quelle del gioco. */
export const OFFLINE_CACHE_PREFIX = 'sonic-spg-';

/** Attesa massima della rete prima di usare la copia salvata (ms). */
export const OFFLINE_NET_TIMEOUT_MS = 3000;

export interface OfflineFile {
  /** Percorso relativo a dist/, con le barre normali (es. "assets/index-abc.js"). */
  path: string;
  /** Impronta del contenuto (es. sha1): se cambia, cambia la versione. */
  hash: string;
}

export interface OfflineManifest {
  shellVersion: string;
  mediaVersion: string;
  /** URL relativi a sw.js, scaricati all'installazione. */
  shell: string[];
  /** URL relativi a sw.js, scaricati in sottofondo. */
  media: string[];
}

/** File che non vanno in cache: il service worker, le mappe dei sorgenti, i file nascosti e le cartelle inutili. */
function skipped(path: string): boolean {
  return (
    path === 'sw.js' ||
    path.endsWith('.map') ||
    path.split('/').some((part) => part.startsWith('.')) ||
    OFFLINE_SKIP_DIRS.some((dir) => path.startsWith(dir))
  );
}

function isMedia(path: string): boolean {
  return OFFLINE_MEDIA_DIRS.some((dir) => path.startsWith(dir)) || /\.(ogg|mp3|wav|m4a)$/i.test(path);
}

/** FNV-1a a 32 bit, in esadecimale: basta per dare un nome alle versioni. */
export function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Divide i file di dist/ fra quelli del gioco e quelli pesanti, e calcola le due versioni. */
export function offlineManifest(files: readonly OfflineFile[]): OfflineManifest {
  const clean = files
    .map((f) => ({ path: f.path.replace(/\\/g, '/').replace(/^\.?\/+/, ''), hash: f.hash }))
    .filter((f) => f.path.length > 0 && !skipped(f.path))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const shell = clean.filter((f) => !isMedia(f.path));
  const media = clean.filter((f) => isMedia(f.path));
  const version = (list: OfflineFile[]) => fnv1a(list.map((f) => `${f.path}:${f.hash}`).join('\n'));
  return {
    shellVersion: version(shell),
    mediaVersion: version(media),
    shell: shell.map((f) => `./${f.path}`),
    media: media.map((f) => `./${f.path}`),
  };
}

/** Sorgente di sw.js. */
export function buildServiceWorker(m: OfflineManifest): string {
  return `// Generato dal build (src/build/serviceWorker.ts): non modificarlo a mano.
'use strict';
const PREFIX = ${JSON.stringify(OFFLINE_CACHE_PREFIX)};
// Ogni copia del gioco (indirizzo diverso sullo stesso dominio) ha le sue cache.
const SCOPE = self.registration.scope;
const SHELL_PREFIX = PREFIX + 'shell-';
const MEDIA_PREFIX = PREFIX + 'media-';
const SHELL_CACHE = SHELL_PREFIX + ${JSON.stringify(m.shellVersion)} + '@' + SCOPE;
const MEDIA_CACHE = MEDIA_PREFIX + ${JSON.stringify(m.mediaVersion)} + '@' + SCOPE;
const abs = (url) => new URL(url, self.location.href).href;
const SHELL = ${JSON.stringify(m.shell)}.map(abs);
const MEDIA = ${JSON.stringify(m.media)}.map(abs);
const MEDIA_SET = new Set(MEDIA);
const PAGE = abs('./index.html');
const IMMUTABLE = abs(${JSON.stringify(`./${OFFLINE_IMMUTABLE_DIR}`)});
const NET_TIMEOUT_MS = ${OFFLINE_NET_TIMEOUT_MS};

const isOurs = (key) => key.startsWith(PREFIX) && key.endsWith('@' + SCOPE);
const plain = (url) => {
  const u = new URL(url);
  u.search = '';
  u.hash = '';
  return u.href;
};

// Installazione: tutti i file del gioco verificati col server (i file invariati costano solo un 304), o niente:
// se uno manca resta attiva la versione di prima. Poi la versione nuova prende subito il posto
// della vecchia; la pagina aperta continua con i file che ha già caricato.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'no-cache' }))))
      .then(() => self.skipWaiting())
  );
});

// Attivazione: via le cache vecchie di questa copia del gioco. Dei file del gioco resta anche la
// versione precedente (per le schede aperte prima dell'aggiornamento), poi parte l'audio.
async function cleanup() {
  const keys = await caches.keys();
  const oldShells = keys.filter((key) => isOurs(key) && key.startsWith(SHELL_PREFIX) && key !== SHELL_CACHE);
  const keepPrevious = oldShells[oldShells.length - 1];
  const doomed = keys.filter(
    (key) =>
      (isOurs(key) && key !== SHELL_CACHE && key !== MEDIA_CACHE && key !== keepPrevious) ||
      // Cache senza indirizzo nel nome (prove locali prima di questa versione).
      (key.startsWith(PREFIX) && !key.includes('@'))
  );
  await Promise.all(doomed.map((key) => caches.delete(key)));
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    cleanup()
      .then(() => self.clients.claim())
      .then(() => {
        // Non trattiene l'attivazione: la pagina lo richiede di nuovo a ogni avvio.
        warmMedia();
      })
  );
});

// Musica ed effetti in sottofondo, uno alla volta; senza rete si riprova al prossimo avvio.
// Una sola passata alla volta, anche se la chiedono sia l'attivazione sia la pagina.
let warming = null;
function warmMedia() {
  const conn = self.navigator && self.navigator.connection;
  if (conn && conn.saveData) return Promise.resolve();
  if (!warming) {
    warming = (async () => {
      const cache = await caches.open(MEDIA_CACHE);
      for (const url of MEDIA) {
        if (await cache.match(url)) continue;
        try {
          const res = await fetch(url, { cache: 'no-cache' });
          if (res.ok && res.status === 200) await cache.put(url, res);
        } catch (err) {
          return;
        }
      }
    })().finally(() => {
      warming = null;
    });
  }
  return warming;
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'warm-media') event.waitUntil(warmMedia());
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

// Copia salvata: prima i file del gioco di questa versione, poi l'audio, poi la versione precedente.
async function fromCache(url) {
  const key = plain(url);
  const names = [SHELL_CACHE, MEDIA_CACHE];
  const keys = await caches.keys();
  for (const name of keys) if (isOurs(name) && name.startsWith(SHELL_PREFIX) && !names.includes(name)) names.push(name);
  for (const name of names) {
    if (!keys.includes(name)) continue;
    const hit = await (await caches.open(name)).match(key, { ignoreSearch: true });
    if (hit) return hit;
  }
  return undefined;
}

// Stesso file di quello salvato? (lo dice il server con ETag o Last-Modified)
function sameFile(a, b) {
  const etag = a.headers.get('etag');
  if (etag) return etag === b.headers.get('etag');
  const modified = a.headers.get('last-modified');
  return !!modified && modified === b.headers.get('last-modified');
}

// Quello che arriva dalla rete si salva: l'audio nella sua cache, tutto il resto con i file del gioco.
// Un file uguale a quello già salvato non si riscrive.
function keep(event, url, res) {
  if (!res.ok || res.status !== 200 || res.type !== 'basic') return;
  const key = plain(url);
  const copy = res.clone();
  event.waitUntil(
    caches.open(MEDIA_SET.has(key) ? MEDIA_CACHE : SHELL_CACHE).then(async (cache) => {
      const old = await cache.match(key);
      if (old && sameFile(old, copy)) return;
      await cache.put(key, copy);
    })
  );
}

// Prima la rete (chiedendo al server se il file è cambiato, senza fidarsi della cache HTTP);
// se non c'è, non risponde in tempo o è guasta, la copia salvata (se manca, si aspetta la rete).
function networkFirst(event, req, cacheKey) {
  const net =
    req.mode === 'navigate'
      ? // Una navigazione non si può ricopiare con altre opzioni: si chiede lo stesso indirizzo.
        fetch(req.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'manual' })
      : fetch(req, { cache: 'no-cache' });
  return withTimeout(net, NET_TIMEOUT_MS)
    .then((res) => {
      if (res.status >= 500) throw new Error('server guasto');
      keep(event, cacheKey, res);
      return res;
    })
    .catch(() =>
      fromCache(cacheKey).then((hit) => {
        if (hit) return hit;
        return net.then((res) => {
          keep(event, cacheKey, res);
          return res;
        });
      })
    );
}

// Prima la cache (file che non cambiano mai), poi la rete.
function cacheFirst(event, req) {
  return fromCache(req.url).then((hit) => {
    if (hit) return hit;
    return fetch(req).then((res) => {
      keep(event, req.url, res);
      return res;
    });
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  // Richieste parziali (audio in streaming): le gestisce il browser.
  if (req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // Solo la pagina del gioco: aprire sw.js o un JSON in una scheda non deve prendere il suo posto.
    const target = plain(req.url);
    if (target !== SCOPE && target !== PAGE) return;
    event.respondWith(networkFirst(event, req, PAGE));
  } else if (plain(req.url).startsWith(IMMUTABLE)) {
    event.respondWith(cacheFirst(event, req));
  } else {
    event.respondWith(networkFirst(event, req, req.url));
  }
});
`;
}
