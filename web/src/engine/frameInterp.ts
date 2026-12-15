/**
 * Disegno interpolato sugli schermi oltre 60 Hz (Milestone 8, punto 12). La fisica resta a 60 passi al secondo;
 * fra un passo e l'altro lo schermo a 120 o 144 Hz mostrerebbe due o tre volte la stessa immagine, e lo scorrimento
 * sembrerebbe a scatti. Si disegnano invece camera, eroi e oggetti mobili a metà strada fra il passo prima e quello dopo, secondo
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

/**
 * Oggetti del livello che si muovono (come li tiene `LevelObjects`): si interpolano con camera ed eroi, così chi sta
 * su una piattaforma mobile non trema rispetto a lei e i nemici scorrono lisci come il resto.
 */
export interface MovingObjectLists {
  rings: readonly Positioned[];
  movingPlatforms: readonly Positioned[];
  swingingPlatforms: readonly Positioned[];
  pushBlocks: readonly Positioned[];
  waterBubbles: readonly Positioned[];
  enemies: readonly Positioned[];
  projectiles: readonly Positioned[];
  critters: readonly Positioned[];
  pluginBadniks: readonly { inst: Positioned | null }[];
  pluginGimmicks: readonly { inst: Positioned | null }[];
  boss: (Positioned & { ballX?: number; ballY?: number }) | null;
  signpost: Positioned | null;
}

/** La palla del boss (`ballX`/`ballY`) vista come un punto: sempre lo stesso oggetto per lo stesso boss. */
const ballViews = new WeakMap<object, Positioned>();
function ballView(b: { ballX?: number; ballY?: number }): Positioned | null {
  if (b.ballX === undefined || b.ballY === undefined) return null;
  let v = ballViews.get(b);
  if (!v) {
    v = {
      get x() {
        return b.ballX ?? 0;
      },
      set x(n: number) {
        b.ballX = n;
      },
      get y() {
        return b.ballY ?? 0;
      },
      set y(n: number) {
        b.ballY = n;
      },
    };
    ballViews.set(b, v);
  }
  return v;
}

/** Tutti i punti mobili degli oggetti del livello, da passare a `capture` e `apply` insieme a camera ed eroi. */
export function movingObjectTargets(o: MovingObjectLists): Positioned[] {
  const out: Positioned[] = [];
  const lists = [
    o.rings,
    o.movingPlatforms,
    o.swingingPlatforms,
    o.pushBlocks,
    o.waterBubbles,
    o.enemies,
    o.projectiles,
    o.critters,
  ];
  for (const list of lists) for (const it of list) out.push(it);
  for (const b of o.pluginBadniks) if (b.inst) out.push(b.inst);
  for (const g of o.pluginGimmicks) if (g.inst) out.push(g.inst);
  if (o.boss) {
    out.push(o.boss);
    const ball = ballView(o.boss);
    if (ball) out.push(ball);
  }
  if (o.signpost) out.push(o.signpost);
  return out;
}
