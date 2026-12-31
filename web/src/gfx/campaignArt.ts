import { accessibility } from '../game/accessibility';
import { CAMPAIGN_SCENERY, type CampaignSceneryKind } from '../game/objectTypes';

/**
 * Decorazioni viste sia in gioco sia nell'anteprima di Decoro. L'origine è il centro
 * della base. Le altezze salgono dal terreno, anche per i rettangoli. Le sfumature
 * sono fasce di colore pieno, senza trasparenza, filtri o coordinate frazionarie.
 */
type Ctx = CanvasRenderingContext2D;

function brush(ctx: Ctx, sx: number, sy: number) {
  const box = (c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(sx + x, sy - y - h, w, h);
  };
  const oval = (c: string, x: number, y: number, rx: number, ry: number) => {
    for (let j = -ry; j < ry; j++) {
      const r = Math.max(1, Math.round(rx * Math.sqrt(1 - ((j + 0.5) / ry) ** 2)));
      box(c, x - r, y + j, 2 * r, 1);
    }
  };
  const line = (c: string, x: number, y: number, endX: number, endY: number, w = 1) => {
    const n = Math.max(Math.abs(endX - x), Math.abs(endY - y), 1);
    for (let i = 0; i <= n; i++) box(c, x + Math.round((endX - x) * i / n), y + Math.round((endY - y) * i / n), w, w);
  };
  const gleam = (c: string, x: number, y: number, r: number) => {
    box(c, x - r, y, 2 * r + 1, 1);
    box(c, x, y - r, 1, 2 * r + 1);
    if (r >= 4) box(c, x - 1, y - 1, 3, 3);
  };
  return { box, line, oval, gleam };
}

type Painter = (pen: ReturnType<typeof brush>, frame: number) => void;
const sway = [0, 1, 2, 1, 0, -1, -2, -1];
const white = '#fff9da';
const gold = '#ffcb52';
const navy = '#182045';
const aqua = '#4dedde';
const coral = '#f34551';
const steel = '#6985ab';

// La stessa roccia azzurra affiora ai due lati della cascata.
function reef({ box, oval }: ReturnType<typeof brush>, x: number, y: number, r: number) {
  oval(navy, x, y, r, y);
  oval('#3552a1', x, y + 1, r - 2, y - 1);
  box('#309fbe', x - r + 3, 2 * y - 3, r, 2);
  box(aqua, x - 1, 2 * y - 2, 2, 1);
}

const art: Record<CampaignSceneryKind, Painter> = {
  // La lanterna rotante si muove dietro i montanti del faro.
  coast_beacon({ box, oval, gleam }, f) {
    for (let i = 0; i < 32; i++) {
      const r = 21 - Math.floor(i / 4);
      const red = i % 16 >= 8;
      box(navy, -r, i * 2, 2 * r, 2);
      box(red ? '#962c58' : steel, 2 - r, i * 2, 2 * r - 4, 2);
      box(red ? coral : white, 2 - r, i * 2, r + 3, 2);
      box(red ? '#ff9670' : '#ffffff', 5 - r, i * 2, 3, 2);
    }
    for (const y of [11, 38, 53]) {
      oval(navy, -1, y, 4, 6);
      box(navy, -5, y - 6, 8, 6);
      box('#34becf', -3, y - 4, 3, 7);
      box(white, -3, y + 1, 2, 2);
    }
    box(navy, -25, 0, 50, 5);
    box(steel, -23, 3, 46, 1);
    box(navy, -22, 63, 44, 5);
    box(gold, -21, 66, 42, 1);
    box(navy, -14, 68, 28, 20);
    box('#e9843e', -12, 69, 24, 17);
    box(gold, -12, 74, 24, 9);
    const x = f * 3 - 10;
    box(white, x - 1, 70, 2, 15);
    gleam('#ffffff', x, 78, 4);
    for (const dx of [-20, -7, 5, 18]) box(navy, dx, 68, 2, 8);
    box(navy, -21, 75, 42, 1);
    for (let i = 0; i < 7; i++) {
      box(navy, -18 + i * 2, 87 + 2 * i, 36 - i * 4, 2);
      box('#962c58', -15 + i * 2, 87 + 2 * i, 30 - i * 4, 2);
      box(coral, -15 + i * 2, 87 + 2 * i, 16 - i * 2, 2);
      box('#ff9670', -12 + i * 2, 87 + 2 * i, 2, 2);
    }
    box(navy, -1, 101, 2, 5);
    oval(gold, 0, 107, 3, 3);
  },
  wind_sock({ box, line }, f) {
    box(navy, -19, 0, 11, 5);
    box(navy, -15, 5, 4, 39);
    box(gold, -14, 6, 1, 37);
    line(navy, -13, 35, -6, 42);
    line(navy, -13, 35, -6, 28);
    for (let i = 0; i < 14; i++) {
      const r = 8 - Math.floor(i / 3);
      const x = i * 2 - 6;
      const y = 35 - Math.floor(i / 3) + sway[(i - f + 8) % 8];
      box(navy, x, y - r, 2, r * 2);
      box(i % 6 < 3 ? coral : white, x, y - r + 2, 2, 2 * r - 3);
      box(i % 6 < 3 ? '#ffaf79' : '#ffffff', x, y + r - 3, 2, 1);
    }
    box(navy, -7, 25, 3, 20);
  },

  tide_shell(pen, f) {
    const { box, oval, gleam } = pen;
    const plum = '#933476', lilac = '#ce6bc7', pink = '#ffacc3';
    const mint = '#c9fff4', blue = '#3552a1';
    // Nove coste a ventaglio. La madreperla si scurisce verso la cerniera.
    for (let y = 22; y < 59; y++) {
      for (let x = -30; x < 30; x++) {
        const dx = (x + .5) / 30, dy = (y - 21) / 38;
        const rib = Math.atan2(dx, dy) * 9 / Math.PI;
        const facet = rib - Math.round(rib);
        const edge = 1 - .32 * facet ** 2 - Math.hypot(dx, dy);
        if (edge < 0) continue;
        const c = edge < .05 ? navy : edge < .12 ? white : edge < .18 ? pink
          : Math.abs(facet) > .36 ? plum : edge > .57 ? blue
          : facet < -.15 ? pink : facet < .18 ? lilac : plum;
        box(c, x, y, 1, 1);
      }
    }
    // La perla resta incastonata nel labbro della valva inferiore.
    oval(navy, 0, 20, 29, 11);
    oval(plum, 0, 21, 27, 8);
    oval(navy, 0, 21, 24, 6);
    oval(blue, 0, 27, 12, 12);
    oval(pink, 0, 27, 11, 11);
    oval(aqua, 0, 29, 10, 9);
    oval(mint, -1, 31, 8, 7);
    oval('#ffffff', -4, 33, 3, 3);
    gleam('#ffffff', 6, 26, 3 + sway[f]);
    reef(pen, 0, 6, 24);
    for (let x = -27; x < 27; x++) {
      const arc = Math.round(((x + .5) / 27) ** 2 * 11);
      const lip = Math.round(1.5 * Math.cos((x + .5) * .55));
      box(navy, x, 4 + arc, 1, 14 + lip);
      box(plum, x, 6 + arc, 1, 9 + lip);
      if (lip <= 0) box(lilac, x, 8 + arc, 1, 7 + lip);
      box(pink, x, 13 + arc + lip, 1, 3);
      box(white, x, 16 + arc + lip, 1, 2);
    }
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 16; i++) {
        const x = dir * (25 + Math.floor(i / 2)) + sway[(f + Math.floor(i / 2)) % 8];
        box(navy, x - 2, 5 + i, 4, 1);
        box('#309fbe', x - 1, 5 + i, 2, 1);
        box(aqua, x - 1, 5 + i, 1, 1);
      }
      reef(pen, dir * 21, 5, 9);
      reef(pen, dir * 30, 3, 6);
      oval(pink, dir * 16, 7, 3, 3);
      box(white, dir * 16 - 2, 7, 2, 2);
    }
    gleam(mint, -26 + sway[f], 47 + f * 2, 1 + Math.abs(sway[f]));
    gleam(aqua, 21, 49 + (f + 4) % 8 * 2, 2);
    gleam(white, -6, 64, 3 + sway[f]);
  },
  tide_coral(pen, f) {
    const { box, line, gleam } = pen;
    // Un contorno unico per ogni ventaglio di rami.
    const fan = (shade: string, mid: string, light: string, branches: number[][], tips: number[][]) => {
      for (const [x, y, u, v] of branches) line(navy, x - 3, y - 2, u - 3, v - 2, 6);
      for (const [x, y, u, v] of branches) {
        line(shade, x - 2, y - 1, u - 2, v - 1, 4);
        line(mid, x - 2, y, u - 2, v, 3);
        line(light, x - 2, y, u - 2, v);
      }
      for (const [x, y] of tips) {
        box(light, x - 2, y + 1, 4, 2);
        box(white, x - 2, y + 2, 2, 1);
      }
    };
    fan('#3552a1', '#309fbe', aqua,
      [[3, 5, 12, 19], [12, 19, 11, 29], [12, 19, 17, 23]],
      [[11, 29], [17, 23]]);
    fan('#a92c69', coral, '#ffb58d', [
      [0, 5, -12, 15], [-12, 15, -12, 25], [-12, 15, -17, 20],
      [0, 5, 1, 22], [1, 22, 6, 27], [6, 27, 6, 36],
      [1, 22, -5, 28], [-5, 28, -5, 37], [-5, 28, -10, 32],
    ], [[-12, 25], [-17, 20], [6, 36], [-5, 37], [-10, 32]]);
    reef(pen, -9, 4, 8);
    reef(pen, 10, 3, 8);
    reef(pen, 1, 6, 9);
    for (const x of [-15, 2, 13]) {
      const age = (f + x + 16) % 8;
      const u = x + sway[age], v = 32 + age * 2;
      if (age < 4) {
        box(aqua, u - 2, v - 1, 1, 2);
        box(aqua, u, v - 2, 1, 1);
        box(white, u - 1, v + 1, 2, 1);
        box(white, u + 1, v, 1, 1);
      } else gleam(white, u, v, 1);
    }
  },

  // Due canalette incise nell'arco. I riflessi salgono con la marea.
  tide_arch({ box, oval, gleam }, f) {
    const jade = '#128c91', stone = '#73c3b0';
    for (let i = 0; i < 36; i++) {
      const outer = Math.round(Math.sqrt(36 ** 2 - i * i));
      const inner = Math.round(Math.sqrt(Math.max(0, 21 ** 2 - i * i)));
      for (const x of [-outer, inner]) {
        box(navy, x, 58 + i, outer - inner, 1);
        if (outer - inner > 4 && i < 34) box(i % 10 === 0 ? jade : stone, x + 2, 58 + i, outer - inner - 4, 1);
      }
    }
    for (const x of [-28, 28]) {
      box(navy, x - 8, 0, 16, 59);
      box(stone, x - 6, 4, 12, 49);
      box(jade, x + 2, 5, 4, 47);
      box(navy, x - 3, 9, 5, 38);
      for (let i = 0; i < 3; i++) box(aqua, x - 2, 10 + (i * 12 + f * 2) % 33, 3, 4);
      for (const y of [0, 51]) {
        box(navy, x - 11, y, 22, 9);
        box(jade, x - 9, y + 2, 18, 5);
        box(gold, x - 9, y + 5, 18, 2);
      }
      oval(navy, x, 70, 5, 5);
      oval(gold, x, 70, 3, 3);
    }
    for (let i = -16; i <= 16; i++) {
      const r = 2 + Math.floor((16 - Math.abs(i)) * 0.7);
      box(navy, -r, 88 + i, r * 2, 1);
      box(gold, 2 - r, 88 + i, Math.max(1, r * 2 - 4), 1);
      if (r > 5) box(jade, 5 - r, 88 + i, r * 2 - 10, 1);
    }
    gleam(white, sway[f], 90, 3);
  },
  tide_dial({ box, oval, line }, f) {
    box(navy, -10, 0, 20, 7);
    box('#128c91', -8, 2, 16, 3);
    for (const [r, c] of [[20, navy], [18, gold], [15, '#1d436d']] as const) oval(c, 0, 24, r, r);
    for (let i = -6; i <= 6; i++) {
      const x = i * 2;
      const y = 24 + sway[(i - f) & 7] + sway[f];
      const bottom = 24 - Math.floor(Math.sqrt(14 ** 2 - x * x));
      box('#128c91', x - 1, bottom, 2, y - bottom);
      box(aqua, x - 1, y, 2, 2);
    }
    for (const x of [-8, 0, 8]) box(white, x - 1, x === 0 ? 34 : 31, 2, 3);
    line(coral, 0, 24, 6 + sway[f] * 2, 32 - sway[f], 2);
    oval(gold, 0, 24, 3, 3);
  },

  // Ghisa rivettata. La brace è piccola e resta sempre nel recipiente.
  crucible({ box, line, oval }, f) {
    const black = '#270f28', rust = '#96402d', iron = '#525071';
    for (const x of [-32, 24]) {
      box(black, x, 0, 9, 82);
      box(iron, x + 2, 3, 5, 77);
      box('#ef8054', x + 2, 3, 1, 77);
      box(black, x - 4, 0, 17, 7);
      line(black, x + 3, 15, 0, 33, 4);
      for (let y = 9; y < 80; y += 14) box(gold, x + 3, y, 3, 3);
    }
    box(black, -38, 78, 76, 11);
    for (let i = -34; i < 33; i += 9) line(i % 2 ? rust : gold, i, 80, i + 4, 86, 4);
    for (const x of [-18, 16]) line(black, x, 54, x, 78, 3);
    for (let i = 0; i < 16; i++) {
      const r = 13 + Math.floor(i * 0.65);
      box(black, -r, 24 + 2 * i, 2 * r, 2);
      box(iron, -r + 2, 24 + 2 * i, 2 * r - 4, 2);
      box(rust, -r + 2, 24 + 2 * i, r, 2);
    }
    for (const y of [22, 41]) box(black, y === 22 ? -14 : -21, y, y === 22 ? 28 : 42, 4);
    for (const x of [-12, 0, 12]) oval(gold, x, 37, 2, 2);
    oval(black, 0, 55, 25, 9);
    oval('#f54b24', 0, 56, 22, 6);
    oval(gold, sway[f], 57, 16, 4);
    for (let i = 0; i < 6; i++) {
      const h = (i * 7 + f * 3) % 24;
      box(i % 2 ? '#f54b24' : white, i * 4 - 10 + sway[f], 57 + h, 2, 3);
    }
  },
  steam_gauge({ oval, box, line }, f) {
    box(navy, -6, 0, 12, 13);
    for (const y of [1, 7]) box(steel, -8, y, 16, 3);
    for (const [r, c] of [[18, navy], [16, steel], [14, navy], [12, '#ffc469']] as const) oval(c, 0, 28, r, r);
    for (const i of [-2, -1, 0, 1, 2]) {
      const angle = i * 0.65;
      box(i > 0 ? coral : navy, Math.round(Math.sin(angle) * 10) - 1, 27 + Math.round(Math.cos(angle) * 10), 2, 3);
    }
    line(navy, 0, 27, 4 + sway[f] * 2, 33 - sway[f], 2);
    oval(coral, 0, 27, 3, 3);
  },

  ice_spire({ box, line, gleam }, f) {
    const rim = '#253378', deep = '#2862ad', blue = '#5cc8f4';
    const peak = (cx: number, y: number, h: number, w: number) => {
      for (let i = 0; i < h; i++) {
        const r = Math.round((h - i) * w / h) + 1;
        box(rim, cx - r, y + i, r * 2, 1);
        if (r < 3) continue;
        box(deep, cx - r + 1, y + i, 2 * r - 2, 1);
        box(blue, cx - r + 1, y + i, r, 1);
        box(white, cx - r + 1, y + i, Math.min(3, r - 1), 1);
        if (i > h * 0.72) box('#cffbff', cx - r + 1, y + i, 2 * r - 2, 1);
      }
    };
    peak(0, 0, 105, 26);
    peak(-21, 0, 49, 16);
    peak(22, 0, 64, 15);
    for (const y of [18, 47, 66]) {
      line(rim, -10, y + 4, 0, y - 3, 3);
      line(rim, 0, y - 3, 10, y + 4, 3);
      line(aqua, -9, y + 5, 0, y - 1, 2);
      line(aqua, 0, y - 1, 9, y + 5, 2);
    }
    gleam('#ffffff', -7, 71, 3 + sway[f]);
    gleam('#ffffff', 17, 46, 3 - sway[f]);
  },
  aurora_lamp({ box, oval, gleam }, f) {
    box(navy, -4, 0, 8, 20);
    box(steel, -2, 0, 3, 19);
    for (let i = -6; i <= 6; i++) {
      const h = 12 + sway[(i - f) & 7] * 2;
      box('#766bee', i * 2, 23, 2, h + 5);
      box('#57d3ef', i * 2, 23, 2, h + 2);
      box('#baffce', i * 2, 23, 2, h - 2);
    }
    oval(navy, 0, 18, 16, 8);
    box('#4678a3', -15, 19, 30, 5);
    box(white, -15, 23, 30, 2);
    box(aqua, -6, 14, 12, 2);
    box(navy, -9, 0, 18, 3);
    gleam(white, sway[f] - 4, 32, 3);
  },

  // Corde incrociate e foglie ripiegate intorno al fusto.
  canopy_drum({ box, line, oval }, f) {
    const ink = '#251a37', bark = '#96442b', leaf = '#229466', lime = '#9bdf46';
    for (const dir of [-1, 1]) {
      line(ink, dir * 9, 22, dir * 32, 0, 6);
      line(bark, dir * 9, 23, dir * 32, 1, 3);
      line('#e8933a', dir * 10, 23, dir * 31, 2, 1);
    }
    box(ink, -13, 0, 26, 34);
    box(bark, -10, 0, 18, 30);
    box('#e8933a', -10, 0, 4, 28);
    oval(ink, 0, 30, 21, 8);
    box(ink, -21, 28, 42, 43);
    box(bark, -19, 30, 38, 40);
    box('#db712e', -17, 32, 15, 36);
    for (const x of [-18, -6, 6]) {
      line(gold, x, 34, x + 10, 63, 2);
      line(ink, x, 63, x + 10, 34, 2);
    }
    for (const y of [26, 61]) {
      box(ink, -24, y, 48, 9);
      box(leaf, -22, y + 2, 44, 5);
      box(lime, -22, y + 5, 44, 2);
      for (let x = -17; x < 20; x += 8) box(gold, x, y + 2, 3, 5);
    }
    oval(ink, 0, 70, 24, 8);
    oval(white, 0, 71, 22, 5);
    oval(gold, 0, 72, 16, 3);
    for (const dir of [-1, 1]) {
      for (const h of [9, 24]) {
        const len = h > 10 ? 24 : 36;
        for (let i = 0; i < len; i++) {
          const s = i / len;
          const top = 74 + Math.round(4 * s * (1 - s) * h + s * (h / 2 + sway[f]));
          const t = Math.round(8 * Math.sin(s * Math.PI));
          const x = dir * (i + 1);
          box(ink, x, top - t, 1, t + 3);
          box(leaf, x, top - t + 1, 1, t + 1);
          if (i % 6 !== 0) box(lime, x, top, 1, 2);
        }
      }
    }
  },
  glow_bloom({ box, line, oval, gleam }, f) {
    line(navy, -1, 0, 3, 20, 4);
    for (const dir of [-1, 1]) {
      oval('#0a5249', 10 * dir, 7, 11, 6);
      line('#91de42', 0, 4, dir * 18, 10, 2);
    }
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      const x = Math.round(12 * Math.cos(a)), y = 28 + Math.round((11 + sway[f]) * Math.sin(a));
      oval('#56226b', x, y, 8, 8);
      oval('#df3882', x, y + 1, 6, 6);
      box('#ff8c90', x - 3, y + 3, 6, 2);
    }
    oval(gold, 0, 28, 8, 8);
    gleam(white, 0, 28, 5 + sway[f]);
  },

  sun_gate({ box, line, oval, gleam }, f) {
    const ink = '#4c2146', sand = '#db7235', blue = '#165381';
    for (const x of [-26, 26]) {
      box(ink, x - 9, 0, 18, 70);
      box(sand, x - 7, 3, 14, 63);
      box(gold, x - 7, 3, 4, 63);
      box(blue, x - 2, 10, 5, 48);
      for (let y = 14; y < 55; y += 12) {
        line(aqua, x - 2, y + 4, x, y, 2);
        line(aqua, x, y, x + 2, y + 4, 2);
      }
      for (const y of [0, 59]) {
        box(ink, x - 12, y, 24, 9);
        box(sand, x - 10, y + 2, 20, 5);
        box(gold, x - 10, y + 5, 20, 2);
      }
    }
    box(ink, -39, 67, 78, 9);
    box(blue, -37, 69, 74, 5);
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = dir * (36 - i * 5), y = 87 - 5 * i;
        line(ink, 0, y - 10, x, y, 4);
        line(gold, 0, y - 9, x, y + 1, 2);
      }
    }
    for (const [r, c] of [[20, ink], [18, gold], [15, blue], [12, sand], [9, gold]] as const) oval(c, 0, 86, r, r);
    gleam(white, sway[f] * 2 - 2, 89, 4);
  },
  sand_clock({ box }, f) {
    const ink = '#4c2146';
    for (const x of [-15, 12]) box(ink, x, 3, 3, 38);
    for (let y = 0; y < 17; y++) {
      const w = Math.min(11, 3 + Math.floor(y * 0.8));
      for (const h of [21 - y, 22 + y]) {
        box(ink, -w, h, 2 * w, 1);
        box('#22718a', 1 - w, h, 2 * w - 2, 1);
        box(aqua, 2 - w, h, 1, 1);
      }
      if (y < 14 - f) box(gold, 2 - w, 22 + y, 2 * w - 4, 1);
      if (y > 13 - f) box(gold, 2 - w, 21 - y, 2 * w - 4, 1);
    }
    for (let i = 0; i < 3; i++) box(white, 0, 10 + (i * 4 + 12 - f) % 12, 1, 2);
    for (const y of [0, 39]) {
      box(ink, -18, y, 36, 5);
      box('#f69a38', -16, y + 2, 32, 2);
    }
  },

  radio_tower({ line, box, oval }, f) {
    const violet = '#613aaf', pink = '#ff54ba';
    for (const dir of [-1, 1]) {
      line(navy, dir * 27 - 3, 0, -3, 77, 7);
      line(violet, dir * 27 - 2, 0, -2, 77, 4);
      line(pink, dir * 27, 0, 0, 77, 1);
      for (let i = 0; i < 3; i++) {
        const w = 22 - 6 * i, y = 12 + i * 18;
        line(navy, -dir * w, y, dir * (w - 6), y + 17, 3);
        line(aqua, 1 - dir * w, y, 1 + dir * (w - 6), y + 17);
      }
    }
    box(navy, -3, 61, 6, 46);
    box(aqua, -1, 65, 2, 42);
    for (const [y, w] of [[50, 26], [72, 15]]) {
      oval(navy, 0, y, w, 9);
      oval(violet, 0, y + 2, w - 2, 5);
      box(pink, 1 - w, y - 3, 2 * w - 2, 2);
      for (let x = -w + 5; x < w - 4; x += 5) box(aqua, x, y + 1, 3, 3);
    }
    oval(pink, 0, 106, 4, 4);
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const r = 9 + i * 6;
        for (let y = -r; y <= r; y += 2) {
          const x = r + Math.round(Math.sqrt(r ** 2 - y ** 2) / 3);
          box(i === Math.floor(f / 2) ? white : pink, x * dir - 1, 92 + Math.round(y / 2), 2, 2);
        }
      }
    }
  },
  neon_arrow({ line, box }, f) {
    box(navy, -5, 0, 10, 19);
    box('#774bbe', -3, 0, 3, 14);
    box(navy, -23, 12, 46, 28);
    box('#9c308f', -21, 14, 42, 24);
    box(navy, -20, 15, 40, 22);
    for (let i = 0; i < 3; i++) {
      const x = i * 12 - 17;
      const c = i === Math.floor(f / 2) ? white : i === 1 ? '#ff54ba' : aqua;
      for (const d of [-1, 1]) line(c, x, 24 + d * 8, x + 8, 24, 3);
    }
  },

  orbital_dish({ line, box, oval, gleam }, f) {
    const deep = '#273957', metal = '#b7d4e4';
    box(navy, -24, 0, 48, 11);
    box(steel, -22, 5, 44, 4);
    box(metal, -21, 8, 28, 1);
    for (const dir of [-1, 1]) {
      line(navy, dir * 15 - 5, 9, -5, 41, 10);
      line(steel, dir * 15 - 3, 10, -3, 42, 6);
    }
    oval(navy, 0, 37, 12, 12);
    oval(metal, 0, 37, 8, 8);
    oval(deep, 0, 37, 5, 5);
    // Parabola vista di sbieco, con il dorso in pannelli rivettati.
    for (let x = -35; x <= 30; x++) {
      const y = 69 - Math.round(x * 0.48);
      const h = Math.round((1 - ((x + 2.5) / 33) ** 2) * 24);
      box(navy, x, y - h - 4, 1, h + 8);
      const c = (x + 35) % 11 < 2 ? deep : x < -5 ? steel : '#45658a';
      box(c, x, y - h - 2, 1, h + 3);
      box(metal, x, y, 1, 2);
      box(aqua, x, y + 2, 1, 1);
    }
    for (const x of [-29, -7, 22]) line(metal, x, 70 - Math.round(x * 0.48), 17, 97, 2);
    oval(navy, 18, 98, 6, 6);
    oval(coral, 18, 98, 4, 4);
    gleam(white, 18, 98, 3 + sway[f]);
    for (let i = 0; i < 6; i++) box(i === f ? white : aqua, -16 + 6 * i, 2, 3, 2);
  },
  docking_lights({ box, line }, f) {
    box(navy, -19, 0, 38, 8);
    box(steel, -17, 4, 34, 2);
    for (let i = 0; i < 4; i++) {
      const x = i * 9 - 18;
      const y = 15 + i * 7;
      box(navy, x, 6, 8, y - 6);
      box(steel, x + 2, 8, 3, y - 8);
      box(navy, x - 1, y - 2, 10, 10);
      box(i === Math.floor(f / 2) ? white : aqua, x + 1, y, 6, 6);
      box('#188fa8', x + 1, y, 6, 1);
    }
    line(gold, -17, 1, -14, 4, 2);
    line(gold, 12, 1, 15, 4, 2);
  },
};

// Un disegno per fotogramma e decoro. A regime il costo è una sola copia, anche
// se sullo schermo ci sono molti oggetti. Al massimo 8 × 9 × (80×112 + 48×48) pixel.
const frames = new Map<CampaignSceneryKind, HTMLCanvasElement[]>();
const markers = new Set<CampaignSceneryKind>(Object.values(CAMPAIGN_SCENERY).map((pair) => pair[1]));
markers.add('tide_coral');

export function drawCampaignScenery(ctx: Ctx, kind: CampaignSceneryKind, sx: number, sy: number, tick: number): void {
  const frame = accessibility.reduceFlashes ? 0 : (Math.floor(tick / 8) & 7);
  const x = Math.round(sx), y = Math.round(sy);
  if (typeof document === 'undefined' || !ctx.drawImage) {
    art[kind](brush(ctx, x, y), frame);
    return;
  }
  const sheet = frames.get(kind) ?? [];
  if (!sheet[frame]) {
    const image = document.createElement('canvas');
    const small = markers.has(kind);
    image.width = small ? 48 : 80;
    image.height = small ? 48 : 112;
    const target = image.getContext('2d');
    if (!target) return;
    art[kind](brush(target, image.width / 2, image.height), frame);
    sheet[frame] = image;
    frames.set(kind, sheet);
  }
  const sprite = sheet[frame];
  ctx.drawImage(sprite, x - sprite.width / 2, y - sprite.height);
}
