/**
 * Disegno interpolato sugli schermi oltre 60 Hz (Milestone 8, punto 12). La fisica resta a 60 passi al secondo;
 * fra un passo e l'altro lo schermo a 120 o 144 Hz mostrerebbe due o tre volte la stessa immagine, e lo scorrimento
 * sembrerebbe a scatti. Si disegnano invece camera ed eroi a metà strada fra il passo prima e quello dopo, secondo
 * quanto tempo è passato (`alpha`, da 0 a 1). Sui 60 Hz non cambia niente.
 */

/** Sopra questa frequenza (Hz) si interpola. */
export const INTERP_MIN_HZ = 66;
/** Uno spostamento più lungo di questo in un passo è un salto (rinascita, cambio di Act): non si interpola. */
export const INTERP_MAX_JUMP = 64;

/** Misura la frequenza dello schermo con una media mobile della durata dei frame. */
export class RefreshMeter {
  /** Durata media di un frame, in ms (si parte dai 60 Hz). */
  avgMs = 1000 / 60;

  /** Un frame durato `dtMs`: le pause lunghe (scheda nascosta, caricamenti) non contano. */
  sample(dtMs: number): void {
    if (!(dtMs > 0) || dtMs > 50) return;
    this.avgMs += (dtMs - this.avgMs) * 0.05;
  }

  get hz(): number {
    return 1000 / this.avgMs;
  }

  /** true se lo schermo va abbastanza veloce da valere la pena di interpolare. */
  get highRefresh(): boolean {
    return this.hz >= INTERP_MIN_HZ;
  }
}

/** Punto fra `prev` e `cur` (alpha 0 = prev, 1 = cur); se il passo è un salto, `cur`. */
export function lerpPoint(prev: number, cur: number, alpha: number): number {
  if (!Number.isFinite(prev) || Math.abs(cur - prev) > INTERP_MAX_JUMP) return cur;
  const a = Math.max(0, Math.min(1, alpha));
  return prev + (cur - prev) * a;
}

/** Qualcosa con una posizione, come la camera o un eroe. */
export interface Positioned {
  x: number;
  y: number;
}

/**
 * Posizioni del passo prima, da `capture` (chiamata prima di ogni passo di fisica). `apply` sposta gli oggetti a metà
 * strada per il disegno e restituisce come rimetterli: va chiamata subito dopo il disegno, prima del passo seguente.
 */
export class FrameInterpolator {
  private prev = new Map<Positioned, { x: number; y: number }>();

  capture(items: readonly (Positioned | null | undefined)[]): void {
    this.prev.clear();
    for (const it of items) if (it) this.prev.set(it, { x: it.x, y: it.y });
  }

  apply(items: readonly (Positioned | null | undefined)[], alpha: number): () => void {
    const saved: Array<[Positioned, number, number]> = [];
    for (const it of items) {
      if (!it) continue;
      const p = this.prev.get(it);
      if (!p) continue;
      saved.push([it, it.x, it.y]);
      it.x = lerpPoint(p.x, it.x, alpha);
      it.y = lerpPoint(p.y, it.y, alpha);
    }
    return () => {
      for (const [it, x, y] of saved) {
        it.x = x;
        it.y = y;
      }
    };
  }
}
