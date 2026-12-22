/**
 * Pixel art degli otto nemici di zona (plugin in `game/zoneBadniks.ts`): design originali,
 * uno per bioma. Gli sprite guardano a sinistra; `facing = 1` li specchia. Ogni stato
 * pericoloso ha un segnale visibile prima che scatti (occhi che si accendono, crepe che
 * lampeggiano, punte che tremano): il giocatore deve poterlo leggere e reagire.
 */
import { blinkOn } from '../game/accessibility';
import type { BadnikInstance } from '../game/plugins';
import type {
  GravMineData,
  GlyphSentryData,
  IcicleDropData,
  DuneLurkerData,
  SkimmerData,
  SlagRollerData,
  StrobeDroneData,
  ThreadSpiderData,
} from '../game/zoneBadniks';
import { Palette, SpriteRows, drawPixelSprite } from './pixelSprite';

/** Sprite simmetrico: metà sinistra più la sua immagine allo specchio. */
function sym(half: readonly string[]): string[] {
  return half.map((r) => r + [...r].reverse().join(''));
}

function px(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

/** Linea di pixel pieni (niente sfumature del canvas). */
function pxLine(ctx: CanvasRenderingContext2D, color: string, x0: number, y0: number, x1: number, y1: number, size = 1): void {
  ctx.fillStyle = color;
  const steps = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    ctx.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), size, size);
  }
}

// ===========================================================================
// 1. Gabbiadrone (Emerald): gabbiano-robot con pancia corazzata
// ===========================================================================

export const SKIMMER_UP: SpriteRows = [
  '............KK........',
  '...........KWWK.......',
  '..........KWWwK.......',
  '.........KWWwK........',
  '....KKK.KWWwK.........',
  '...KWWWKKWwwKKKKK.....',
  '..KWWRWWWWWWWWWWWKK...',
  'OOKWWWWWWWWWWWWWwwwK..',
  '.ooKWWWWWWWWWWwwwwwwK.',
  '...KBBBBBBBBBBbbbbKK..',
  '....KbbbbbbbbbbbKK....',
  '.....KKKKKKKKKKK......',
  '......................',
  '......................',
  '......................',
  '......................',
];

export const SKIMMER_DOWN: SpriteRows = [
  '......................',
  '......................',
  '......................',
  '......................',
  '....KKK...............',
  '...KWWWKKKKKKKKKK.....',
  '..KWWRWWWWWWWWWWWKK...',
  'OOKWWWWWWWWWWWWWwwwK..',
  '.ooKWWWWWWWWWWwwwwwwK.',
  '...KBBBBBBKWWwKbbbKK..',
  '....KbbbbKWWwwKbKK....',
  '.....KKKKWWwwKKK......',
  '........KWwwK.........',
  '.........KwwK.........',
  '..........KwK.........',
  '...........K..........',
];

export const SKIMMER_PALETTE: Palette = {
  K: '#101830',
  W: '#f2f5fb',
  w: '#aab6cc',
  O: '#ff9a2e',
  o: '#c25e12',
  R: '#ff3b3b',
  B: '#4f8fe8',
  b: '#23498f',
};
const SKIMMER_FLASH: Palette = { ...SKIMMER_PALETTE, R: '#fff6a0', B: '#9cc4ff' };

export function drawSkimmer(ctx: CanvasRenderingContext2D, e: BadnikInstance, sx: number, sy: number, tick: number): void {
  const d = e.data as unknown as SkimmerData;
  const flip = d.facing > 0;
  const warn = d.state === 'warn';
  const diving = d.state === 'dive';
  // Ali alzate mentre avvisa e picchia, battito normale in pattuglia.
  const up = warn || diving || Math.floor(tick / 6) % 2 === 0; // battito d'ali: non è un lampo
  const flash = warn && blinkOn(tick, 6, 3);
  const shake = warn ? (tick % 4 < 2 ? -1 : 1) : 0;
  if (!diving) {
    // Fiammella del propulsore dietro la coda.
    const len = 2 + (tick % 4 < 2 ? 1 : 0);
    const fx = flip ? sx - 10 - len : sx + 10;
    px(ctx, '#ff7a1a', fx, sy - 1, len + 1, 2);
    px(ctx, '#ffe066', flip ? fx + len : fx, sy - 1, 1, 2);
  }
  drawPixelSprite(ctx, `zb-skim-${up ? 'u' : 'd'}-${flash ? 'f' : 'n'}`, up ? SKIMMER_UP : SKIMMER_DOWN, flash ? SKIMMER_FLASH : SKIMMER_PALETTE, sx + shake, sy, flip);
}

// ===========================================================================
// 2. Sentinella runica (Ruins): idolo di pietra con gemma, dorme finché non ti vede
// ===========================================================================

export const SENTRY: SpriteRows = sym([
  '........K',
  '.......KG',
  '......KGg',
  '.......Kg',
  '....KKKKK',
  '...KLLLLL',
  '..KLSSSSS',
  '..KSSKKKS',
  '..KSKXXKS',
  '..KSKXXKS',
  '..KsSKKSS',
  '..KsSSSSS',
  '..KsSKYYY',
  '..KssKKKK',
  '..KsssssS',
  '.KKKKKKKK',
  '.KMLLLLLL',
  '.KMmSSSSS',
  '.KssssSss',
  '.KKKKKKKK',
]);

const SENTRY_BASE: Palette = {
  K: '#1e1622',
  L: '#e0d6b4',
  S: '#b0a27c',
  s: '#776a4c',
  M: '#6a9a3a',
  m: '#41702a',
  G: '#5ef0d8',
  g: '#1f9a8a',
  X: '#2a2230',
  Y: '#1a1420',
};
const SENTRY_EYES = { off: '#2a2230', dim: '#2f8f86', on: '#a0fff0' } as const;
const SENTRY_MOUTH = { off: '#1a1420', glow: '#5ef0d8', hot: '#e8ffff' } as const;
const sentryPalettes = new Map<string, Palette>();

export function drawGlyphSentry(ctx: CanvasRenderingContext2D, e: BadnikInstance, sx: number, sy: number, tick: number): void {
  const d = e.data as unknown as GlyphSentryData;
  const eyes: keyof typeof SENTRY_EYES =
    d.state === 'sleep' ? 'off' : d.state === 'wake' ? (blinkOn(tick, 8, 4) ? 'on' : 'dim') : 'on';
  const mouth: keyof typeof SENTRY_MOUTH = d.flash > 0 ? 'hot' : d.charge > 0 ? (blinkOn(tick, 4, 2) ? 'hot' : 'glow') : 'off';
  const gem = d.charge > 0 && blinkOn(tick, 6, 3) ? 'b' : 'n';
  const key = `zb-sent-${eyes}-${mouth}-${gem}`;
  let pal = sentryPalettes.get(key);
  if (!pal) {
    pal = { ...SENTRY_BASE, X: SENTRY_EYES[eyes], Y: SENTRY_MOUTH[mouth], ...(gem === 'b' ? { G: '#e8ffff', g: '#5ef0d8' } : {}) };
    sentryPalettes.set(key, pal);
  }
  if (eyes === 'on') {
    // Alone degli occhi accesi: si capisce da lontano che la sentinella è sveglia.
    ctx.save();
    ctx.globalAlpha = 0.28;
    px(ctx, '#a0fff0', sx - 6, sy - 3, 4, 4);
    px(ctx, '#a0fff0', sx + 2, sy - 3, 4, 4);
    ctx.restore();
  }
  drawPixelSprite(ctx, key, SENTRY, pal, sx, sy + 1);
}

// ===========================================================================
// 3. Rotolascorie (Foundry): palla di scoria che si scalda e si raffredda
// ===========================================================================

export const SLAG_BODY: SpriteRows = [
  '......KKKKKK......',
  '....KKLAAAAAKK....',
  '...KLLAAAAAAAaK...',
  '..KLLAAAAAAAAAaK..',
  '.KLAAAAAAAAAAAAaK.',
  '.KLAAAAAAAAAAAAaK.',
  'KLAAAAAAAAAAAAAAaK',
  'KAAAAAAAAAAAAAAAaK',
  'KAAAAAAAAAAAAAAAaK',
  'KAAAAAAAAAAAAAAAaK',
  'KAAAAAAAAAAAAAAaaK',
  'KAAAAAAAAAAAAAAaaK',
  '.KAAAAAAAAAAAAaaK.',
  '.KaAAAAAAAAAAaaaK.',
  '..KaaAAAAAAAaaaK..',
  '...KaaaaAAaaaaK...',
  '....KKaaaaaaKK....',
  '......KKKKKK......',
];

/** Crepe e piastra: ruotano col rotolare (specchiando lo sprite), l'ombra del corpo resta ferma. */
export const SLAG_MARKS: SpriteRows = [
  '..................',
  '..................',
  '.....H............',
  '....hH....h.......',
  '.....Hh..hH.......',
  '......HhhH........',
  '.......HH.........',
  '.......hH.........',
  '........Hh........',
  '.........HHhh.....',
  '...........hHH....',
  '..............h...',
  '..................',
  '....BB............',
  '....Bb............',
  '..................',
  '..................',
  '..................',
];

export const SLAG_HOT: Palette = {
  K: '#2a0a04',
  L: '#ffb347',
  A: '#e0621e',
  a: '#9a2e0c',
  H: '#fff8c8',
  h: '#ffd23a',
  B: '#9a9fac',
  b: '#4a4e5a',
};
export const SLAG_COLD: Palette = {
  K: '#141418',
  L: '#8a8a96',
  A: '#5a5a64',
  a: '#38383f',
  H: '#7a4a3c',
  h: '#4a2e28',
  B: '#9a9fac',
  b: '#4a4e5a',
};

export function drawSlagRoller(ctx: CanvasRenderingContext2D, e: BadnikInstance, sx: number, sy: number, tick: number): void {
  const d = e.data as unknown as SlagRollerData;
  const hot = e.armored === true;
  // Quarto di giro: normale, specchio X, X+Y, Y = rotazione in senso orario.
  const q = ((Math.floor(d.roll / (Math.PI / 2)) % 4) + 4) % 4;
  const fx = q === 1 || q === 2;
  const fy = q === 2 || q === 3;
  const heating = !hot && d.heat >= d.cycle - 45;
  const marksHot = hot || (heating && blinkOn(tick, 8, 4));
  if (hot) {
    ctx.save();
    ctx.globalAlpha = 0.22 + 0.08 * Math.sin(tick / 5);
    ctx.fillStyle = '#ff6a1a';
    ctx.beginPath();
    ctx.arc(sx, sy, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  drawPixelSprite(ctx, `zb-slag-b-${hot ? 'h' : 'c'}`, SLAG_BODY, hot ? SLAG_HOT : SLAG_COLD, sx, sy);
  drawPixelSprite(ctx, `zb-slag-m-${marksHot ? 'h' : 'c'}`, SLAG_MARKS, marksHot ? SLAG_HOT : SLAG_COLD, sx, sy, fx, fy);
  // Occhio sul davanti (non ruota): fessura rovente da caldo, occhio assonnato da freddo.
  const ex = Math.round(sx + d.facing * 3 - 2);
  const ey = Math.round(sy - 4);
  if (hot) {
    px(ctx, '#1a0806', ex - 1, ey - 1, 6, 4);
    px(ctx, '#fff2a0', ex, ey + 1, 4, 1);
    px(ctx, '#ffffff', ex + (d.facing > 0 ? 2 : 0), ey + 1, 2, 1);
  } else {
    px(ctx, '#141418', ex - 1, ey - 1, 6, 5);
    px(ctx, '#f2f2f2', ex, ey, 4, 3);
    px(ctx, '#8a8a96', ex, ey, 4, 1);
    px(ctx, '#141418', ex + (d.facing > 0 ? 2 : 0), ey + 1, 2, 2);
  }
}

// ===========================================================================
// 4. Stalattibot (Ice): cristallo appeso al soffitto con un occhio che si apre
// ===========================================================================

export const ICICLE: SpriteRows = sym([
  'KKKKKKK',
  'KbBBBBB',
  '.Kbbbbb',
  '..KCCCC',
  '..KCcEE',
  '..KcEXX',
  '..KcCEE',
  '...KCCC',
  '...KCcC',
  '...KcCC',
  '....KCC',
  '....KcC',
  '....KCc',
  '.....KC',
  '.....Kc',
  '.....KC',
  '......K',
]);

const ICICLE_BASE: Palette = {
  K: '#0c1a33',
  B: '#a8bccf',
  b: '#5d7389',
  C: '#d8f4ff',
  c: '#7cc4e8',
  E: '#2a4a6a',
  X: '#3a6a8a',
};
const ICICLE_OPEN: Palette = { ...ICICLE_BASE, E: '#f4fbff', X: '#ff4060' };
const ICICLE_FLASH: Palette = { ...ICICLE_BASE, E: '#f4fbff', X: '#ffffff' };

export function drawIcicleDrop(ctx: CanvasRenderingContext2D, e: BadnikInstance, sx: number, sy: number, tick: number): void {
  const d = e.data as unknown as IcicleDropData;
  const h = ICICLE.length;
  const top = Math.round(sy - h / 2);
  if (d.state === 'regrow') {
    // Ricresce dalla piastra: prima solo il metallo, poi il ghiaccio che scende.
    const grow = d.regrow > 0 ? Math.max(0, Math.min(1, 1 - d.t / Math.min(40, d.regrow))) : 0;
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx - 8, top, 16, 3 + Math.round(grow * (h - 3)));
    ctx.clip();
    drawPixelSprite(ctx, 'zb-ice-c', ICICLE, ICICLE_BASE, sx, sy);
    ctx.restore();
    return;
  }
  const warn = d.state === 'warn';
  const open = warn || d.state === 'fall';
  const pal = warn && blinkOn(tick, 6, 3) ? ICICLE_FLASH : open ? ICICLE_OPEN : ICICLE_BASE;
  const shake = warn ? (tick % 4 < 2 ? -1 : 1) : 0;
  drawPixelSprite(ctx, `zb-ice-${pal === ICICLE_FLASH ? 'f' : open ? 'o' : 'c'}`, ICICLE, pal, sx + shake, sy);
  // Riflesso sulla faccia sinistra del cristallo.
  px(ctx, '#ffffff', sx + shake - 3, top + 7, 1, 3);
}

// ===========================================================================
// 5. Ragnobot (Jungle): ragno meccanico su un filo, cade se passi sotto
// ===========================================================================

export const SPIDER: SpriteRows = sym([
  '....KKK',
  '..KKEEE',
  '.KEELEE',
  '.KEELEE',
  'KeEEEEE',
  'KeKKKKK',
  'KeKXXKR',
  'KeKXXKK',
  '.KeKKKK',
  '..KKeMM',
  '....KMK',
]);

const SPIDER_PALETTE: Palette = {
  K: '#140a24',
  E: '#8a4fd0',
  e: '#4a2080',
  L: '#c79cff',
  X: '#ffe14a',
  R: '#ff3b3b',
  M: '#a8aebe',
};
const SPIDER_ALERT: Palette = { ...SPIDER_PALETTE, X: '#ffffff', R: '#ff9a9a' };

export function drawThreadSpider(ctx: CanvasRenderingContext2D, e: BadnikInstance, sx: number, sy: number, tick: number): void {
  const d = e.data as unknown as ThreadSpiderData;
  const anchorSy = Math.round(sy - (e.y - d.anchorY));
  // Filo e piastra d'aggancio.
  px(ctx, 'rgba(236, 236, 246, 0.85)', sx, anchorSy, 1, Math.max(0, sy - 5 - anchorSy));
  px(ctx, '#140a24', sx - 3, anchorSy - 1, 7, 3);
  px(ctx, '#a8aebe', sx - 2, anchorSy, 5, 1);
  // Zampe: due tratti per zampa, quattro per lato; si raccolgono quando sta per cadere.
  const alert = d.state === 'alert';
  const dazed = d.state === 'dazed';
  const tuck = alert ? 3 : dazed ? -2 : 0;
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1]) {
      const wig = Math.sin(d.legPhase + i * 1.3 + (side > 0 ? Math.PI : 0)) * 1.5;
      const hipX = sx + side * 5;
      const hipY = sy - 2 + i * 1.5;
      const kneeX = sx + side * (10 + i * 0.6 - tuck);
      const kneeY = sy - 6 + i * 2.2 + wig;
      const footX = sx + side * (12 + i * 1.2 - tuck * 1.5);
      const footY = sy + 2 + i * 2.2 - wig * 0.6;
      pxLine(ctx, '#140a24', hipX, hipY, kneeX, kneeY, 2);
      pxLine(ctx, '#140a24', kneeX, kneeY, footX, footY, 2);
      pxLine(ctx, '#6a3aa8', hipX, hipY, kneeX, kneeY, 1);
    }
  }
  const flash = alert && blinkOn(tick, 4, 2);
  drawPixelSprite(ctx, `zb-spider-${flash ? 'a' : 'n'}`, SPIDER, flash ? SPIDER_ALERT : SPIDER_PALETTE, sx, sy);
  if (dazed) {
    // Stordito: tre scintille gli girano sopra la testa.
    for (let i = 0; i < 3; i++) {
      const a = tick * 0.25 + (i * Math.PI * 2) / 3;
      const x = sx + Math.cos(a) * 8;
      const y = sy - 10 + Math.sin(a) * 2;
      px(ctx, '#140a24', x - 1, y - 1, 3, 3);
      px(ctx, i === 0 ? '#ffffff' : '#ffe14a', x, y, 1, 1);
    }
  }
}

// ===========================================================================
// 6. Squalo delle dune (Desert): nuota sotto la sabbia, si vede solo la pinna
// ===========================================================================

export const LURKER: SpriteRows = [
  '...........KK.............',
  '..........KFFK............',
  '.........KFFfK............',
  '........KFFFfK............',
  '.......KFFFFfK............',
  '....KKKKFFFFfKKKKKK.......',
  '..KKSSSSSSSSSSSSSSSKK...KK',
  '.KSSRSSSSSSSSSSSSSSssKKKsK',
  'KSSSSSSSSSSSSSSSSSSsssssK.',
  'KTWTWTWSSSbbbbbbbbbsssssK.',
  '.KTWTWTKbbbbbbbbbbbbbsKKsK',
  '..KKKKKKKKbbbbbbbbbbKK..KK',
  '..........KKKKKKKKKK......',
];

const LURKER_PALETTE: Palette = {
  K: '#1c1008',
  S: '#8fa3b8',
  s: '#5a6c82',
  b: '#e9dcb8',
  F: '#ff6a3d',
  f: '#a8321c',
  R: '#ff2a2a',
  W: '#ffffff',
  T: '#4a0e0e',
};

export function drawDuneLurker(ctx: CanvasRenderingContext2D, e: BadnikInstance, sx: number, sy: number, tick: number): void {
  const d = e.data as unknown as DuneLurkerData;
  const flip = d.facing > 0;
  if (!d.started) {
    // Anteprima dell'editor: tutto lo squalo, sopra il punto in cui si muoverà sottoterra.
    drawPixelSprite(ctx, 'zb-lurk', LURKER, LURKER_PALETTE, sx, Math.round(sy + 12 - 7), flip);
    return;
  }
  const groundSy = Math.round(sy + (d.groundY - e.y));
  const under = d.state === 'buried' || d.state === 'warn';
  const shake = d.state === 'warn' ? (tick % 4 < 2 ? -1 : 1) : 0;
  if (d.state === 'leap') {
    // In volo si vede tutto: è il momento di colpirlo.
    drawPixelSprite(ctx, 'zb-lurk', LURKER, LURKER_PALETTE, sx, sy, flip);
  } else {
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx - 16, groundSy - 64, 32, 64);
    ctx.clip();
    // Sottoterra la pinna resta fuori: righe 0-5 sopra il suolo.
    drawPixelSprite(ctx, 'zb-lurk', LURKER, LURKER_PALETTE, sx + shake, under ? groundSy + 1 : sy, flip);
    ctx.restore();
  }
  if (under) {
    // Increspature di sabbia dietro la pinna; nell'avviso la sabbia schizza.
    const back = flip ? -1 : 1;
    const drift = Math.floor(tick / 5) % 4;
    for (let i = 0; i < 3; i++) {
      px(ctx, '#f0d49a', sx + back * (7 + i * 5 + drift), groundSy - 1 - (i % 2), 3, 1);
      px(ctx, '#b88a4a', sx + back * (8 + i * 5 + drift), groundSy, 3, 1);
    }
    if (d.state === 'warn') {
      for (let i = 0; i < 5; i++) {
        const a = (tick * 7 + i * 41) % 13;
        px(ctx, '#f0d49a', sx - 8 + i * 4, groundSy - 3 - a / 2, 2, 2);
      }
    }
  }
}

// ===========================================================================
// 7. Strobodrone (Neon): drone a led che carica e spara un laser in linea retta
// ===========================================================================

export const STROBE: SpriteRows = [
  '......KKKKKKKK......',
  '....KKPPPPPPPPKK....',
  '..KKPPNNNNNNNNPPKK..',
  'KKCCKPPPPPPPPPPPPPK.',
  'KCWCKPPPPPPPPPPPPPPK',
  'KCCCKpppppppppppppPK',
  'KKCCKppNNNNNNNNNppK.',
  '..KKKKpppppppppppK..',
  '.....KKKKKKKKKKKK...',
  '........KnK..KnK....',
];

const STROBE_PALETTE: Palette = {
  K: '#07040f',
  P: '#3a3a5c',
  p: '#22223a',
  N: '#ff2bd6',
  n: '#8a0a74',
  C: '#30f0ff',
  W: '#ffffff',
};
const STROBE_CHARGE: Palette = { ...STROBE_PALETTE, C: '#ffffff', W: '#ff4fd8', N: '#ff9aea' };
const STROBE_DIM: Palette = { ...STROBE_PALETTE, N: '#a0189a' };

export function drawStrobeDrone(ctx: CanvasRenderingContext2D, e: BadnikInstance, sx: number, sy: number, tick: number): void {
  const d = e.data as unknown as StrobeDroneData;
  const flip = d.facing > 0;
  const dir = flip ? 1 : -1;
  const charging = d.state === 'charge';
  // Fiamme dei propulsori sotto la pancia.
  const f = tick % 4 < 2 ? 2 : 1;
  px(ctx, '#ff8af0', sx - 1, sy + 5, 1, f);
  px(ctx, '#ff8af0', sx + 4, sy + 5, 1, f);
  // Le strisce al neon pulsano come le insegne della zona.
  const pal = charging && blinkOn(tick, 4, 2) ? STROBE_CHARGE : Math.floor(tick / 20) % 2 === 0 ? STROBE_PALETTE : STROBE_DIM;
  const key = pal === STROBE_CHARGE ? 'c' : pal === STROBE_DIM ? 'd' : 'n';
  drawPixelSprite(ctx, `zb-strobe-${key}`, STROBE, pal, sx, sy, flip);
  if (charging) {
    // Bagliore che cresce sulla lente: più è grande, più il colpo è vicino.
    const k = 1 - d.t / 30;
    const noseX = sx + dir * 9;
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.35 * k;
    ctx.fillStyle = '#ff4fd8';
    ctx.beginPath();
    ctx.arc(noseX, sy, 2 + k * 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ===========================================================================
// 8. Gravimina (Fortress): nucleo viola che ti insegue e tira fuori le punte
// ===========================================================================

export const MINE: SpriteRows = sym([
  '.....KKK',
  '...KKwww',
  '..KwwWWW',
  '.KwWWWWW',
  '.KwWWKKK',
  'KwWWKPPP',
  'KwWKPPMM',
  'KWWKPMMM',
  'KWWKPMMM',
  'KgWKPPMM',
  'KgWWKPPP',
  '.KgWWKKK',
  '.KggWWWW',
  '..KggWWW',
  '...KKggg',
  '.....KKK',
]);

const MINE_BASE: Palette = {
  K: '#140c1c',
  w: '#d8dce8',
  W: '#8c92a4',
  g: '#4c5264',
  P: '#4a1fa0',
  M: '#9a6aff',
};
const MINE_ARMED: Palette = { ...MINE_BASE, P: '#8a1020', M: '#ff3a50' };
const MINE_HOT: Palette = { ...MINE_BASE, P: '#8a1020', M: '#ffb0b8' };

export function drawGravMine(ctx: CanvasRenderingContext2D, e: BadnikInstance, sx: number, sy: number, tick: number): void {
  const d = e.data as unknown as GravMineData;
  const ext = 1 + Math.round(5 * d.spikes);
  // Punte: otto direzioni, più spesse alla base.
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + (d.warn ? Math.sin(tick) * 0.08 : 0);
    const cx = Math.cos(a);
    const cy = Math.sin(a);
    for (let k = 0; k <= ext; k++) {
      const r = 7 + k;
      const w = k < ext * 0.4 ? 3 : k < ext * 0.8 ? 2 : 1;
      px(ctx, '#140c1c', sx + cx * r - (w + 2) / 2, sy + cy * r - (w + 2) / 2, w + 2, w + 2);
    }
    for (let k = 0; k <= ext; k++) {
      const r = 7 + k;
      const w = k < ext * 0.4 ? 3 : k < ext * 0.8 ? 2 : 1;
      px(ctx, k === ext ? '#ffffff' : '#c8ccd8', sx + cx * r - w / 2, sy + cy * r - w / 2, w, w);
    }
  }
  if (d.spikes < 0.5) {
    // Campo gravitazionale: puntini che girano attorno quando è innocua.
    ctx.save();
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 4; i++) {
      const a = tick / 18 + (i * Math.PI) / 2;
      px(ctx, '#b48aff', sx + Math.cos(a) * 14, sy + Math.sin(a) * 14, 2, 2);
    }
    ctx.restore();
  }
  const armed = d.spikes >= 0.5;
  const pal = d.warn ? (blinkOn(tick, 6, 3) ? MINE_ARMED : MINE_BASE) : armed ? (tick % 20 < 10 ? MINE_ARMED : MINE_HOT) : MINE_BASE;
  const key = pal === MINE_ARMED ? 'a' : pal === MINE_HOT ? 'h' : 'n';
  drawPixelSprite(ctx, `zb-mine-${key}`, MINE, pal, sx, sy);
}

/** Tutti gli sprite con la loro tavolozza (per i test: righe uguali e colori definiti). */
export const ZONE_BADNIK_SPRITES: ReadonlyArray<{ name: string; rows: SpriteRows; palette: Palette }> = [
  { name: 'skimmer-up', rows: SKIMMER_UP, palette: SKIMMER_PALETTE },
  { name: 'skimmer-down', rows: SKIMMER_DOWN, palette: SKIMMER_PALETTE },
  { name: 'sentry', rows: SENTRY, palette: SENTRY_BASE },
  { name: 'slag-body', rows: SLAG_BODY, palette: SLAG_HOT },
  { name: 'slag-body-cold', rows: SLAG_BODY, palette: SLAG_COLD },
  { name: 'slag-marks', rows: SLAG_MARKS, palette: SLAG_HOT },
  { name: 'icicle', rows: ICICLE, palette: ICICLE_BASE },
  { name: 'spider', rows: SPIDER, palette: SPIDER_PALETTE },
  { name: 'lurker', rows: LURKER, palette: LURKER_PALETTE },
  { name: 'strobe', rows: STROBE, palette: STROBE_PALETTE },
  { name: 'mine', rows: MINE, palette: MINE_BASE },
];
