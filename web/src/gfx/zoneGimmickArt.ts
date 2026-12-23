import { blinkOn } from '../game/accessibility';
import type { GimmickInstance } from '../game/plugins';
import type { BoostHoopData, SandSkiffData, SeaKiteData, SteamPistonData, VineHammockData } from '../game/zoneGimmicks';
import { KITE_HANDLE_LIFT } from '../game/zoneGimmicks';
import { Palette, SpriteRows, drawPixelSprite } from './pixelSprite';

/**
 * Pixel art dei cinque gimmick di zona (vedi zoneGimmicks.ts). Ogni disegno regge anche lo
 * stato iniziale, perché l'editor disegna gli oggetti senza farli muovere.
 */

function px(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function pxLine(ctx: CanvasRenderingContext2D, color: string, x0: number, y0: number, x1: number, y1: number, size = 1): void {
  ctx.fillStyle = color;
  const steps = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    ctx.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), size, size);
  }
}

// ===========================================================================
// Pistone a vapore
// ===========================================================================

/** Piatto del pistone, 40×9: bordo scuro, metallo e strisce di pericolo in diagonale. */
function pistonCapRows(): string[] {
  const rows = ['..' + 'k'.repeat(36) + '..', '.k' + 'h'.repeat(36) + 'k.', 'k' + 'm'.repeat(38) + 'k'];
  for (let r = 0; r < 2; r++) {
    let s = 'k';
    for (let i = 0; i < 38; i++) s += (i + r) % 6 < 3 ? 'y' : 'b';
    rows.push(s + 'k');
  }
  rows.push('k' + 'm'.repeat(38) + 'k', 'k' + 'd'.repeat(38) + 'k', '.k' + 'd'.repeat(36) + 'k.', '..' + 'k'.repeat(36) + '..');
  return rows;
}
const PISTON_CAP: SpriteRows = pistonCapRows();
const PISTON_PAL: Palette = { k: '#1b1418', h: '#d8d4cc', m: '#9a948c', d: '#5a544e', y: '#f2b630', b: '#2a2228' };

export function drawSteamPiston(ctx: CanvasRenderingContext2D, g: GimmickInstance, sx: number, sy: number, tick: number): void {
  const d = g.data as unknown as SteamPistonData;
  // A riposo il piatto è a filo del pavimento (16 px sotto il punto d'appoggio): una botola a strisce.
  const floor = sy + 16;
  const top = floor - d.lift;
  const hot = d.state === 'hiss' || d.state === 'up';

  // Fessura nel pavimento in cui rientra il piatto, e due prese del vapore ai lati.
  px(ctx, '#140e10', sx - 21, floor, 42, 5);
  px(ctx, '#2a2226', sx - 20, floor + 1, 40, 3);
  const vent = hot ? (blinkOn(tick, 6, 3) ? '#ffb347' : '#ff7a1a') : '#7a2a10';
  for (const side of [-1, 1]) {
    const vx = sx + side * 26;
    px(ctx, '#140e10', vx - 3, floor - 2, 6, 5);
    px(ctx, '#5a5054', vx - 2, floor - 1, 4, 1);
    px(ctx, vent, vx - 2, floor, 4, 2);
  }

  // Vapore dalle prese: avvisa che sta per salire.
  if (hot) {
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const age = (tick + i * 5) % 24;
      const side = i % 2 === 0 ? -1 : 1;
      ctx.globalAlpha = 0.75 * (1 - age / 24);
      const sz = 2 + Math.floor(age / 8);
      px(ctx, '#f4f1ec', sx + side * (26 + age / 4) - sz / 2, floor - 3 - age * 0.9, sz, sz);
    }
    ctx.restore();
  }

  // Stelo cromato che esce dalla fessura: gli anelli restano fermi rispetto al pavimento, così si vede che si allunga.
  const shaftTop = top + 9;
  if (floor > shaftTop) {
    px(ctx, '#1b1418', sx - 6, shaftTop, 12, floor - shaftTop);
    px(ctx, '#c8c2b8', sx - 5, shaftTop, 10, floor - shaftTop);
    px(ctx, '#f2eee8', sx - 3, shaftTop, 2, floor - shaftTop);
    for (let y = floor - 4; y > shaftTop; y -= 6) px(ctx, '#7a746c', sx - 5, y, 10, 1);
    px(ctx, '#1b1418', sx - 9, floor - 2, 18, 3);
    px(ctx, '#6a6066', sx - 8, floor - 2, 16, 1);
  }

  drawPixelSprite(ctx, 'zg-piston-cap', PISTON_CAP, PISTON_PAL, sx, top + 4.5);

  // Spia di stato al centro del piatto: verde pronto, gialla in salita o in cima, rossa in discesa.
  const lamp =
    d.state === 'rest' ? '#5ef07a' : d.state === 'down' ? '#ff4a3a' : d.state === 'top' || blinkOn(tick, 8, 4) ? '#ffc23a' : '#6a4a10';
  px(ctx, '#140e10', sx - 3, top + 2, 6, 5);
  px(ctx, lamp, sx - 2, top + 3, 4, 3);
  px(ctx, '#ffffff', sx - 2, top + 3, 1, 1);
}

// ===========================================================================
// Amaca di liane
// ===========================================================================

const HAMMOCK_COLORS = [
  { main: '#4caf50', light: '#a5e07a', dark: '#1f5e2a', glow: '#7dff8a' },
  { main: '#e8b923', light: '#fff1a0', dark: '#7a5a10', glow: '#ffe45c' },
  { main: '#d94cc4', light: '#ffb0f0', dark: '#6a1a60', glow: '#ff7ef0' },
] as const;

export function drawVineHammock(ctx: CanvasRenderingContext2D, g: GimmickInstance, sx: number, sy: number, tick: number): void {
  const d = g.data as unknown as VineHammockData & { width?: number };
  const half = Number(d.width ?? 40) / 2;
  const top = sy - 6;
  const floor = sy + 16;
  const levels = Math.max(1, Math.min(3, d.levels));
  const level = Math.min(d.chain, levels - 1);
  const col = HAMMOCK_COLORS[level];

  // Pali di legno con la liana avvolta.
  for (const side of [-1, 1]) {
    const x = Math.round(sx + side * half) - 2;
    px(ctx, '#3a2414', x - 1, top - 5, 6, floor - top + 5);
    px(ctx, '#8a5a2b', x, top - 4, 4, floor - top + 4);
    px(ctx, '#b07a3e', x + (side < 0 ? 0 : 2), top - 4, 2, floor - top + 4);
    px(ctx, '#5c3a1a', x, top - 4, 4, 1);
    for (let y = top; y < floor - 2; y += 5) {
      px(ctx, '#2f7a32', x, y, 2, 1);
      px(ctx, '#2f7a32', x + 2, y + 2, 2, 1);
    }
    // Bacche: quante sono accese = quanto sarà alto il prossimo rimbalzo.
    for (let i = 0; i < levels; i++) {
      const lit = i <= level;
      const bx = x + (side < 0 ? -3 : 5);
      const by = top + 1 + i * 5;
      px(ctx, '#1a1020', bx - 1, by - 1, 4, 4);
      px(ctx, lit ? (tick % 30 < 15 || i < level ? col.glow : col.main) : '#3a2a30', bx, by, 2, 2);
    }
  }

  // Telo di foglie: si incurva di più subito dopo un rimbalzo.
  const sag = 2 + d.squash * 0.6;
  const inner = half - 2;
  for (let x = -inner; x <= inner; x++) {
    const k = x / (inner + 2);
    const y = top + sag * (1 - k * k);
    px(ctx, col.light, sx + x, y - 1, 1, 1);
    px(ctx, col.main, sx + x, y, 1, 2);
    px(ctx, col.dark, sx + x, y + 2, 1, 1);
    if ((x + 64) % 6 === 0) px(ctx, col.dark, sx + x, y, 1, 1);
  }
}

// ===========================================================================
// Zattera a vela
// ===========================================================================

export function drawSandSkiff(ctx: CanvasRenderingContext2D, g: GimmickInstance, sx: number, sy: number, tick: number): void {
  const d = g.data as unknown as SandSkiffData;
  const dir = d.dir < 0 ? -1 : 1;
  const shake = d.state === 'wobble' ? (tick % 4 < 2 ? -1 : 1) : 0;
  const top = sy - 4 + (d.state === 'wobble' ? Math.abs(shake) : 0);
  const cx = sx + shake;
  const moving = d.state === 'sail' || d.state === 'back';

  // Sabbia sollevata dietro la zattera quando viaggia.
  if (moving) {
    ctx.save();
    const back = d.state === 'back' ? -dir : dir;
    for (let i = 0; i < 5; i++) {
      const age = (tick + i * 6) % 18;
      ctx.globalAlpha = 0.7 * (1 - age / 18);
      px(ctx, '#e8d29a', cx - back * (22 + age) + (i % 2), top + 9 + age / 3, 2, 2);
    }
    ctx.restore();
  }

  // Albero e vela, a poppa; la vela si gonfia verso la prua.
  const mx = cx - dir * 15;
  px(ctx, '#3a2010', mx - 1, top - 23, 3, 23);
  px(ctx, '#6a4422', mx, top - 22, 1, 22);
  const billow = 0.9 + 0.1 * Math.sin(d.sway);
  for (let i = 0; i < 18; i++) {
    const w = Math.max(1, Math.round((3 + i * 1.1) * billow));
    const y = top - 21 + i;
    const x0 = dir > 0 ? mx + 2 : mx - 1 - w;
    const stripe = i >= 9 && i <= 11;
    px(ctx, '#3a2010', dir > 0 ? x0 + w : x0 - 1, y, 1, 1);
    px(ctx, stripe ? '#e07a3a' : '#f4e6c4', x0, y, w, 1);
    if (!stripe && i % 4 === 1) px(ctx, '#d8c49a', dir > 0 ? x0 : x0 + w - 1, y, 1, 1);
  }
  px(ctx, '#3a2010', dir > 0 ? mx + 2 : mx - 22, top - 3, 20, 1);

  // Scafo: ponte chiaro, fianco con fascia turchese, prua appuntita nel verso di marcia.
  px(ctx, '#3a2010', cx - 25, top - 1, 50, 3);
  px(ctx, '#e0b070', cx - 24, top, 48, 2);
  for (let x = -16; x <= 16; x += 8) px(ctx, '#8a5a2b', cx + x, top + 1, 1, 1);
  for (let r = 2; r < 9; r++) {
    const backIn = Math.floor((r - 2) / 2);
    const frontIn = (r - 1) * 2;
    const left = dir > 0 ? backIn : frontIn;
    const right = dir > 0 ? frontIn : backIn;
    const x0 = cx - 24 + left;
    const w = 48 - left - right;
    if (w <= 0) continue;
    const body = r === 4 || r === 5 ? '#2a9d8f' : r >= 7 ? '#7a461e' : '#a8662e';
    px(ctx, '#3a2010', x0 - 1, top + r, w + 2, 1);
    px(ctx, r === 8 ? '#3a2010' : body, x0, top + r, w, 1);
  }
}

// ===========================================================================
// Anello turbo
// ===========================================================================

export function drawBoostHoop(ctx: CanvasRenderingContext2D, g: GimmickInstance, sx: number, sy: number, tick: number): void {
  const d = g.data as unknown as BoostHoopData & { radius?: number };
  const r = Number(d.radius ?? 14);
  const resting = d.cooldown > 0;
  const aim = Number.isFinite(d.aim) ? d.aim : d.angle;
  const rad = (aim * Math.PI) / 180;
  const warn = d.turning === true && blinkOn(tick, 6, 3);
  const ux = Math.cos(rad);
  const uy = -Math.sin(rad);

  if (d.flash > 0) {
    ctx.save();
    ctx.globalAlpha = d.flash / 28;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Anello spesso 2 px: contorno scuro e segmenti di luce che girano.
  const steps = Math.max(32, Math.round(r * 5));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    px(ctx, '#14102a', sx + Math.cos(a) * r - 2, sy + Math.sin(a) * r - 2, 4, 4);
  }
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const seg = Math.floor((i + tick / 2) / (steps / 8)) % 2;
    const color = resting ? (seg ? '#3a6a80' : '#7a3a70') : seg ? '#3ef0ff' : '#ff4fd8';
    px(ctx, color, sx + Math.cos(a) * r - 1, sy + Math.sin(a) * r - 1, 2, 2);
    if (!resting && i % 3 === 0) px(ctx, '#e8fdff', sx + Math.cos(a) * (r - 1) - 0.5, sy + Math.sin(a) * (r - 1) - 0.5, 1, 1);
  }

  // Punti sul bordo esterno: le direzioni in cui la freccia può puntare (acceso quello attuale).
  const sweep = Number(d.sweep) || 0;
  const turns = Math.round(Math.abs(sweep) / 45);
  for (let k = 0; k <= turns; k++) {
    const dir = d.angle + Math.sign(sweep) * k * 45;
    const da = (dir * Math.PI) / 180;
    const on = (dir + 360) % 360 === aim % 360;
    const dx = sx + Math.cos(da) * (r + 4);
    const dy = sy - Math.sin(da) * (r + 4);
    px(ctx, '#14102a', dx - 2, dy - 2, 4, 4);
    px(ctx, on ? '#fff36a' : '#5a4a8a', dx - 1, dy - 1, 2, 2);
  }

  // Frecce che scorrono nella direzione del lancio.
  const span = Math.max(6, r - 5);
  const pxv = -uy;
  const pyv = ux;
  for (let k = 0; k < 3; k++) {
    const t = ((tick * 0.5 + k * ((2 * span) / 3)) % (2 * span)) - span;
    const cx = sx + ux * t;
    const cy = sy + uy * t;
    const color = resting ? '#6a6a80' : d.flash > 0 || warn ? '#fff36a' : '#ffffff';
    pxLine(ctx, color, cx - ux * 2 + pxv * 3, cy - uy * 2 + pyv * 3, cx + ux, cy + uy);
    pxLine(ctx, color, cx - ux * 2 - pxv * 3, cy - uy * 2 - pyv * 3, cx + ux, cy + uy);
  }
}

/** Sprite statici, per i test. */
export const ZONE_GIMMICK_SPRITES: ReadonlyArray<{ name: string; rows: SpriteRows; palette: Palette }> = [
  { name: 'piston-cap', rows: PISTON_CAP, palette: PISTON_PAL },
];

// ===========================================================================
// Aquilone (Emerald Coast)
// ===========================================================================

const KITE_DARK = '#3a1c10';
const KITE_RED = '#e0402c';
const KITE_CREAM = '#f6ecd0';
const KITE_GOLD = '#f2b630';
const KITE_WOOD = '#8a5a2b';
const KITE_WOOD_LIGHT = '#c08a4a';

/**
 * Palo piantato nel terreno e aquilone: vela a rombo rossa e crema con la croce dorata, coda di fiocchi che segue il
 * vento, briglie fino alla maniglia. In volo il palo resta e l'aquilone va con la maniglia. Nell'editor si vede anche la
 * rotta, a puntini.
 */
export function drawSeaKite(ctx: CanvasRenderingContext2D, g: GimmickInstance, sx: number, sy: number, tick: number): void {
  const d = g.data as unknown as SeaKiteData;
  const floor = sy + 16;
  const poleTop = sy - KITE_HANDLE_LIFT + 3;

  // Rotta nell'editor (gli oggetti lì non si muovono)
  if (!d.live && d.points.length > 1) {
    ctx.fillStyle = 'rgba(255, 240, 200, 0.85)';
    for (let i = 1; i < d.points.length; i++) {
      const a = d.points[i - 1];
      const b = d.points[i];
      const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 6));
      for (let k = 0; k <= n; k++) {
        const x = sx + (a.x + (b.x - a.x) * (k / n) - g.x);
        const y = sy + (a.y + (b.y - a.y) * (k / n) - g.y);
        ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
      }
    }
  }

  // Palo con la base di pietre
  px(ctx, KITE_DARK, sx - 2, poleTop, 4, floor - poleTop);
  px(ctx, KITE_WOOD, sx - 1, poleTop + 1, 2, floor - poleTop - 1);
  px(ctx, KITE_WOOD_LIGHT, sx - 1, poleTop + 1, 1, floor - poleTop - 1);
  px(ctx, KITE_DARK, sx - 6, floor - 3, 12, 3);
  px(ctx, '#a89a86', sx - 5, floor - 3, 10, 2);
  // Gancio in cima: vuoto quando l'aquilone vola
  px(ctx, KITE_DARK, sx - 4, poleTop - 1, 8, 2);

  const hx = Math.round(sx + (d.hx - g.x));
  const hy = Math.round(sy + (d.hy - g.y));
  const flying = d.state !== 'home';
  const sway = flying ? 0 : Math.round(Math.sin(tick * 0.06));
  const cx = hx + sway;
  const top = hy - 50;
  const mid = hy - 38;
  const bottom = hy - 12;

  // Coda: tre fiocchi che seguono il vento (all'indietro rispetto al moto; da fermo, verso sinistra)
  const back = d.vx > 0.2 ? -1 : d.vx < -0.2 ? 1 : -1;
  let tx = cx;
  let ty = bottom;
  for (let i = 1; i <= 9; i++) {
    const wave = Math.round(Math.sin(tick * 0.18 - i * 0.9) * 2);
    const nx = cx + back * i * 2;
    const ny = bottom + i * 3 + wave;
    pxLine(ctx, KITE_DARK, tx, ty, nx, ny);
    tx = nx;
    ty = ny;
    if (i % 3 === 0) {
      px(ctx, i === 6 ? KITE_GOLD : KITE_RED, nx - 2, ny - 1, 2, 2);
      px(ctx, i === 6 ? KITE_GOLD : KITE_RED, nx + 1, ny - 1, 2, 2);
    }
  }

  // Briglie fino alla maniglia
  pxLine(ctx, KITE_DARK, cx, bottom, hx - 7, hy - 1);
  pxLine(ctx, KITE_DARK, cx, bottom, hx + 7, hy - 1);

  // Vela a rombo: metà superiore rossa, inferiore crema, croce dorata
  for (let y = top; y <= bottom; y++) {
    const half = y <= mid ? Math.round(((y - top) / (mid - top)) * 13) : Math.round(((bottom - y) / (bottom - mid)) * 13);
    if (half <= 0) {
      px(ctx, KITE_DARK, cx, y, 1, 1);
      continue;
    }
    px(ctx, KITE_DARK, cx - half - 1, y, 1, 1);
    px(ctx, KITE_DARK, cx + half + 1, y, 1, 1);
    const upper = y < mid;
    px(ctx, upper ? KITE_RED : KITE_CREAM, cx - half, y, half, 1);
    px(ctx, upper ? KITE_CREAM : KITE_RED, cx + 1, y, half, 1);
  }
  px(ctx, KITE_GOLD, cx, top + 1, 1, bottom - top - 1);
  px(ctx, KITE_GOLD, cx - 12, mid, 25, 1);

  // Maniglia: barra di legno con le prese scure
  px(ctx, KITE_DARK, hx - 9, hy - 2, 19, 4);
  px(ctx, KITE_WOOD_LIGHT, hx - 8, hy - 1, 17, 2);
  px(ctx, KITE_DARK, hx - 6, hy - 1, 2, 2);
  px(ctx, KITE_DARK, hx + 5, hy - 1, 2, 2);
}
