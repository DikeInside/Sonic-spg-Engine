/**
 * Pixel-art del ponte di assi che crolla (Milestone 7): assi di legno chiaro su due funi.
 * Le funi corrono per tutta la luce del ponte, anche dove le assi sono cadute: così il vuoto si legge subito.
 * Pixel interi, quattro tinte per le assi e una per le funi.
 */

/** Spessore disegnato di un'asse (la collisione è il piano in cima). */
export const PLANK_ART_DEPTH = 6;

const WOOD_LIGHT = '#d8a060';
const WOOD = '#a8682c';
const WOOD_DARK = '#6a3a14';
const NAIL = '#f0e0b8';
const ROPE = '#4a2c12';

/** Le due funi sotto le assi, da `left` per `width` px, con il piano in `top` (coordinate dello schermo). */
export function drawPlankRopes(ctx: CanvasRenderingContext2D, left: number, top: number, width: number): void {
  ctx.fillStyle = ROPE;
  ctx.fillRect(left, top + 1, width, 1);
  ctx.fillRect(left, top + 4, width, 1);
}

/**
 * Un'asse larga 16 px con l'angolo in alto a sinistra in (`sx`, `sy`); `index` alterna la venatura,
 * così una fila di assi non sembra stampata.
 */
export function drawPlank(ctx: CanvasRenderingContext2D, sx: number, sy: number, index: number): void {
  ctx.fillStyle = WOOD;
  ctx.fillRect(sx, sy, 15, PLANK_ART_DEPTH);
  ctx.fillStyle = WOOD_LIGHT;
  ctx.fillRect(sx, sy, 15, 1);
  ctx.fillStyle = WOOD_DARK;
  ctx.fillRect(sx, sy + PLANK_ART_DEPTH - 1, 15, 1);
  ctx.fillRect(sx + 14, sy + 1, 1, PLANK_ART_DEPTH - 2);
  // venatura
  ctx.fillRect(index % 2 === 0 ? sx + 3 : sx + 8, sy + 3, 4, 1);
  // chiodi sulle funi
  ctx.fillStyle = NAIL;
  ctx.fillRect(sx + 2, sy + 1, 1, 1);
  ctx.fillRect(sx + 11, sy + 4, 1, 1);
}
