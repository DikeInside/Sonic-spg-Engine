/**
 * La capsula degli animali che si rompe, a fine Act 2. Tutto dipende solo dai fotogrammi passati dalla pressione del
 * pulsante (`CapsuleObj.openTimer`): niente stato in più, niente numeri casuali, lo stesso disegno a ogni partita.
 *
 * La sequenza: il pulsante si abbassa e la capsula trema, con tre piccoli scoppi sulla gabbia; poi si spacca. Le due metà
 * del coperchio, il pulsante, il palo e i quattro pezzi degli sportelli volano via con la gravità, girando a scatti di 90°
 * (pixel sempre dritti); resta la base. Gli animali saltano fuori in tre ondate.
 *
 * Coordinate relative al piede della capsula (`cap.x`, `cap.y`): lo sprite `spr_capsule` (64×64) occupa le y da -64 a 0.
 */

/** Fotogramma (di `openTimer`) in cui la capsula si spacca. */
export const CAPSULE_BREAK_FRAME = 24;

/** Gravità dei pezzi, in px per fotogramma al quadrato. */
export const CAPSULE_SHARD_GRAVITY = 0.25;

/**
 * Fotogrammi, dopo la rottura, entro cui tutti i pezzi sono caduti fuori dallo schermo: come nei classici cadono davanti
 * al terreno e spariscono sotto il bordo (`CAPSULE_SHARD_FLOOR_OUT` px sotto il piede).
 */
export const CAPSULE_SHARD_FRAMES = 80;
export const CAPSULE_SHARD_FLOOR_OUT = 176;

/** Piccoli scoppi sulla gabbia mentre la capsula trema: fotogramma e posizione. */
export const CAPSULE_BOOMS: ReadonlyArray<{ t: number; dx: number; dy: number }> = [
  { t: 6, dx: -18, dy: -44 },
  { t: 12, dx: 16, dy: -30 },
  { t: 18, dx: -4, dy: -54 },
];

/** Ondate di animali dalla capsula rotta: fotogramma e quanti. */
export const CAPSULE_ANIMAL_WAVES: ReadonlyArray<{ t: number; count: number }> = [
  { t: CAPSULE_BREAK_FRAME, count: 5 },
  { t: CAPSULE_BREAK_FRAME + 8, count: 4 },
  { t: CAPSULE_BREAK_FRAME + 16, count: 3 },
];

/** Altezza (dal piede) della base che resta dopo la rottura: le righe 40..63 dello sprite. */
export const CAPSULE_BASE_HEIGHT = 24;

export type CapsuleShardSprite = 'spr_capsule' | 'spr_capsule_gate' | 'spr_capsule_button';

export interface CapsuleShard {
  sprite: CapsuleShardSprite;
  /** Rettangolo dentro il primo fotogramma dello sprite: x, y, larghezza, altezza. */
  src: readonly [number, number, number, number];
  /** Centro del pezzo al momento della rottura, relativo al piede della capsula. */
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  /** Quarti di giro per fotogramma (con segno). */
  spin: number;
}

/** Il pulsante premuto ha il centro a y -58; il coperchio occupa le righe 0..15 (y -64..-49). */
export const CAPSULE_SHARDS: readonly CapsuleShard[] = [
  { sprite: 'spr_capsule', src: [0, 0, 32, 16], x0: -16, y0: -56, vx: -1.6, vy: -4.6, spin: -0.09 },
  { sprite: 'spr_capsule', src: [32, 0, 32, 16], x0: 16, y0: -56, vx: 1.7, vy: -4.9, spin: 0.09 },
  { sprite: 'spr_capsule_button', src: [0, 0, 32, 16], x0: 0, y0: -58, vx: 0.4, vy: -6.4, spin: 0.12 },
  { sprite: 'spr_capsule', src: [27, 16, 10, 24], x0: 0, y0: -36, vx: -0.7, vy: -3.4, spin: -0.07 },
  { sprite: 'spr_capsule_gate', src: [0, 0, 16, 24], x0: -24, y0: -38, vx: -2.6, vy: -3.4, spin: -0.11 },
  { sprite: 'spr_capsule_gate', src: [16, 0, 16, 24], x0: -8, y0: -38, vx: -1.2, vy: -5.1, spin: -0.06 },
  { sprite: 'spr_capsule_gate', src: [32, 0, 16, 24], x0: 8, y0: -38, vx: 1.1, vy: -5.0, spin: 0.07 },
  { sprite: 'spr_capsule_gate', src: [48, 0, 16, 24], x0: 24, y0: -38, vx: 2.7, vy: -3.6, spin: 0.12 },
];

/** True se la capsula aperta è già rotta (si disegnano la base e i pezzi). */
export function capsuleBroken(openTimer: number): boolean {
  return openTimer >= CAPSULE_BREAK_FRAME;
}

/** Spostamento orizzontale della capsula che trema prima di rompersi: un pixel a destra e a sinistra. */
export function capsuleShake(openTimer: number): number {
  if (openTimer <= 0 || openTimer >= CAPSULE_BREAK_FRAME) return 0;
  return (openTimer >> 1) & 1 ? 1 : -1;
}

/**
 * Dove è un pezzo `t` fotogrammi dopo la rottura: centro relativo al piede e rotazione in quarti di giro interi.
 * Null prima della rottura e quando il pezzo è uscito dallo schermo, sotto il terreno.
 */
export function capsuleShardPose(s: CapsuleShard, t: number): { x: number; y: number; quarterTurns: number } | null {
  if (t < 0 || t > CAPSULE_SHARD_FRAMES) return null;
  const x = s.x0 + s.vx * t;
  const y = s.y0 + s.vy * t + 0.5 * CAPSULE_SHARD_GRAVITY * t * t;
  if (y > CAPSULE_SHARD_FLOOR_OUT) return null;
  return { x: Math.round(x), y: Math.round(y), quarterTurns: Math.trunc(s.spin * t) || 0 };
}
