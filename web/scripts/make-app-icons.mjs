#!/usr/bin/env node
/**
 * Genera le icone della web app (manifest, schermata Home, favicon) in `assets/icons/`.
 * Pixel art originale su una griglia di 32×32: la mascotte (una palla dorata con la faccia)
 * corre su per un giro della morte sopra una pista. Ogni cella della griglia diventa un blocco
 * di pixel pieni, senza sfumature, come uno sprite a 16 bit.
 * Nessuna dipendenza: il PNG è scritto a mano.
 *
 *   node web/scripts/make-app-icons.mjs
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../assets/icons');

/** Lato del disegno in celle. */
const ART = 32;

/**
 * grid:  celle per lato dell'icona; il disegno (32 celle) sta al centro, il resto è sfondo
 * kind:  'any'  → quadrato con angoli arrotondati a gradini e trasparenti
 *        'full' → sfondo pieno fino ai bordi (maskable, iOS)
 * Le maskable usano una griglia più larga così mascotte e giro restano nel cerchio sicuro
 * (raggio pari al 40% del lato) qualunque forma scelga il telefono.
 */
const ICONS = [
  { file: 'icon-192.png', size: 192, grid: 32, kind: 'any' },
  { file: 'icon-512.png', size: 512, grid: 32, kind: 'any' },
  { file: 'icon-maskable-192.png', size: 192, grid: 42, kind: 'full' },
  { file: 'icon-maskable-512.png', size: 512, grid: 42, kind: 'full' },
  { file: 'apple-touch-icon.png', size: 180, grid: 36, kind: 'full' },
  { file: 'favicon-32.png', size: 32, grid: 32, kind: 'any' },
];

// ---------- tavolozza ----------
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const C = {
  bg: ['#1a2c74', '#13215a', '#0d1742', '#080d26', '#05070f'].map(hex),
  outline: hex('#0b1640'),
  ringLight: hex('#8ccbff'),
  ringMid: hex('#3b82f6'),
  ringDark: hex('#1d4ed8'),
  trail: hex('#e4f3ff'),
  trackLight: hex('#ffe45c'),
  trackMid: hex('#ffc21e'),
  trackDark: hex('#e88a00'),
  ballHigh: hex('#fffbe6'),
  ballLight: hex('#ffe45c'),
  ballMid: hex('#ffc81e'),
  ballDark: hex('#f0a000'),
  ballShadow: hex('#c06a00'),
  white: hex('#ffffff'),
  mouth: hex('#c8323c'),
  star: hex('#9fc7ff'),
};

// ---------- mascotte 16×16 ----------
// o = contorno, # = corpo (ombreggiato sotto), . = trasparente
const BALL_MASK = [
  '.....oooooo.....',
  '...oo######oo...',
  '..o##########o..',
  '.o############o.',
  '.o############o.',
  'o##############o',
  'o##############o',
  'o##############o',
  'o##############o',
  'o##############o',
  'o##############o',
  '.o############o.',
  '.o############o.',
  '..o##########o..',
  '...oo######oo...',
  '.....oooooo.....',
];
// Faccia rivolta a sinistra (la direzione di corsa in cima al giro): sopracciglia decise,
// occhi con un punto di luce, bocca aperta in un sorriso.
// o = scuro, W = bianco, t = interno della bocca, spazio = lascia il corpo
const BALL_FACE = [
  '                ',
  '                ',
  '                ',
  '                ',
  '   oo    oo     ',
  '     o  o       ',
  '                ',
  '    Wo  Wo      ',
  '    oo  oo      ',
  '    oo  oo      ',
  '                ',
  '   o    o       ',
  '    otto        ',
  '     oo         ',
  '                ',
  '                ',
];

/** Colore del corpo con luce dall'alto a sinistra, a bande come negli sprite. */
function ballBody(x, y) {
  const nx = (x + 0.5 - 8) / 7, ny = (y + 0.5 - 8) / 7;
  const v = -0.55 * nx - 0.83 * ny;
  if (v > 0.74) return C.ballHigh;
  if (v > 0.2) return C.ballLight;
  if (v > -0.3) return C.ballMid;
  if (v > -0.68) return C.ballDark;
  return C.ballShadow;
}

function ballCell(x, y) {
  if (x < 0 || y < 0 || x > 15 || y > 15) return null;
  const face = BALL_FACE[y][x];
  const mask = BALL_MASK[y][x];
  if (mask === '.') return null;
  if (mask === 'o') return C.outline;
  if (face === 'o') return C.outline;
  if (face === 'W') return C.white;
  if (face === 't') return C.mouth;
  return ballBody(x, y);
}

// ---------- scena (coordinate in celle del disegno, 0..31) ----------
const RING = { cx: 14.5, cy: 16, inner: 7.5, outer: 10 };
const BALL_AT = { x: 13, y: 2 }; // angolo in alto a sinistra dello sprite
const TRACK = { x0: 2, x1: 29, top: 26 }; // righe 26–28, contorno sopra e sotto
const STARS = [
  [4, 3],
  [9, 1],
  [29, 19],
  [2, 21],
];

function ringCell(x, y) {
  const px = x + 0.5 - RING.cx, py = y + 0.5 - RING.cy;
  const r = Math.hypot(px, py);
  if (r < RING.inner - 1 || r > RING.outer + 1) return null;
  if (r < RING.inner || r > RING.outer) return C.outline;
  // Scia chiara sul lato destro, sotto la mascotte: è appena passata di lì.
  const ang = Math.atan2(py, px);
  if (ang > 0.05 && ang < 0.9 && px > 0) return C.trail;
  if (py < -4) return C.ringLight;
  if (py < 3) return C.ringMid;
  return C.ringDark;
}

function trackCell(x, y) {
  const { x0, x1, top } = TRACK;
  const row = y - top;
  if (row < -1 || row > 3) return null;
  const inside = x >= x0 && x <= x1;
  const edge = x === x0 - 1 || x === x1 + 1;
  if (row === -1 || row === 3) return inside ? C.outline : null;
  if (edge) return C.outline;
  if (!inside) return null;
  if (row === 0) return C.trackLight;
  if (row === 1) return C.trackMid;
  return C.trackDark;
}

function background(gx, gy, grid) {
  // Bande orizzontali con una riga a scacchiera tra una banda e l'altra.
  const t = ((gy + 0.5) / grid) * (C.bg.length - 1);
  const band = Math.floor(t);
  const frac = t - band;
  const next = Math.min(C.bg.length - 1, band + 1);
  const dither = frac > 0.72 && (gx + gy) % 2 === 0;
  return dither ? C.bg[next] : C.bg[band];
}

/** Colore di una cella della griglia dell'icona, o null se trasparente. */
function cell(gx, gy, grid, kind) {
  if (kind === 'any' && outsideRoundedSquare(gx, gy, grid)) return null;
  const off = (grid - ART) / 2;
  const x = gx - off, y = gy - off;

  const ball = ballCell(x - BALL_AT.x, y - BALL_AT.y);
  if (ball) return ball;
  const track = trackCell(x, y);
  if (track) return track;
  const ring = ringCell(x, y);
  if (ring) return ring;
  if (STARS.some(([sx, sy]) => sx === x && sy === y)) return C.star;
  return background(gx, gy, grid);
}

/** Angoli arrotondati a gradini, raggio 5 celle. */
function outsideRoundedSquare(gx, gy, grid) {
  const R = 5;
  const cx = Math.min(Math.max(gx + 0.5, R), grid - R);
  const cy = Math.min(Math.max(gy + 0.5, R), grid - R);
  return Math.hypot(gx + 0.5 - cx, gy + 0.5 - cy) > R;
}

function render({ size, grid, kind }) {
  const cells = [];
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) cells.push(cell(gx, gy, grid, kind));
  }
  const rgba = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    const gy = Math.floor((py * grid) / size);
    for (let px = 0; px < size; px++) {
      const gx = Math.floor((px * grid) / size);
      const c = cells[gy * grid + gx];
      if (!c) continue;
      const i = (py * size + px) * 4;
      rgba[i] = c[0];
      rgba[i + 1] = c[1];
      rgba[i + 2] = c[2];
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

/** Le maskable devono tenere mascotte e giro nel cerchio sicuro: controllo a ogni generazione. */
function checkSafeZone({ file, grid, kind }) {
  if (kind !== 'full' || !file.includes('maskable')) return;
  const off = (grid - ART) / 2;
  const limit = grid * 0.4;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (BALL_MASK[y][x] === '.') continue;
      const gx = off + BALL_AT.x + x + 0.5, gy = off + BALL_AT.y + y + 0.5;
      if (Math.hypot(gx - grid / 2, gy - grid / 2) > limit + 0.5) {
        throw new Error(`${file}: la mascotte esce dal cerchio sicuro`);
      }
    }
  }
}

// ---------- PNG ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit per canale
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // nessun filtro
    Buffer.from(rgba.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const icon of ICONS) {
  checkSafeZone(icon);
  const png = encodePng(icon.size, render(icon));
  writeFileSync(join(OUT_DIR, icon.file), png);
  console.log(`${icon.file.padEnd(24)} ${icon.size}x${icon.size}  ${(png.length / 1024).toFixed(1)} kB`);
}
