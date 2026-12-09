import { afterEach, describe, expect, it, vi } from 'vitest';
import { OFFLINE_CACHE_PREFIX, OFFLINE_NET_TIMEOUT_MS, buildServiceWorker, fnv1a, offlineManifest } from '../src/build/serviceWorker';
import type { OfflineFile, OfflineManifest } from '../src/build/serviceWorker';
import { setupOffline, shouldRegisterOffline } from '../src/game/offline';
import type { OfflineDeps } from '../src/game/offline';

const ORIGIN = 'https://giochi.test';
const SCOPE = `${ORIGIN}/sonic/`;
const SW_URL = `${SCOPE}sw.js`;
const abs = (u: string, base = SW_URL) => new URL(u, base).href;

type Handler = (event: unknown) => void;
type Req = string | { url: string; cache?: string };

/** Cache finta: chiave = URL assoluto. */
class FakeCache {
  readonly map = new Map<string, Response>();
  /** Quante volte è stato scritto un file (per vedere le riscritture inutili). */
  puts = 0;
  constructor(private readonly net: FakeNet) {}
  key(req: Req, ignoreSearch = false): string {
    const u = new URL(typeof req === 'string' ? req : req.url, SW_URL);
    if (ignoreSearch) u.search = '';
    return u.href;
  }
  async addAll(reqs: Req[]): Promise<void> {
    const got: Array<[string, Response]> = [];
    for (const r of reqs) {
      const res = await this.net.fetch(r);
      if (!res.ok) throw new Error(`addAll: ${this.key(r)} ${res.status}`);
      got.push([this.key(r), res]);
    }
    for (const [k, r] of got) this.map.set(k, r);
  }
  async put(req: Req, res: Response): Promise<void> {
    this.puts++;
    this.map.set(this.key(req), res);
  }
  async match(req: Req, opts?: { ignoreSearch?: boolean }): Promise<Response | undefined> {
    const k = this.key(req, opts?.ignoreSearch);
    for (const [key, res] of this.map) {
      const stored = new URL(key);
      if (opts?.ignoreSearch) stored.search = '';
      if (stored.href === k) return res.clone();
    }
    return undefined;
  }
}

/** Server finto: ha una versione (cambia a ogni «pubblicazione»), si può spegnere o rallentare. */
class FakeNet {
  online = true;
  version = 1;
  /** Le risposte restano in attesa finché non si chiama release(). */
  hold = false;
  readonly hits: string[] = [];
  readonly cacheModes: string[] = [];
  readonly missing = new Set<string>();
  /** Indirizzi che rispondono con un guasto del server (503). */
  readonly broken = new Set<string>();
  private pending: Array<() => void> = [];
  fetch(req: Req, init?: { cache?: string }): Promise<Response> {
    const u = abs(typeof req === 'string' ? req : req.url);
    this.hits.push(u);
    this.cacheModes.push(init?.cache ?? (typeof req === 'string' ? 'default' : req.cache ?? 'default'));
    const answer = (): Response => {
      if (!this.online) throw new TypeError('Failed to fetch');
      if (this.missing.has(u)) return new Response('no', { status: 404 });
      if (this.broken.has(u)) return new Response('guasto', { status: 503 });
      // L'ETag cambia a ogni pubblicazione, come su un server vero.
      const res = new Response(body(u, this.version), { status: 200, headers: { etag: `"v${this.version}"` } });
      Object.defineProperty(res, 'type', { value: 'basic' });
      return res;
    };
    if (this.hold) return new Promise((resolve, reject) => this.pending.push(() => { try { resolve(answer()); } catch (e) { reject(e); } }));
    try {
      return Promise.resolve(answer());
    } catch (e) {
      return Promise.reject(e);
    }
  }
  release(): void {
    const p = this.pending;
    this.pending = [];
    this.hold = false;
    for (const go of p) go();
  }
}

const body = (u: string, v: number) => `file ${u} v${v}`;

/** Cache e server in comune fra più versioni (e più copie) del service worker. */
function world() {
  const net = new FakeNet();
  const stores = new Map<string, FakeCache>();
  return { net, stores };
}

interface Env {
  net: FakeNet;
  stores: Map<string, FakeCache>;
  fire: (type: string, event: Record<string, unknown>) => Promise<{ response?: Response }>;
  skipped: () => boolean;
}

function loadServiceWorker(
  m: OfflineManifest,
  opts: { w?: ReturnType<typeof world>; preexisting?: string[]; scope?: string; saveData?: boolean } = {}
): Env {
  const { net, stores } = opts.w ?? world();
  const scope = opts.scope ?? SCOPE;
  for (const name of opts.preexisting ?? []) stores.set(name, new FakeCache(net));
  const handlers = new Map<string, Handler>();
  const caches = {
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new FakeCache(net));
      return stores.get(name)!;
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const self = {
    location: new URL(`${scope}sw.js`),
    registration: { scope },
    navigator: { connection: { saveData: opts.saveData === true } },
    skipped: false,
    clients: { claim: async () => undefined },
    skipWaiting: async () => {
      self.skipped = true;
    },
    addEventListener: (type: string, fn: Handler) => handlers.set(type, fn),
  };
  const run = new Function('self', 'caches', 'fetch', 'Response', 'Request', 'URL', 'setTimeout', 'clearTimeout', buildServiceWorker(m));
  run(self, caches, (r: Req, init?: { cache?: string }) => net.fetch(r, init), Response, Request, URL, setTimeout, clearTimeout);
  const fire = async (type: string, event: Record<string, unknown>) => {
    const waits: Promise<unknown>[] = [];
    let responded: Promise<Response> | undefined;
    const ev = {
      ...event,
      waitUntil: (p: Promise<unknown>) => waits.push(p),
      respondWith: (p: Promise<Response>) => {
        responded = p;
      },
    };
    handlers.get(type)?.(ev);
    const response = responded ? await responded : undefined;
    await Promise.all(waits);
    return { response };
  };
  return { net, stores, fire, skipped: () => self.skipped };
}

const request = (url: string, extra: Record<string, unknown> = {}) => ({
  url: abs(url),
  method: 'GET',
  mode: 'cors',
  headers: new Headers(),
  ...extra,
});
const page = () => request('./', { mode: 'navigate' });
/** Aspetta che il lavoro partito in sottofondo arrivi a una condizione (con un limite, per non restare appesi). */
const settle = async (until: () => boolean) => {
  for (let i = 0; i < 1000 && !until(); i++) await new Promise((r) => setTimeout(r, 0));
  expect(until(), 'il lavoro in sottofondo non è arrivato in fondo').toBe(true);
};
const oggHits = (net: FakeNet) => net.hits.filter((u) => u.endsWith('.ogg')).length;
const mediaFiles = (env: Env) => cacheOf(env, 'media').reduce((n, [, c]) => n + c.map.size, 0);
const text = async (r: { response?: Response }) => r.response!.text();
const cacheOf = (env: Env, kind: 'shell' | 'media', scope = SCOPE) =>
  [...env.stores.entries()].filter(([k]) => k.startsWith(`${OFFLINE_CACHE_PREFIX}${kind}-`) && k.endsWith(`@${scope}`));

const files = (js: string): OfflineFile[] => [
  { path: 'index.html', hash: js },
  { path: `assets/${js}.js`, hash: js },
  { path: 'orbinaut/atlas.json', hash: js },
  { path: 'manifest.webmanifest', hash: 'c' },
  { path: 'music/emerald.ogg', hash: 'd' },
  { path: 'orbinaut_audio/jump.ogg', hash: 'e' },
  { path: `assets/${js}.js.map`, hash: 'f' },
  { path: 'screenshots/title.png', hash: 's' },
  { path: 'sw.js', hash: 'g' },
];
const MANIFEST = offlineManifest(files('index-123'));

afterEach(() => {
  vi.useRealTimers();
});

describe('Elenco dei file per il gioco offline', () => {
  it('separa i file del gioco da musica ed effetti e salta sw.js, le mappe e le schermate', () => {
    expect(MANIFEST.shell).toEqual(['./assets/index-123.js', './index.html', './manifest.webmanifest', './orbinaut/atlas.json']);
    expect(MANIFEST.media).toEqual(['./music/emerald.ogg', './orbinaut_audio/jump.ogg']);
  });

  it('cambiare il codice cambia solo la versione del gioco, cambiare l\'audio solo quella dei media', () => {
    const base = [
      { path: 'index.html', hash: 'a' },
      { path: 'music/a.ogg', hash: 'm' },
    ];
    const a = offlineManifest(base);
    const code = offlineManifest([{ path: 'index.html', hash: 'a2' }, base[1]]);
    const audio = offlineManifest([base[0], { path: 'music/a.ogg', hash: 'm2' }]);
    expect(code.shellVersion).not.toBe(a.shellVersion);
    expect(code.mediaVersion).toBe(a.mediaVersion);
    expect(audio.shellVersion).toBe(a.shellVersion);
    expect(audio.mediaVersion).not.toBe(a.mediaVersion);
    // L'ordine dei file e le barre di Windows non cambiano niente.
    expect(offlineManifest([...base].reverse().map((f) => ({ ...f, path: f.path.replace('/', '\\') })))).toEqual(a);
    expect(fnv1a('')).toBe('811c9dc5');
  });

  it('il service worker generato è JavaScript valido', () => {
    expect(() => new Function(buildServiceWorker(MANIFEST))).not.toThrow();
  });
});

describe('Service worker: installazione e attivazione', () => {
  it('all\'installazione verifica col server (non si fida della cache HTTP) tutti i file del gioco, ma non l\'audio', async () => {
    const env = loadServiceWorker(MANIFEST);
    await env.fire('install', {});
    const [[, shell]] = cacheOf(env, 'shell');
    expect([...shell.map.keys()].sort()).toEqual(MANIFEST.shell.map((u) => abs(u)).sort());
    expect(env.net.hits.some((u) => u.endsWith('.ogg'))).toBe(false);
    expect(new Set(env.net.cacheModes)).toEqual(new Set(['no-cache']));
    // La versione nuova non aspetta che si chiudano tutte le schede.
    expect(env.skipped()).toBe(true);
  });

  it('se un file del gioco manca l\'installazione fallisce (resta la versione di prima)', async () => {
    const env = loadServiceWorker(MANIFEST);
    env.net.missing.add(abs('./manifest.webmanifest'));
    await expect(env.fire('install', {})).rejects.toThrow();
    expect(env.skipped()).toBe(false);
  });

  it('all\'attivazione cancella le cache vecchie di questa copia; le altre app e le altre copie restano', async () => {
    const other = `${ORIGIN}/altra-copia/`;
    const env = loadServiceWorker(MANIFEST, {
      preexisting: [
        `${OFFLINE_CACHE_PREFIX}shell-v0@${SCOPE}`,
        `${OFFLINE_CACHE_PREFIX}media-v0@${SCOPE}`,
        `${OFFLINE_CACHE_PREFIX}shell-x@${other}`,
        `${OFFLINE_CACHE_PREFIX}shell-senza-indirizzo`,
        'altra-app',
      ],
    });
    await env.fire('install', {});
    await env.fire('activate', {});
    const names = [...env.stores.keys()];
    expect(names).toContain('altra-app');
    expect(names).toContain(`${OFFLINE_CACHE_PREFIX}shell-x@${other}`);
    expect(names).not.toContain(`${OFFLINE_CACHE_PREFIX}media-v0@${SCOPE}`);
    expect(names).not.toContain(`${OFFLINE_CACHE_PREFIX}shell-senza-indirizzo`);
    // Dei file del gioco resta la versione precedente, per le schede aperte prima dell'aggiornamento.
    expect(names).toContain(`${OFFLINE_CACHE_PREFIX}shell-v0@${SCOPE}`);
    expect(cacheOf(env, 'shell')).toHaveLength(2);
  });

  it('all\'attivazione parte lo scaricamento di musica ed effetti, una volta sola anche se lo chiede la pagina', async () => {
    const env = loadServiceWorker(MANIFEST);
    await env.fire('install', {});
    env.net.hits.length = 0;
    env.net.hold = true;
    await env.fire('activate', {});
    // L'attivazione non aspetta l'audio: è partito, ma la risposta del server non è ancora arrivata.
    await settle(() => oggHits(env.net) === 1);
    expect(mediaFiles(env)).toBe(0);
    // La pagina lo chiede mentre è già in corso: niente seconda passata.
    const asked = env.fire('message', { data: { type: 'warm-media' } });
    env.net.release();
    await asked;
    const [[, media]] = cacheOf(env, 'media');
    expect([...media.map.keys()].sort()).toEqual(MANIFEST.media.map((u) => abs(u)).sort());
    expect(env.net.hits.filter((u) => u.endsWith('.ogg')).sort()).toEqual(MANIFEST.media.map((u) => abs(u)).sort());
  });

  it('l\'audio si scarica dopo l\'attivazione anche se la pagina non manda nessun messaggio', async () => {
    const env = loadServiceWorker(MANIFEST);
    await env.fire('install', {});
    await env.fire('activate', {});
    await settle(() => mediaFiles(env) === MANIFEST.media.length);
    const [[, media]] = cacheOf(env, 'media');
    expect([...media.map.keys()].sort()).toEqual(MANIFEST.media.map((u) => abs(u)).sort());
    env.net.online = false;
    expect(await text(await env.fire('fetch', { request: request('./orbinaut_audio/jump.ogg') }))).toBe(body(abs('./orbinaut_audio/jump.ogg'), 1));
  });

  it('senza rete lo scaricamento dell\'audio si ferma senza errori; con «risparmio dati» non parte', async () => {
    const off = loadServiceWorker(MANIFEST);
    off.net.online = false;
    await expect(off.fire('message', { data: { type: 'warm-media' } })).resolves.toBeDefined();
    await off.fire('message', { data: { type: 'altro' } });
    const saver = loadServiceWorker(MANIFEST, { saveData: true });
    await saver.fire('message', { data: { type: 'warm-media' } });
    expect(saver.net.hits).toEqual([]);
  });
});

describe('Service worker: richieste', () => {
  it('senza rete la pagina e i file arrivano dalla copia salvata', async () => {
    const env = loadServiceWorker(MANIFEST);
    await env.fire('install', {});
    env.net.online = false;
    expect(await text(await env.fire('fetch', { request: page() }))).toBe(body(abs('./index.html'), 1));
    const js = await env.fire('fetch', { request: request('./assets/index-123.js?v=2') });
    expect(await text(js)).toBe(body(abs('./assets/index-123.js'), 1));
    const atlas = await env.fire('fetch', { request: request('./orbinaut/atlas.json') });
    expect(await text(atlas)).toBe(body(abs('./orbinaut/atlas.json'), 1));
  });

  it('con la rete pagina e file senza impronta arrivano dal server; quelli con l\'impronta dalla cache', async () => {
    const env = loadServiceWorker(MANIFEST);
    await env.fire('install', {});
    env.net.hits.length = 0;
    await env.fire('fetch', { request: page() });
    await env.fire('fetch', { request: request('./orbinaut/atlas.json') });
    await env.fire('fetch', { request: request('./assets/index-123.js') });
    expect(env.net.hits).toEqual([abs('./'), abs('./orbinaut/atlas.json')]);
  });

  it('se la rete non risponde entro 3 secondi usa la copia salvata; se la copia non c\'è aspetta la rete', async () => {
    vi.useFakeTimers();
    const env = loadServiceWorker(MANIFEST);
    await env.fire('install', {});
    env.net.hold = true;
    const slow = env.fire('fetch', { request: page() });
    await vi.advanceTimersByTimeAsync(OFFLINE_NET_TIMEOUT_MS);
    expect(await text(await slow)).toBe(body(abs('./index.html'), 1));
    env.net.release();
    env.net.hold = true;
    const fresh = env.fire('fetch', { request: request('./nuovo.png') });
    await vi.advanceTimersByTimeAsync(OFFLINE_NET_TIMEOUT_MS * 2);
    env.net.release();
    expect((await fresh).response!.ok).toBe(true);
  });

  it('un file non ancora salvato si scarica e la volta dopo funziona anche senza rete; l\'audio va nella sua cache', async () => {
    const env = loadServiceWorker(MANIFEST);
    await env.fire('install', {});
    expect((await env.fire('fetch', { request: request('./music/emerald.ogg') })).response!.ok).toBe(true);
    expect((await env.fire('fetch', { request: request('./orbinaut/nuovo.png?x=1') })).response!.ok).toBe(true);
    const [[, media]] = cacheOf(env, 'media');
    expect([...media.map.keys()]).toEqual([abs('./music/emerald.ogg')]);
    const [[, shell]] = cacheOf(env, 'shell');
    expect(shell.map.has(abs('./orbinaut/nuovo.png'))).toBe(true);
    env.net.online = false;
    expect(await text(await env.fire('fetch', { request: request('./music/emerald.ogg') }))).toBe(body(abs('./music/emerald.ogg'), 1));
  });

  it('aprire in una scheda un altro file del gioco (sw.js, un JSON) non prende il posto della pagina', async () => {
    const env = loadServiceWorker(MANIFEST);
    await env.fire('install', {});
    for (const other of ['./sw.js', './orbinaut/atlas.json', './sw.js?x=1']) {
      const r = await env.fire('fetch', { request: request(other, { mode: 'navigate' }) });
      expect(r.response).toBeUndefined();
    }
    // La pagina aperta con una query o col suo nome resta la pagina.
    expect((await env.fire('fetch', { request: request('./index.html?debug=1', { mode: 'navigate' }) })).response!.ok).toBe(true);
    env.net.online = false;
    expect(await text(await env.fire('fetch', { request: page() }))).toBe(body(abs('./index.html'), 1));
  });

  it('se il server è guasto (5xx) usa la copia salvata; senza copia passa la risposta del server', async () => {
    const env = loadServiceWorker(MANIFEST);
    await env.fire('install', {});
    env.net.broken.add(abs('./orbinaut/atlas.json'));
    env.net.broken.add(abs('./'));
    env.net.broken.add(abs('./orbinaut/mai-visto.png'));
    expect(await text(await env.fire('fetch', { request: request('./orbinaut/atlas.json') }))).toBe(body(abs('./orbinaut/atlas.json'), 1));
    expect(await text(await env.fire('fetch', { request: page() }))).toBe(body(abs('./index.html'), 1));
    expect((await env.fire('fetch', { request: request('./orbinaut/mai-visto.png') })).response!.status).toBe(503);
  });

  it('chiede al server se i file sono cambiati senza fidarsi della cache HTTP, e non riscrive quelli uguali', async () => {
    const env = loadServiceWorker(MANIFEST);
    await env.fire('install', {});
    await env.fire('activate', {});
    await settle(() => mediaFiles(env) === MANIFEST.media.length);
    env.net.cacheModes.length = 0;
    const stores = [...env.stores.values()];
    for (const c of stores) c.puts = 0;
    await env.fire('fetch', { request: request('./index.html', { mode: 'navigate' }) });
    await env.fire('fetch', { request: request('./orbinaut/atlas.json') });
    await env.fire('fetch', { request: request('./music/emerald.ogg') });
    expect(new Set(env.net.cacheModes)).toEqual(new Set(['no-cache']));
    expect(stores.reduce((n, c) => n + c.puts, 0)).toBe(0);
    // Dopo una pubblicazione il file cambia e si salva la copia nuova.
    env.net.version = 2;
    await env.fire('fetch', { request: request('./orbinaut/atlas.json') });
    expect(stores.reduce((n, c) => n + c.puts, 0)).toBe(1);
    env.net.online = false;
    expect(await text(await env.fire('fetch', { request: request('./orbinaut/atlas.json') }))).toBe(body(abs('./orbinaut/atlas.json'), 2));
  });

  it('le richieste parziali (range) le gestisce il browser, anche se il file è in cache', async () => {
    const env = loadServiceWorker(MANIFEST);
    await env.fire('message', { data: { type: 'warm-media' } });
    const headers = new Headers({ range: 'bytes=0-99' });
    const r = await env.fire('fetch', { request: request('./music/emerald.ogg', { headers }) });
    expect(r.response).toBeUndefined();
  });

  it('ignora le richieste che non sono GET o che vanno ad altri siti', async () => {
    const env = loadServiceWorker(MANIFEST);
    const post = await env.fire('fetch', { request: request('./api', { method: 'POST' }) });
    expect(post.response).toBeUndefined();
    const other = await env.fire('fetch', { request: { ...request('./x'), url: 'https://altro.test/x.js' } });
    expect(other.response).toBeUndefined();
  });
});

describe('Service worker: aggiornamenti', () => {
  const V1 = offlineManifest(files('index-v1'));
  const V2 = offlineManifest(files('index-v2'));
  const V3 = offlineManifest(files('index-v3'));

  it('dopo una pubblicazione la pagina nuova riceve grafica nuova, anche col service worker vecchio', async () => {
    const w = world();
    const v1 = loadServiceWorker(V1, { w });
    await v1.fire('install', {});
    await v1.fire('activate', {});
    w.net.version = 2;
    // Il service worker vecchio è ancora attivo: pagina e atlante devono essere della versione 2.
    expect(await text(await v1.fire('fetch', { request: page() }))).toBe(body(abs('./'), 2));
    expect(await text(await v1.fire('fetch', { request: request('./orbinaut/atlas.json') }))).toBe(body(abs('./orbinaut/atlas.json'), 2));
  });

  it('v1 → v2 → v3: offline tutto è della versione attiva, la precedente resta per le schede aperte, l\'audio non si riscarica', async () => {
    const w = world();
    const v1 = loadServiceWorker(V1, { w });
    await v1.fire('install', {});
    await v1.fire('activate', {});
    await v1.fire('message', { data: { type: 'warm-media' } });
    const mediaBefore = cacheOf(v1, 'media').map(([k]) => k);

    w.net.version = 2;
    const v2 = loadServiceWorker(V2, { w });
    await v2.fire('install', {});
    await v2.fire('activate', {});
    w.net.hits.length = 0;
    await v2.fire('message', { data: { type: 'warm-media' } });
    // Audio uguale: stessa cache, niente da riscaricare.
    expect(cacheOf(v2, 'media').map(([k]) => k)).toEqual(mediaBefore);
    expect(w.net.hits).toEqual([]);

    w.net.online = false;
    expect(await text(await v2.fire('fetch', { request: page() }))).toBe(body(abs('./index.html'), 2));
    expect(await text(await v2.fire('fetch', { request: request('./orbinaut/atlas.json') }))).toBe(body(abs('./orbinaut/atlas.json'), 2));
    // Una scheda aperta con la versione 1 può ancora caricare i suoi file con l'impronta.
    expect(await text(await v2.fire('fetch', { request: request('./assets/index-v1.js') }))).toBe(body(abs('./assets/index-v1.js'), 1));

    w.net.online = true;
    w.net.version = 3;
    const v3 = loadServiceWorker(V3, { w });
    await v3.fire('install', {});
    await v3.fire('activate', {});
    // Restano solo la versione 3 e la 2.
    expect(cacheOf(v3, 'shell').map(([k]) => k).sort()).toEqual(
      [`${OFFLINE_CACHE_PREFIX}shell-${V2.shellVersion}@${SCOPE}`, `${OFFLINE_CACHE_PREFIX}shell-${V3.shellVersion}@${SCOPE}`].sort()
    );
    w.net.online = false;
    expect(await text(await v3.fire('fetch', { request: page() }))).toBe(body(abs('./index.html'), 3));
    await expect(v3.fire('fetch', { request: request('./assets/index-v1.js') })).rejects.toThrow();
  });

  it('se cambia l\'audio, la versione nuova lo riscarica da sola e cancella quello vecchio', async () => {
    const w = world();
    const v1 = loadServiceWorker(V1, { w });
    await v1.fire('install', {});
    await v1.fire('activate', {});
    await v1.fire('message', { data: { type: 'warm-media' } });
    const newAudio = offlineManifest(files('index-v1').map((f) => (f.path.endsWith('.ogg') ? { ...f, hash: 'nuovo' } : f)));
    w.net.version = 2;
    const v2 = loadServiceWorker(newAudio, { w });
    await v2.fire('install', {});
    w.net.hits.length = 0;
    await v2.fire('activate', {});
    // Nessun messaggio dalla pagina: basta l'attivazione.
    await settle(() => mediaFiles(v2) === newAudio.media.length);
    expect(oggHits(w.net)).toBe(newAudio.media.length);
    const media = cacheOf(v2, 'media');
    expect(media.map(([k]) => k)).toEqual([`${OFFLINE_CACHE_PREFIX}media-${newAudio.mediaVersion}@${SCOPE}`]);
    w.net.online = false;
    expect(await text(await v2.fire('fetch', { request: request('./music/emerald.ogg') }))).toBe(body(abs('./music/emerald.ogg'), 2));
  });

  it('due copie del gioco sullo stesso dominio non si cancellano le cache a vicenda', async () => {
    const w = world();
    const a = loadServiceWorker(V1, { w, scope: `${ORIGIN}/copia-a/` });
    await a.fire('install', {});
    await a.fire('activate', {});
    const b = loadServiceWorker(V2, { w, scope: `${ORIGIN}/copia-b/` });
    await b.fire('install', {});
    await b.fire('activate', {});
    expect(cacheOf(b, 'shell', `${ORIGIN}/copia-a/`)).toHaveLength(1);
    expect(cacheOf(b, 'shell', `${ORIGIN}/copia-b/`)).toHaveLength(1);
  });
});

describe('Registrazione del service worker', () => {
  const env = { prod: true, hasServiceWorker: true, protocol: 'https:', hostname: 'esempio.github.io' };
  it('solo nella versione pubblicata, su https o in locale', () => {
    expect(shouldRegisterOffline(env)).toBe(true);
    expect(shouldRegisterOffline({ ...env, prod: false })).toBe(false);
    expect(shouldRegisterOffline({ ...env, hasServiceWorker: false })).toBe(false);
    expect(shouldRegisterOffline({ ...env, protocol: 'http:' })).toBe(false);
    expect(shouldRegisterOffline({ ...env, protocol: 'http:', hostname: 'localhost' })).toBe(true);
    expect(shouldRegisterOffline({ ...env, protocol: 'file:', hostname: '' })).toBe(false);
  });

  function fakeBrowser(over: Partial<OfflineDeps> = {}) {
    const posts: string[] = [];
    const registered: string[] = [];
    const unregistered: string[] = [];
    const listeners: Array<() => void> = [];
    const worker = (name: string) => ({ scriptURL: `${SCOPE}${name}`, postMessage: (m: { type: string }) => posts.push(`${name}:${m.type}`) });
    const regs = [worker('sw.js'), worker('altro-worker.js')].map((active) => ({
      active,
      unregister: async () => {
        unregistered.push(active.scriptURL);
        return true;
      },
    }));
    const container = {
      controller: worker('sw.js') as ReturnType<typeof worker> | null,
      ready: Promise.resolve(regs[0]),
      register: async (url: string) => {
        registered.push(url);
      },
      addEventListener: (_type: 'controllerchange', fn: () => void) => listeners.push(fn),
      getRegistrations: async () => regs,
    };
    let onLoad: (() => void) | null = null;
    const deps: OfflineDeps = {
      prod: true,
      serviceWorker: container,
      saveData: false,
      protocol: 'https:',
      hostname: 'esempio.github.io',
      documentReady: false,
      onLoad: (fn) => {
        onLoad = fn;
      },
      ...over,
    };
    return { deps, posts, registered, unregistered, listeners, container, load: () => onLoad?.() };
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('nella versione pubblicata registra sw.js a pagina caricata e chiede l\'audio, anche dopo un aggiornamento', async () => {
    const b = fakeBrowser();
    setupOffline(b.deps);
    expect(b.registered).toEqual([]);
    b.load();
    await flush();
    expect(b.registered).toEqual(['./sw.js']);
    expect(b.posts).toEqual(['sw.js:warm-media']);
    // Arriva la versione nuova: la richiesta va anche a lei.
    b.listeners.forEach((fn) => fn());
    expect(b.posts).toEqual(['sw.js:warm-media', 'sw.js:warm-media']);
  });

  it('con «risparmio dati» registra ma non chiede l\'audio', async () => {
    const b = fakeBrowser({ saveData: true, documentReady: true });
    setupOffline(b.deps);
    await flush();
    expect(b.registered).toEqual(['./sw.js']);
    b.listeners.forEach((fn) => fn());
    expect(b.posts).toEqual([]);
  });

  it('in sviluppo non registra niente e toglie solo il service worker del gioco rimasto da una prova', async () => {
    const b = fakeBrowser({ prod: false, documentReady: true, protocol: 'http:', hostname: 'localhost' });
    setupOffline(b.deps);
    await flush();
    expect(b.registered).toEqual([]);
    expect(b.unregistered).toEqual([`${SCOPE}sw.js`]);
  });

  it('su http non locale non fa niente', async () => {
    const b = fakeBrowser({ protocol: 'http:', hostname: 'esempio.it', documentReady: true });
    setupOffline(b.deps);
    await flush();
    expect(b.registered).toEqual([]);
    expect(b.unregistered).toEqual([]);
  });
});
