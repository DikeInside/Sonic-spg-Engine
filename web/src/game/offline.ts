/**
 * Gioco offline: registra il service worker scritto dal build (dist/sw.js, vedi src/build/serviceWorker.ts).
 * In sviluppo non lo registra, e toglie quello rimasto da una prova della versione pubblicata sullo
 * stesso indirizzo, così il server di Vite resta sempre aggiornato.
 */

interface OfflineEnv {
  prod: boolean;
  hasServiceWorker: boolean;
  protocol: string;
  hostname: string;
}

/** Il service worker serve solo nella versione pubblicata, su https o in locale. */
export function shouldRegisterOffline(env: OfflineEnv): boolean {
  if (!env.prod || !env.hasServiceWorker) return false;
  if (env.protocol === 'https:') return true;
  return env.protocol === 'http:' && (env.hostname === 'localhost' || env.hostname === '127.0.0.1' || env.hostname === '[::1]');
}

interface WorkerLike {
  postMessage(message: unknown): void;
  scriptURL?: string;
}

interface RegistrationLike {
  active?: WorkerLike | null;
  waiting?: WorkerLike | null;
  installing?: WorkerLike | null;
  unregister(): Promise<boolean>;
}

interface ServiceWorkerContainerLike {
  register(url: string): Promise<unknown>;
  readonly ready: Promise<RegistrationLike>;
  readonly controller: WorkerLike | null;
  addEventListener(type: 'controllerchange', listener: () => void): void;
  getRegistrations(): Promise<readonly RegistrationLike[]>;
}

/** Quello che serve dal browser (nei test si passa un ambiente finto). */
export interface OfflineDeps {
  prod: boolean;
  serviceWorker: ServiceWorkerContainerLike | undefined;
  saveData: boolean;
  protocol: string;
  hostname: string;
  documentReady: boolean;
  onLoad(listener: () => void): void;
}

const WARM = { type: 'warm-media' } as const;
const isOurWorker = (reg: RegistrationLike) =>
  /\/sw\.js$/.test((reg.active ?? reg.waiting ?? reg.installing)?.scriptURL ?? '');

export function setupOffline(deps: OfflineDeps): void {
  const sw = deps.serviceWorker;
  if (!sw) return;
  const ok = shouldRegisterOffline({ prod: deps.prod, hasServiceWorker: true, protocol: deps.protocol, hostname: deps.hostname });
  if (!ok) {
    if (!deps.prod) {
      // Sviluppo: un service worker rimasto da una prova di dist/ servirebbe file vecchi.
      sw.getRegistrations()
        .then((regs) => Promise.all(regs.filter(isOurWorker).map((reg) => reg.unregister())))
        .catch(() => undefined);
    }
    return;
  }
  const start = () => {
    // Musica ed effetti in sottofondo, tranne con «risparmio dati» attivo. Dopo un aggiornamento
    // la richiesta va anche alla versione nuova, che ha una cache tutta sua.
    if (!deps.saveData) sw.addEventListener('controllerchange', () => sw.controller?.postMessage(WARM));
    sw.register('./sw.js')
      .then(() => sw.ready)
      .then((reg) => {
        if (!deps.saveData) reg.active?.postMessage(WARM);
      })
      .catch(() => {
        // Senza service worker il gioco funziona lo stesso, solo non offline.
      });
  };
  if (deps.documentReady) start();
  else deps.onLoad(start);
}

export function registerOfflineSupport(): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  const env = (import.meta as unknown as { env?: { PROD?: boolean } }).env;
  setupOffline({
    prod: env?.PROD === true,
    serviceWorker: 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
    saveData: (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true,
    protocol: location.protocol,
    hostname: location.hostname,
    documentReady: document.readyState === 'complete',
    onLoad: (listener) => window.addEventListener('load', listener, { once: true }),
  });
}
