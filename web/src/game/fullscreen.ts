/**
 * Schermo intero: API Fullscreen standard più il prefisso webkit (Safari, iPadOS).
 * Su iPhone Safari il fullscreen degli elementi non esiste: lì i pulsanti restano nascosti
 * e resta valida l'aggiunta alla schermata Home (meta `apple-mobile-web-app-capable`).
 */

type FsDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FsElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

/** `lock`/`unlock` non sono più nei tipi DOM di TypeScript: li descriviamo a mano. */
interface LockableOrientation {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
}

/** Un tocco può generare sia `touchend` sia `click`: un solo cambio per gesto. */
const TOGGLE_DEBOUNCE_MS = 400;
let lastToggleAt = Number.NEGATIVE_INFINITY;

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FsDocument;
  const el = document.documentElement as FsElement;
  return Boolean(
    (doc.fullscreenEnabled && typeof el.requestFullscreen === 'function') ||
      (doc.webkitFullscreenEnabled && typeof el.webkitRequestFullscreen === 'function')
  );
}

export function isFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FsDocument;
  return Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

/** Media query dell'app già a tutto schermo (web app installata con `display: fullscreen`, o F11). */
function fullscreenDisplayQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia('(display-mode: fullscreen)');
}

/**
 * Vero quando la finestra è già a tutto schermo senza l'API Fullscreen, cioè l'app installata
 * aperta dalla schermata Home: lì il pulsante non avrebbe nulla da fare. Con l'API attiva la query
 * risponde `fullscreen` anche nel browser, per questo quel caso è escluso.
 */
export function isAppFullscreen(): boolean {
  return Boolean(fullscreenDisplayQuery()?.matches) && !isFullscreen();
}

/** Va chiamata dentro un gesto dell'utente (tap, click, tasto), come richiede il browser. */
export function toggleFullscreen(): void {
  if (!isFullscreenSupported() || isAppFullscreen()) return;
  const now = performance.now();
  if (now - lastToggleAt < TOGGLE_DEBOUNCE_MS) return;
  lastToggleAt = now;
  if (isFullscreen()) exitFullscreen();
  else enterFullscreen();
}

function screenOrientation(): LockableOrientation | undefined {
  if (typeof screen === 'undefined') return undefined;
  return screen.orientation as unknown as LockableOrientation | undefined;
}

function enterFullscreen(): void {
  const el = document.documentElement as FsElement;
  try {
    const result = el.requestFullscreen
      ? el.requestFullscreen({ navigationUI: 'hide' })
      : el.webkitRequestFullscreen?.();
    Promise.resolve(result).then(
      () => {
        // Su Android il gioco si gira in orizzontale; dove non è permesso non succede nulla.
        screenOrientation()?.lock?.('landscape').catch(() => {});
      },
      () => {}
    );
  } catch {
    // Richiesta rifiutata dal browser: la pagina resta com'è.
  }
}

function exitFullscreen(): void {
  const doc = document as FsDocument;
  try {
    screenOrientation()?.unlock?.();
  } catch {
    // Nessun blocco attivo.
  }
  try {
    const result = doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.();
    Promise.resolve(result).catch(() => {});
  } catch {
    // Già uscito.
  }
}

/**
 * Collega i pulsanti `[data-fullscreen]`: li nasconde dove l'API manca, gestisce il click
 * (mouse e tastiera) e tiene allineati icona, etichetta e `body.is-fullscreen`.
 * I tocchi sul pulsante dei controlli touch arrivano invece da `InputManager`.
 */
export function bindFullscreenButtons(): void {
  if (typeof document === 'undefined') return;
  const buttons = Array.from(document.querySelectorAll<HTMLElement>('[data-fullscreen]'));
  if (!isFullscreenSupported()) {
    for (const b of buttons) b.hidden = true;
    return;
  }

  const sync = () => {
    const on = isFullscreen();
    const appFullscreen = isAppFullscreen();
    document.body.classList.toggle('is-fullscreen', on);
    const text = on ? 'Esci da schermo intero' : 'Schermo intero';
    for (const b of buttons) {
      b.hidden = appFullscreen;
      b.setAttribute('aria-pressed', String(on));
      const label = b.querySelector<HTMLElement>('.fs-label');
      if (label) label.textContent = text;
      else b.setAttribute('aria-label', text);
    }
  };

  for (const b of buttons) {
    b.addEventListener('click', (e) => {
      e.preventDefault();
      toggleFullscreen();
      // Senza blur, Spazio/Invio (salto e conferma) riattiverebbero il pulsante.
      b.blur();
    });
  }
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  fullscreenDisplayQuery()?.addEventListener?.('change', sync);
  sync();
}
