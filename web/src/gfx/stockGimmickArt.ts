import type { GimmickInstance } from '../game/plugins';
import {
  type CorkscrewData,
  type DoorData,
  type PathPlatformData,
  type PathPoint,
  type PathTubeData,
  type Spring8Data,
  type SwitchData,
  type WaterCurrentData,
  corkscrewRadius,
  corkscrewStrands,
  doorTopY,
  platformTopY,
  switchTopY,
} from '../game/stockGimmicks';
import { SPRING_PADS, springLook } from './springArt';

/**
 * Pixel art dei gimmick di serie (vedi stockGimmicks.ts): rettangoli a pixel interi, poche tinte per oggetto. Ogni
 * disegno regge anche lo stato iniziale, perché l'editor disegna gli oggetti senza farli muovere.
 */

const OUTLINE = '#1a1620';

function px(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Linea di quadratini `size`×`size`; con `gap` > 0 tratteggiata (un quadratino ogni `gap` px). */
function pxLine(ctx: CanvasRenderingContext2D, color: string, x0: number, y0: number, x1: number, y1: number, size = 1, gap = 0): void {
  ctx.fillStyle = color;
  const len = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  const steps = Math.max(1, Math.round(len / Math.max(1, gap)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    ctx.fillRect(Math.round(x0 + (x1 - x0) * t - size / 2), Math.round(y0 + (y1 - y0) * t - size / 2), size, size);
  }
}

/** Punto del mondo in coordinate dello schermo, dato dove sta l'oggetto sullo schermo. */
function toScreen(g: GimmickInstance, sx: number, sy: number, p: PathPoint): PathPoint {
  return { x: p.x - g.x + sx, y: p.y - g.y + sy };
}

// ===========================================================================
// Molla in 8 direzioni
// ===========================================================================

/**
 * Con i colori delle molle del bioma (springArt.ts): corpo e spirale del bioma, cuscinetto rosso o giallo come le molle
 * classiche; fuori da Emerald anche una riga del segno del bioma sotto il bordo chiaro.
 */
export function drawSpring8(ctx: CanvasRenderingContext2D, g: GimmickInstance, sx: number, sy: number, _tick = 0, biome?: string): void {
  const d = g.data as unknown as Spring8Data;
  const look = springLook(biome);
  const OUTLINE = look.outline;
  const [, pad, shine] = SPRING_PADS[d.power >= 13 ? 'red' : 'yellow'];
  const push = d.anim > 5 ? 5 : d.anim > 0 ? 3 : 0;
  const { fx, fy, halfW, halfH } = d;
  // Corpo: una scatola del materiale del bioma con il bordo.
  px(ctx, OUTLINE, sx - halfW, sy - halfH, halfW * 2, halfH * 2);
  px(ctx, look.base[1], sx - halfW + 1, sy - halfH + 1, halfW * 2 - 2, halfH * 2 - 2);
  px(ctx, look.base[2], sx - halfW + 1, sy - halfH + 1, halfW * 2 - 2, 2);
  if (look.motif !== 'classic') px(ctx, look.motifColors[0], sx - halfW + 1, sy - halfH + 3, halfW * 2 - 2, 1);
  if (fx === 0 || fy === 0) {
    // Molla dritta: il cuscinetto colorato sulla faccia che spinge, staccato dalla spirale quando scatta.
    const thick = 5;
    if (fx === 0) {
      const faceY = fy < 0 ? sy - halfH : sy + halfH;
      const py = fy < 0 ? faceY - push - thick + 2 : faceY + push - 2;
      if (push > 0) for (let i = 0; i < push; i += 2) px(ctx, look.coil[1], sx - 6 + (i % 4), fy < 0 ? faceY - i - 2 : faceY + i, 12, 1);
      px(ctx, OUTLINE, sx - halfW, py, halfW * 2, thick);
      px(ctx, pad, sx - halfW + 1, py + 1, halfW * 2 - 2, thick - 2);
      px(ctx, shine, sx - halfW + 2, py + 1, halfW * 2 - 4, 1);
    } else {
      const faceX = fx > 0 ? sx + halfW : sx - halfW;
      const qx = fx > 0 ? faceX + push - 2 : faceX - push - thick + 2;
      if (push > 0) for (let i = 0; i < push; i += 2) px(ctx, look.coil[1], fx > 0 ? faceX + i : faceX - i - 2, sy - 6 + (i % 4), 1, 12);
      px(ctx, OUTLINE, qx, sy - halfH, thick, halfH * 2);
      px(ctx, pad, qx + 1, sy - halfH + 1, thick - 2, halfH * 2 - 2);
      px(ctx, shine, qx + 1, sy - halfH + 2, 1, halfH * 2 - 4);
    }
    return;
  }
  // Molla diagonale: cuscinetto obliquo sulla faccia che spinge (perpendicolare alla direzione).
  const tx = -fy;
  const ty = fx;
  const cx = sx + fx * (3 + push);
  const cy = sy + fy * (3 + push);
  pxLine(ctx, OUTLINE, cx - tx * 11, cy - ty * 7, cx + tx * 11, cy + ty * 7, 6);
  pxLine(ctx, pad, cx - tx * 10, cy - ty * 6, cx + tx * 10, cy + ty * 6, 4);
  pxLine(ctx, shine, cx - tx * 9 + fx, cy - ty * 5 + fy, cx + tx * 9 + fx, cy + ty * 5 + fy, 1);
}

// ===========================================================================
// Piattaforma su un percorso
// ===========================================================================

export function drawPathPlatform(ctx: CanvasRenderingContext2D, g: GimmickInstance, sx: number, sy: number): void {
  const d = g.data as unknown as PathPlatformData;
  // Il binario: puntini lungo il percorso (anche il tratto che chiude il giro).
  const pts = d.points.map((p) => toScreen(g, sx, sy, p));
  const n = d.closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    pxLine(ctx, '#3a3e4c', a.x, a.y, b.x, b.y, 2, 6);
  }
  for (const p of pts) px(ctx, '#5a6072', p.x - 2, p.y - 2, 4, 4);
  // La piattaforma: piano chiaro, fianco con le strisce gialle e il cuscinetto del binario sotto.
  const top = sy + (platformTopY(g) - g.y);
  const w = d.halfW * 2;
  const x0 = sx - d.halfW;
  px(ctx, OUTLINE, x0, top, w, 12);
  px(ctx, '#d0d6e4', x0 + 1, top + 1, w - 2, 3);
  px(ctx, '#7a8296', x0 + 1, top + 4, w - 2, 6);
  for (let x = x0 + 3; x < x0 + w - 4; x += 8) px(ctx, '#f0b030', x, top + 5, 4, 4);
  px(ctx, OUTLINE, sx - 5, top + 11, 10, 4);
  px(ctx, '#9aa2b6', sx - 4, top + 12, 8, 2);
  if (d.channel >= 0) px(ctx, '#ffd820', sx - 1, top + 1, 2, 2);
}

// ===========================================================================
// Tubo
// ===========================================================================

function drawTubeMouth(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  px(ctx, OUTLINE, x - 13, y - 13, 26, 26);
  px(ctx, '#3a5a78', x - 12, y - 12, 24, 24);
  px(ctx, '#10202c', x - 9, y - 9, 18, 18);
  px(ctx, '#8ad0f0', x - 12, y - 12, 24, 2);
}

export function drawPathTube(ctx: CanvasRenderingContext2D, g: GimmickInstance, sx: number, sy: number): void {
  const d = g.data as unknown as PathTubeData;
  const pts = d.points.map((p) => toScreen(g, sx, sy, p));
  // Vetro: una fascia chiara trasparente (si vede l'eroe dentro) con i due bordi.
  ctx.save();
  // Una sola linea per tutto il percorso: i tratti non si sommano e il vetro resta trasparente anche dove si piega.
  ctx.globalAlpha = 0.3;
  ctx.strokeStyle = '#9ad8ff';
  ctx.lineWidth = 20;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
  ctx.globalAlpha = 0.85;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = Math.round((-(b.y - a.y) / len) * 10);
    const ny = Math.round(((b.x - a.x) / len) * 10);
    pxLine(ctx, '#e8f8ff', a.x + nx, a.y + ny, b.x + nx, b.y + ny, 2, 1);
    pxLine(ctx, '#e8f8ff', a.x - nx, a.y - ny, b.x - nx, b.y - ny, 2, 1);
  }
  ctx.restore();
  drawTubeMouth(ctx, pts[0].x, pts[0].y);
  if (pts.length > 1) drawTubeMouth(ctx, pts[pts.length - 1].x, pts[pts.length - 1].y);
  // Nell'editor (l'oggetto non si muove) una freccia dice da dove si entra.
  if (!d.live) px(ctx, '#ffd820', pts[0].x - 2, pts[0].y - 2, 4, 4);
}

// ===========================================================================
// Cavatappi
// ===========================================================================

/**
 * La doppia spirale del cavatappi, in due passi: `drawCorkscrew` (dietro l'eroe) disegna i pali e i tratti delle due
 * rotaie che stanno dietro (z < 0), scuri; `drawCorkscrewFront` (davanti all'eroe) i tratti che stanno davanti,
 * chiari. Così nella metà di giro in cui l'eroe sale dalla parte lontana la rotaia B gli passa davanti.
 */
function drawCorkscrewStrands(ctx: CanvasRenderingContext2D, g: GimmickInstance, sx: number, sy: number, front: boolean): void {
  const d = g.data as unknown as CorkscrewData;
  const length = d.turns * d.span;
  const dy = sy - g.y;
  for (let x = 0; x <= length; x += 2) {
    const st = corkscrewStrands(g, g.x + x);
    if (!st) continue;
    for (const strand of [st.a, st.b]) {
      if (strand.z >= 0 !== front) continue;
      const y = Math.round(strand.y + dy);
      if (front) {
        px(ctx, OUTLINE, sx + x - 1, y - 1, 3, 4);
        px(ctx, strand.z > 0.7 ? '#e8eef8' : '#c8d0e0', sx + x - 1, y - 1, 3, 2);
      } else {
        px(ctx, '#2a2e3a', sx + x - 1, y - 1, 3, 3);
        px(ctx, strand.z < -0.7 ? '#3a404e' : '#4a5060', sx + x - 1, y - 1, 3, 1);
      }
    }
  }
}

export function drawCorkscrew(ctx: CanvasRenderingContext2D, g: GimmickInstance, sx: number, sy: number): void {
  const d = g.data as unknown as CorkscrewData;
  const length = d.turns * d.span;
  const dy = sy - g.y;
  const top = d.baseY - 2 * corkscrewRadius(d);
  // Pali ai mezzi giri, dalla cima della spirale al suolo.
  for (let x = d.span / 2; x < length; x += d.span) {
    px(ctx, OUTLINE, sx + x - 2, top + dy, 4, d.baseY - top + 4);
    px(ctx, '#5a6070', sx + x - 1, top + dy, 2, d.baseY - top + 4);
  }
  drawCorkscrewStrands(ctx, g, sx, sy, false);
}

export function drawCorkscrewFront(ctx: CanvasRenderingContext2D, g: GimmickInstance, sx: number, sy: number): void {
  drawCorkscrewStrands(ctx, g, sx, sy, true);
}

// ===========================================================================
// Interruttore e porta
// ===========================================================================

export function drawSwitch(ctx: CanvasRenderingContext2D, g: GimmickInstance, sx: number, sy: number): void {
  const d = g.data as unknown as SwitchData;
  const floor = sy + 8;
  const top = sy + (switchTopY(g) - g.y);
  px(ctx, OUTLINE, sx - 16, floor - 4, 32, 4);
  px(ctx, '#6a6e82', sx - 15, floor - 3, 30, 2);
  px(ctx, OUTLINE, sx - 12, top, 24, floor - 4 - top + 1);
  px(ctx, d.on ? '#5ef07a' : '#ff4a3a', sx - 11, top + 1, 22, Math.max(1, floor - 5 - top));
  px(ctx, d.on ? '#c8ffd0' : '#ffb0a8', sx - 10, top + 1, 20, 1);
}

export function drawDoor(ctx: CanvasRenderingContext2D, g: GimmickInstance, sx: number, sy: number): void {
  const d = g.data as unknown as DoorData;
  const top = sy + (doorTopY(g) - g.y);
  const rest = d.height - d.open;
  if (rest > 0) {
    px(ctx, OUTLINE, sx - 8, top, 16, rest);
    for (let y = 0; y + 1 < rest; y += 4) px(ctx, y % 8 === 0 ? '#8a8f9c' : '#6a6f7c', sx - 7, top + y + 1, 14, 3);
    px(ctx, OUTLINE, sx - 8, top + rest - 3, 16, 3);
    px(ctx, '#f0b030', sx - 7, top + rest - 2, 14, 1);
  }
  // Il rullo in alto, con la spia: verde aperta, rossa chiusa.
  px(ctx, OUTLINE, sx - 10, top - 6, 20, 7);
  px(ctx, '#4a4c5c', sx - 9, top - 5, 18, 5);
  px(ctx, d.open >= d.height ? '#5ef07a' : '#ff4a3a', sx - 2, top - 4, 4, 3);
}

// ===========================================================================
// Corrente d'acqua
// ===========================================================================

export function drawWaterCurrent(ctx: CanvasRenderingContext2D, g: GimmickInstance, sx: number, sy: number, tick: number): void {
  const d = g.data as unknown as WaterCurrentData;
  const w = d.halfW * 2;
  const h = d.halfH * 2;
  const x0 = sx - d.halfW;
  const y0 = sy - d.halfH;
  ctx.save();
  if (!d.live) {
    // Nell'editor si vede il rettangolo intero.
    ctx.globalAlpha = 0.18;
    px(ctx, '#9ad8ff', x0, y0, w, h);
  }
  // Strisce che scorrono nella direzione della corrente; posti fissi per indice, niente numeri casuali.
  ctx.globalAlpha = 0.55;
  const count = Math.max(3, Math.round((w * h) / 900));
  const along = d.ux !== 0 ? w : h;
  const across = d.ux !== 0 ? h : w;
  const step = d.speed * 0.75;
  for (let i = 0; i < count; i++) {
    const lane = ((i * 37) % 97) / 97;
    const start = ((i * 53) % 89) / 89;
    let a = (start * along + tick * step * (0.7 + 0.3 * lane)) % along;
    if ((d.ux < 0 || d.uy < 0) && along > 0) a = along - a;
    const c = 2 + lane * (across - 4);
    if (d.ux !== 0) px(ctx, '#e0f6ff', x0 + a - 4, y0 + c, 8, 1);
    else px(ctx, '#e0f6ff', x0 + c, y0 + a - 4, 1, 8);
  }
  ctx.restore();
}
