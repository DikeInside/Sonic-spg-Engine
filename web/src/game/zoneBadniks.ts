import { SensorDir, TILE_SIZE } from '../engine/constants';
import type { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import {
  drawDuneLurker,
  drawGlyphSentry,
  drawGravMine,
  drawIcicleDrop,
  drawSkimmer,
  drawSlagRoller,
  drawStrobeDrone,
  drawThreadSpider,
} from '../gfx/zoneBadnikArt';
import type { BadnikInstance, BadnikPlugin, PluginConfigField } from './plugins';

/**
 * Otto nemici originali, uno per bioma, scritti come plugin con la sola Plugin API pubblica.
 *
 * Regole di design comuni (lezione dei grandi level designer: il pericolo si annuncia):
 * - ogni attacco ha un avviso visibile prima di scattare (occhi, tremore, bagliore);
 * - dopo l'attacco c'è una finestra in cui il nemico è vulnerabile o fermo;
 * - ogni nemico insegna una cosa diversa: passare sotto in fretta, saltare al momento giusto,
 *   aspettare che si raffreddi, non restare sulla stessa linea…
 * Tutti i numeri regolabili stanno nei campi `config`, modificabili nell'Inspector dell'editor.
 */

type Config = Record<string, unknown> | undefined;

/** Valore di un parametro: numero valido nei limiti del campo, altrimenti il predefinito. */
function cfg(config: Config, field: PluginConfigField): number {
  const v = Number(config?.[field.key]);
  return Number.isFinite(v) ? Math.max(field.min, Math.min(field.max, v)) : field.default;
}

function fieldsOf(fields: PluginConfigField[]): Record<string, PluginConfigField> {
  return Object.fromEntries(fields.map((f) => [f.key, f]));
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function base(x: number, y: number, data: object): BadnikInstance {
  return { x, y, vx: 0, vy: 0, alive: true, data: data as Record<string, unknown> };
}

/** y del pavimento sotto (x, y) entro `reach` px (cerca a passi di mezza tile), o null. */
export function groundBelow(t: TerrainMap, x: number, y: number, reach = 32): number | null {
  for (let off = 0; off <= reach; off += 16) {
    const s = t.castSensor(x, y + off, SensorDir.DOWN, 0, false);
    if (s.found && s.surfaceCoord >= y - 16) return s.surfaceCoord <= y + reach ? s.surfaceCoord : null;
  }
  return null;
}

/** Primo pavimento sotto (x, y) entro `reach` px (per chi è stato messo sospeso in aria), o null. */
export function floorUnder(t: TerrainMap, x: number, y: number, reach: number): number | null {
  for (let off = 0; off <= reach; off += 16) {
    const s = t.castSensor(x, y + off, SensorDir.DOWN, 0, false);
    if (s.found && s.surfaceCoord >= y) return s.surfaceCoord;
  }
  return null;
}

/** y del soffitto sopra (x, y) entro `reach` px, o null. */
export function ceilingAbove(t: TerrainMap, x: number, y: number, reach = 160): number | null {
  for (let off = 0; off <= reach; off += 16) {
    const s = t.castSensor(x, y - off, SensorDir.UP, 0, true);
    if (s.found && s.surfaceCoord <= y + 16) return s.surfaceCoord >= y - reach ? s.surfaceCoord : null;
  }
  return null;
}

/**
 * Quanto scende il disegno di un'isola (TILE.PLATFORM_GRASS) sotto la cima della sua riga: la collisione è
 * spessa 8 px, ma il renderer disegna 24 px di blocco più 3 px di bordo scuro. Chi si appende all'isola
 * parte da qui, altrimenti sembrerebbe infilato dentro.
 */
export const ISLAND_ART_DEPTH = 27;

/** y del fondo (disegnato) di un'isola attraversabile dal basso sopra (x, y) entro `reach` px, o null. */
export function islandUndersideAbove(t: TerrainMap, x: number, y: number, reach = 160): number | null {
  const tx = Math.floor(x / TILE_SIZE);
  if (tx < 0 || tx >= t.width) return null;
  const lx = ((Math.floor(x) % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
  const lowest = Math.min(t.height - 1, Math.floor((y + 16) / TILE_SIZE));
  for (let ty = lowest; ty >= 0 && ty * TILE_SIZE + ISLAND_ART_DEPTH >= y - reach; ty--) {
    const def = t.getTileDefAt(tx, ty, 0);
    if (def.kind !== 'top_only' || def.heightFromTop[lx] === 0) continue;
    const bottom = ty * TILE_SIZE + (def.id === TILE.PLATFORM_GRASS ? ISLAND_ART_DEPTH : def.heightFromTop[lx]);
    if (bottom <= y + 16 && bottom >= y - reach) return bottom;
  }
  return null;
}

/**
 * Dove si appende un nemico sopra (x, y) entro `reach` px: il soffitto solido o il fondo di un'isola
 * attraversabile dal basso, il più vicino dei due; null se sopra non c'è niente.
 */
export function hangPointAbove(t: TerrainMap, x: number, y: number, reach = 160): number | null {
  const solid = ceilingAbove(t, x, y, reach);
  const island = islandUndersideAbove(t, x, y, reach);
  if (solid === null) return island;
  if (island === null) return solid;
  return Math.max(solid, island);
}

/** true se c'è un muro a `reach` px davanti (le piattaforme attraversabili non contano). */
function wallAhead(t: TerrainMap, x: number, y: number, facing: number, reach: number): boolean {
  const s = t.castSensor(x + facing * reach, y, facing > 0 ? SensorDir.RIGHT : SensorDir.LEFT, 0, true);
  return s.found && s.distance <= 0;
}

// ===========================================================================
// 1. Gabbiadrone — Emerald
// ===========================================================================

const SKIMMER_FIELDS: PluginConfigField[] = [
  { key: 'patrol', label: 'Pattuglia px', default: 64, min: 0, max: 192, step: 8 },
  { key: 'dive', label: 'Picchiata px', default: 80, min: 32, max: 160, step: 8 },
  { key: 'speed', label: 'Velocità %', default: 100, min: 50, max: 200, step: 10 },
];
const SK = fieldsOf(SKIMMER_FIELDS);
export const SKIMMER_WARN = 18;
/** Distanza orizzontale a cui il Gabbiadrone si accorge di chi gli passa sotto. */
export const SKIMMER_SIGHT = 60;
const SKIMMER_DIVE = 60;
const SKIMMER_COOLDOWN = 90;

export interface SkimmerData {
  homeX: number;
  homeY: number;
  patrol: number;
  dive: number;
  speed: number;
  state: 'patrol' | 'warn' | 'dive';
  t: number;
  phase: number;
  facing: number;
  cooldown: number;
  diveVx: number;
  diveY: number;
}

export const skimmerPlugin: BadnikPlugin = {
  kind: 'skimmer',
  label: 'Gabbiadrone',
  biome: 'emerald',
  description:
    'Gabbiano-drone che pattuglia in aria e picchia su chi gli passa sotto. Prima alza le ali e l\'occhio lampeggia: passa veloce o colpiscilo mentre risale.',
  hitboxRadius: 10,
  placement: 'air',
  config: SKIMMER_FIELDS,
  create: (x, y, config) =>
    base(x, y, {
      homeX: x,
      homeY: y,
      patrol: cfg(config, SK.patrol),
      dive: cfg(config, SK.dive),
      speed: cfg(config, SK.speed) / 100,
      state: 'patrol',
      t: 0,
      phase: 0,
      facing: -1,
      cooldown: 30,
      diveVx: 0,
      diveY: y,
    } satisfies SkimmerData),
  step: (e, ctx) => {
    const d = e.data as unknown as SkimmerData;
    const p = ctx.player;
    if (d.cooldown > 0) d.cooldown--;
    if (d.state === 'patrol') {
      d.phase += 0.025 * d.speed;
      const tx = d.homeX + Math.sin(d.phase) * d.patrol;
      const ty = d.homeY + Math.sin(d.phase * 2.3) * 3;
      const dx = clamp(tx - e.x, -1.6 * d.speed, 1.6 * d.speed);
      e.x += dx;
      e.y += clamp(ty - e.y, -1.2, 1.2);
      if (Math.abs(dx) > 0.05) d.facing = dx > 0 ? 1 : -1;
      const below = p.y - e.y;
      if (d.cooldown === 0 && !p.dead && Math.abs(p.x - e.x) < SKIMMER_SIGHT && below > 16 && below < d.dive + 48) {
        d.state = 'warn';
        d.t = SKIMMER_WARN;
        d.facing = p.x >= e.x ? 1 : -1;
      }
      return;
    }
    if (d.state === 'warn') {
      if (--d.t <= 0) {
        d.state = 'dive';
        d.t = 0;
        d.diveY = e.y;
        d.diveVx = clamp((p.x - e.x) / 30, -2.4, 2.4);
      }
      return;
    }
    // Picchiata a parabola: scende di `dive` px e risale, spostandosi verso dove era l'eroe.
    const dur = SKIMMER_DIVE / d.speed;
    d.t++;
    const k = Math.min(1, d.t / dur);
    e.x += d.diveVx * (k < 0.5 ? 1 : 0.6);
    e.y = d.diveY + d.dive * Math.sin(Math.PI * k);
    const floor = ctx.terrain.castSensor(e.x, e.y + 7, SensorDir.DOWN, 0, false);
    if (floor.found && floor.distance < 0) {
      // Tocca il suolo: non ci entra e comincia subito a risalire.
      e.y += floor.distance;
      if (k < 0.5) {
        d.t = Math.ceil(dur - d.t);
        d.diveY = e.y - d.dive * Math.sin(Math.PI * Math.min(1, d.t / dur));
      }
    }
    if (k >= 1) {
      d.state = 'patrol';
      d.cooldown = SKIMMER_COOLDOWN;
    }
  },
  draw: drawSkimmer,
};

// ===========================================================================
// 2. Sentinella runica — Ruins
// ===========================================================================

const SENTRY_FIELDS: PluginConfigField[] = [
  { key: 'range', label: 'Raggio px', default: 160, min: 64, max: 256, step: 16 },
  { key: 'every', label: 'Intervallo frame', default: 110, min: 60, max: 240, step: 10 },
  { key: 'mode', label: 'Colpi 0=dritti 1=arco 2=misti', default: 0, min: 0, max: 2, step: 1 },
];
const SE = fieldsOf(SENTRY_FIELDS);
export const SENTRY_WAKE = 30;
export const SENTRY_CHARGE = 24;

export interface GlyphSentryData {
  range: number;
  every: number;
  mode: number;
  state: 'sleep' | 'wake' | 'awake';
  t: number;
  timer: number;
  charge: number;
  flash: number;
  shots: number;
  unseen: number;
}

export const glyphSentryPlugin: BadnikPlugin = {
  kind: 'glyph-sentry',
  label: 'Sentinella',
  biome: 'ruins',
  description:
    'Idolo di pietra che dorme. Se ti avvicini apre gli occhi e sputa sfere runiche (dritte, ad arco o alternate). La bocca si illumina prima di ogni colpo.',
  hitboxRadius: 11,
  placement: 'ground',
  config: SENTRY_FIELDS,
  create: (x, y, config) =>
    base(x, y, {
      range: cfg(config, SE.range),
      every: cfg(config, SE.every),
      mode: Math.round(cfg(config, SE.mode)),
      state: 'sleep',
      t: 0,
      timer: 0,
      charge: 0,
      flash: 0,
      shots: 0,
      unseen: 0,
    } satisfies GlyphSentryData),
  step: (e, ctx) => {
    const d = e.data as unknown as GlyphSentryData;
    const p = ctx.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const seen = !p.dead && Math.abs(dx) < d.range && Math.abs(dy) < 112;
    d.unseen = seen ? 0 : d.unseen + 1;
    if (d.flash > 0) d.flash--;
    if (d.state === 'sleep') {
      if (seen) {
        d.state = 'wake';
        d.t = SENTRY_WAKE;
      }
      return;
    }
    if (d.state === 'wake') {
      if (--d.t <= 0) {
        d.state = 'awake';
        d.timer = 20;
      }
      return;
    }
    if (d.unseen > 90 && d.charge === 0) {
      d.state = 'sleep';
      return;
    }
    if (d.charge > 0) {
      if (--d.charge > 0) return;
      const lob = d.mode === 1 || (d.mode === 2 && d.shots % 2 === 1);
      d.shots++;
      d.flash = 8;
      const oy = e.y + 3;
      if (lob) {
        // Arco: sale e ricade vicino a dove si trova l'eroe adesso.
        ctx.spawnProjectile?.({
          x: e.x,
          y: oy,
          vx: clamp(dx / 50, -3, 3),
          vy: -3.4,
          gravity: 0.14,
          life: 140,
          radius: 5,
          skin: 'glyph',
          breakOnFloor: true,
        });
      } else {
        const len = Math.hypot(dx, p.y - oy) || 1;
        ctx.spawnProjectile?.({
          x: e.x,
          y: oy,
          vx: (dx / len) * 2.2,
          vy: ((p.y - oy) / len) * 2.2,
          life: 120,
          radius: 5,
          skin: 'glyph',
          breakOnFloor: true,
        });
      }
      return;
    }
    if (--d.timer <= 0 && seen) {
      d.charge = SENTRY_CHARGE;
      d.timer = d.every;
    }
  },
  draw: drawGlyphSentry,
};

// ===========================================================================
// 3. Rotolascorie — Foundry
// ===========================================================================

const ROLLER_FIELDS: PluginConfigField[] = [
  { key: 'speed', label: 'Velocità %', default: 100, min: 50, max: 200, step: 10 },
  { key: 'cycle', label: 'Ciclo calore frame', default: 240, min: 120, max: 480, step: 20 },
  { key: 'patrol', label: 'Pattuglia px', default: 192, min: 48, max: 640, step: 16 },
];
const RO = fieldsOf(ROLLER_FIELDS);
export const ROLLER_R = 9;

export interface SlagRollerData {
  speed: number;
  cycle: number;
  /** Larghezza della zona di pattuglia, centrata sul punto di partenza. */
  patrol: number;
  homeX: number;
  facing: number;
  heat: number;
  roll: number;
  boost: number;
  /** Messo sospeso in aria: cade dritto finché non tocca terra. */
  falling?: boolean;
}

/** Caldo per la prima metà del ciclo: rovente, ferisce anche chi lo attacca. */
export function rollerIsHot(d: SlagRollerData): boolean {
  return d.heat < Math.round(d.cycle * 0.5);
}

export const slagRollerPlugin: BadnikPlugin = {
  kind: 'slag-roller',
  label: 'Rotolascorie',
  biome: 'foundry',
  description:
    'Palla di scoria che rotola avanti e indietro nella sua zona, accelera in discesa e gira ai muri e ai bordi. Quando è rovente (arancio acceso) non si può colpire: aspetta che diventi grigia; le crepe lampeggiano prima che torni rovente.',
  hitboxRadius: ROLLER_R,
  placement: 'ground',
  config: ROLLER_FIELDS,
  create: (x, y, config) => {
    const e = base(x, y, {
      speed: cfg(config, RO.speed) / 100,
      cycle: Math.round(cfg(config, RO.cycle)),
      patrol: cfg(config, RO.patrol),
      homeX: x,
      facing: -1,
      heat: 0,
      roll: 0,
      boost: 0,
    } satisfies SlagRollerData);
    e.armored = true;
    return e;
  },
  step: (e, ctx) => {
    const d = e.data as unknown as SlagRollerData;
    const t = ctx.terrain;
    d.heat = (d.heat + 1) % d.cycle;
    e.armored = rollerIsHot(d);
    if (d.falling || groundBelow(t, e.x, e.y + ROLLER_R - 10, 28) === null) {
      d.falling = true;
      e.vy = Math.min(6, e.vy + 0.3);
      e.y += e.vy;
      const s = t.castSensor(e.x, e.y + ROLLER_R, SensorDir.DOWN, 0, false);
      if (s.found && s.distance <= 0) {
        e.y += s.distance;
        e.vy = 0;
        d.falling = false;
      }
      if (e.y > t.height * TILE_SIZE + 64) e.alive = false;
      return;
    }
    // Pendenza: se il suolo davanti è più basso accelera, se è più alto rallenta.
    const ahead = groundBelow(t, e.x + d.facing * 6, e.y + ROLLER_R - 10, 28);
    const behind = groundBelow(t, e.x - d.facing * 6, e.y + ROLLER_R - 10, 28);
    if (ahead !== null && behind !== null && ahead - behind > 2) d.boost = Math.min(1.4, d.boost + 0.05);
    else if (ahead !== null && behind !== null && behind - ahead > 2) d.boost = Math.max(-0.5, d.boost - 0.05);
    else d.boost *= 0.96;
    const v = Math.max(0.4, 1.1 * d.speed + d.boost);
    if (wallAhead(t, e.x, e.y - 3, d.facing, ROLLER_R - 1)) {
      d.facing = -d.facing;
      d.boost = 0;
      return;
    }
    const nx = e.x + d.facing * v;
    // Fine della pattuglia (solo verso l'esterno, così chi parte fuori rientra).
    const out = nx - d.homeX;
    if (Math.abs(out) > d.patrol / 2 && Math.sign(out) === d.facing) {
      d.facing = -d.facing;
      d.boost = 0;
      return;
    }
    const floor = groundBelow(t, nx, e.y + ROLLER_R - 10, 28);
    if (floor === null || floor - (e.y + ROLLER_R) > 12) {
      // Bordo: gira sempre, non cade mai.
      d.facing = -d.facing;
      d.boost = 0;
      return;
    }
    e.y = floor - ROLLER_R;
    e.x = nx;
    d.roll += (d.facing * v) / ROLLER_R;
  },
  draw: drawSlagRoller,
};

// ===========================================================================
// 4. Stalattibot — Ice
// ===========================================================================

const ICICLE_FIELDS: PluginConfigField[] = [
  { key: 'width', label: 'Innesco largo px', default: 96, min: 32, max: 192, step: 16 },
  { key: 'regrow', label: 'Ricrescita frame (0=mai)', default: 180, min: 0, max: 600, step: 30 },
  { key: 'shards', label: 'Schegge 0/1', default: 1, min: 0, max: 1, step: 1 },
];
const IC = fieldsOf(ICICLE_FIELDS);
export const ICICLE_WARN = 24;
/** Vita delle schegge: arrivano al massimo a circa 25 px dall'impatto. */
export const SHARD_LIFE = 14;
/** Metà altezza dello sprite: dal centro alla piastra sul soffitto. */
export const ICICLE_HALF = 8;

export interface IcicleDropData {
  width: number;
  regrow: number;
  shards: number;
  state: 'find' | 'hang' | 'warn' | 'fall' | 'regrow';
  anchorY: number;
  t: number;
}

export const icicleDropPlugin: BadnikPlugin = {
  kind: 'icicle-drop',
  label: 'Stalattibot',
  biome: 'ice',
  description:
    'Cristallo appeso: messo subito sotto un soffitto o un\'isola ci si aggancia, altrimenti resta dove lo metti. Quando gli passi sotto apre l\'occhio e trema, poi cade e si frantuma in poche schegge che volano a pochi passi. Ricresce dopo un po\'.',
  hitboxRadius: 8,
  placement: 'air',
  config: ICICLE_FIELDS,
  create: (x, y, config) =>
    base(x, y, {
      width: cfg(config, IC.width),
      regrow: Math.round(cfg(config, IC.regrow)),
      shards: Math.round(cfg(config, IC.shards)),
      state: 'find',
      anchorY: y,
      t: 0,
    } satisfies IcicleDropData),
  step: (e, ctx) => {
    const d = e.data as unknown as IcicleDropData;
    const p = ctx.player;
    switch (d.state) {
      case 'find': {
        // Si aggancia al soffitto o sotto un'isola solo se è appena sopra: resta dove l'editor lo mostra.
        const ceil = hangPointAbove(ctx.terrain, e.x, e.y, ICICLE_HALF + 8);
        d.anchorY = ceil !== null ? ceil + ICICLE_HALF : e.y;
        e.y = d.anchorY;
        d.state = 'hang';
        return;
      }
      case 'hang':
        if (!p.dead && Math.abs(p.x - e.x) < d.width / 2 && p.y > e.y + 8 && p.y - e.y < 320) {
          d.state = 'warn';
          d.t = ICICLE_WARN;
        }
        return;
      case 'warn':
        if (--d.t <= 0) {
          d.state = 'fall';
          e.vy = 0;
        }
        return;
      case 'fall': {
        e.vy = Math.min(8, e.vy + 0.35);
        e.y += e.vy;
        const floor = ctx.terrain.castSensor(e.x, e.y + ICICLE_HALF, SensorDir.DOWN, 0, false);
        if (floor.found && floor.distance <= 0) {
          const gy = e.y + ICICLE_HALF + floor.distance;
          if (d.shards) {
            // Schegge corte: volano a pochi passi dall'impatto e si rompono a terra.
            const kicks: Array<[number, number]> = [
              [-1.8, -2],
              [-0.8, -2.4],
              [0.8, -2.4],
              [1.8, -2],
            ];
            for (const [vx, vy] of kicks) {
              ctx.spawnProjectile?.({
                x: e.x,
                y: gy - 6,
                vx,
                vy,
                gravity: 0.22,
                life: SHARD_LIFE,
                radius: 4,
                skin: 'shard',
                breakOnFloor: true,
              });
            }
          }
          shatter(e, d);
        } else if (e.y > d.anchorY + 640) {
          shatter(e, d);
        }
        return;
      }
      case 'regrow':
        if (d.regrow > 0 && --d.t <= 0) {
          d.state = 'hang';
          e.intangible = false;
        }
        return;
    }
  },
  // Pende dal soffitto: capovolto non ha a che appendersi
  mirror: (_, axis) => (axis === 'h' ? {} : null),
  draw: drawIcicleDrop,
};

function shatter(e: BadnikInstance, d: IcicleDropData): void {
  d.state = 'regrow';
  d.t = d.regrow;
  e.vy = 0;
  e.y = d.anchorY;
  e.intangible = true;
}

// ===========================================================================
// 5. Ragnobot — Jungle
// ===========================================================================

const SPIDER_FIELDS: PluginConfigField[] = [
  { key: 'length', label: 'Filo px', default: 96, min: 32, max: 192, step: 8 },
  { key: 'speed', label: 'Velocità %', default: 100, min: 50, max: 200, step: 10 },
  { key: 'pause', label: 'Pausa frame', default: 40, min: 0, max: 120, step: 10 },
];
const SP = fieldsOf(SPIDER_FIELDS);
/** Filo minimo sopra il ragno quando sopra non c'è un soffitto né un'isola. */
const SPIDER_STUB = 24;
/** Avviso (zampe raccolte, occhi che lampeggiano) prima di lasciarsi cadere. */
export const SPIDER_ALERT = 20;
/** Frame di stordimento dopo una caduta: il momento per colpirlo. */
export const SPIDER_DAZE = 48;

export interface ThreadSpiderData {
  length: number;
  speed: number;
  pause: number;
  /** Dove è appeso il filo (soffitto, fondo di un'isola o moncone sopra il punto di partenza). */
  anchorY: number;
  /** Punto più alto del ragno: quello in cui l'editor lo mostra. */
  topY: number;
  bottom: number;
  state: 'find' | 'down' | 'pauseBottom' | 'up' | 'pauseTop' | 'alert' | 'drop' | 'dazed';
  t: number;
  legPhase: number;
}

export const threadSpiderPlugin: BadnikPlugin = {
  kind: 'thread-spider',
  label: 'Ragnobot',
  biome: 'jungle',
  description:
    'Ragno meccanico che sale e scende sul suo filo. Se gli passi sotto mentre scende o è fermo in alto raccoglie le zampe e si lascia cadere; atterrato resta stordito sul filo che rimbalza: colpiscilo allora. Mentre risale non attacca: è il momento di passare.',
  hitboxRadius: 9,
  placement: 'air',
  config: SPIDER_FIELDS,
  create: (x, y, config) => {
    const length = cfg(config, SP.length);
    return base(x, y, {
      length,
      speed: cfg(config, SP.speed) / 100,
      pause: Math.round(cfg(config, SP.pause)),
      anchorY: y - SPIDER_STUB,
      topY: y,
      bottom: y + length,
      state: 'find',
      t: 0,
      legPhase: 0,
    } satisfies ThreadSpiderData);
  },
  step: (e, ctx) => {
    const d = e.data as unknown as ThreadSpiderData;
    const p = ctx.player;
    if (d.state === 'find') {
      // Il punto di partenza è il punto più alto; il filo sale fino al soffitto o al fondo di un'isola, se c'è.
      const ceil = hangPointAbove(ctx.terrain, e.x, e.y, 160);
      if (ceil !== null) {
        d.anchorY = ceil;
        e.y = Math.max(e.y, ceil + 10);
      } else {
        d.anchorY = e.y - SPIDER_STUB;
      }
      d.topY = e.y;
      // Il filo non attraversa il pavimento.
      const floor = groundBelow(ctx.terrain, e.x, e.y + 8, d.length + 16);
      d.bottom = Math.max(d.topY, Math.min(d.topY + d.length, floor !== null ? floor - 10 : Infinity));
      d.state = 'down';
      return;
    }
    const top = d.topY;
    const v = 1.1 * d.speed;
    const moving = d.state === 'down' || d.state === 'up' || d.state === 'drop';
    d.legPhase += moving ? 0.3 : 0.08;
    // Mentre risale non attacca: è la finestra per passare.
    const canAmbush = d.state === 'pauseTop' || d.state === 'down';
    if (canAmbush && e.y < d.bottom - 24 && !p.dead && Math.abs(p.x - e.x) < 28 && p.y > e.y + 12 && p.y < d.bottom + 48) {
      d.state = 'alert';
      d.t = SPIDER_ALERT;
      return;
    }
    switch (d.state) {
      case 'down':
        e.y = Math.min(d.bottom, e.y + v);
        if (e.y >= d.bottom) {
          d.state = 'pauseBottom';
          d.t = d.pause;
        }
        return;
      case 'pauseBottom':
        if (--d.t <= 0) d.state = 'up';
        return;
      case 'up':
        e.y = Math.max(top, e.y - v * 0.7);
        if (e.y <= top) {
          d.state = 'pauseTop';
          d.t = d.pause;
        }
        return;
      case 'pauseTop':
        if (--d.t <= 0) d.state = 'down';
        return;
      case 'alert':
        if (--d.t <= 0) d.state = 'drop';
        return;
      case 'drop':
        e.y = Math.min(d.bottom, e.y + v * 2.6);
        if (e.y >= d.bottom) {
          d.state = 'dazed';
          d.t = SPIDER_DAZE;
        }
        return;
      case 'dazed': {
        // Il filo teso rimbalza e si smorza; poi riparte da fermo in basso.
        const k = d.t / SPIDER_DAZE;
        e.y = d.bottom - Math.abs(Math.sin((SPIDER_DAZE - d.t) * 0.35)) * 6 * k;
        if (--d.t <= 0) {
          e.y = d.bottom;
          d.state = 'pauseBottom';
          d.t = d.pause;
        }
        return;
      }
    }
  },
  // Pende dal soffitto: capovolto non ha a che appendersi
  mirror: (_, axis) => (axis === 'h' ? {} : null),
  draw: drawThreadSpider,
};

// ===========================================================================
// 6. Squalo delle dune — Desert
// ===========================================================================

const LURKER_FIELDS: PluginConfigField[] = [
  { key: 'sniff', label: 'Fiuto px', default: 200, min: 64, max: 320, step: 16 },
  { key: 'leap', label: 'Balzo px', default: 64, min: 32, max: 112, step: 8 },
  { key: 'patrol', label: 'Pattuglia px', default: 160, min: 32, max: 320, step: 16 },
];
const LU = fieldsOf(LURKER_FIELDS);
const LURKER_G = 0.3;
export const LURKER_WARN = 24;
/** Dal centro dello squalo emerso al suolo. */
const LURKER_STAND = 7;

export interface DuneLurkerData {
  homeX: number;
  groundY: number;
  sniff: number;
  leap: number;
  patrol: number;
  state: 'buried' | 'warn' | 'leap' | 'sink';
  t: number;
  facing: number;
  cooldown: number;
  started: boolean;
}

export const duneLurkerPlugin: BadnikPlugin = {
  kind: 'dune-lurker',
  label: 'Squalo dune',
  biome: 'desert',
  description:
    'Squalo meccanico che nuota sotto la sabbia (si vede solo la pinna). Ti fiuta e ti segue; quando è vicino la sabbia schizza e salta fuori: è il momento di colpirlo.',
  hitboxRadius: 12,
  placement: 'ground',
  config: LURKER_FIELDS,
  create: (x, y, config) => {
    const e = base(x, y, {
      homeX: x,
      groundY: y + 12,
      sniff: cfg(config, LU.sniff),
      leap: cfg(config, LU.leap),
      patrol: cfg(config, LU.patrol),
      state: 'buried',
      t: 0,
      facing: -1,
      cooldown: 40,
      started: false,
    } satisfies DuneLurkerData);
    e.intangible = true;
    return e;
  },
  step: (e, ctx) => {
    const d = e.data as unknown as DuneLurkerData;
    const t = ctx.terrain;
    const p = ctx.player;
    if (!d.started && groundBelow(t, e.x, d.groundY - 12, 28) === null) {
      const g = floorUnder(t, e.x, e.y, t.height * TILE_SIZE);
      if (g !== null) {
        d.groundY = g;
        e.y = g + 1;
      }
    }
    d.started = true;
    switch (d.state) {
      case 'buried': {
        e.intangible = true;
        if (d.cooldown > 0) d.cooldown--;
        const dx = p.x - e.x;
        const near = !p.dead && Math.abs(dx) < d.sniff && Math.abs(p.y - d.groundY) < 80;
        if (near) d.facing = dx > 0 ? 1 : -1;
        const lo = d.homeX - d.patrol / 2;
        const hi = d.homeX + d.patrol / 2;
        const nx = clamp(e.x + d.facing * (near ? 1.5 : 0.7), lo, hi);
        const g = groundBelow(t, nx, d.groundY - 12, 28);
        const blocked = g === null || Math.abs(g - d.groundY) > 10 || wallAhead(t, nx, d.groundY - 8, d.facing, 6);
        if (!blocked) {
          e.x = nx;
          d.groundY = g!;
        }
        if (!near && (blocked || nx <= lo || nx >= hi)) d.facing = -d.facing;
        e.y = d.groundY + 1;
        if (near && Math.abs(dx) < 28 && d.cooldown === 0) {
          d.state = 'warn';
          d.t = LURKER_WARN;
        }
        return;
      }
      case 'warn':
        if (--d.t <= 0) {
          d.state = 'leap';
          e.intangible = false;
          e.y = d.groundY - LURKER_STAND;
          e.vy = -Math.sqrt(2 * LURKER_G * d.leap);
          e.vx = d.facing * 1.2;
        }
        return;
      case 'leap': {
        e.vy += LURKER_G;
        if (!wallAhead(t, e.x, e.y, Math.sign(e.vx) || d.facing, 12)) e.x += e.vx;
        e.y += e.vy;
        if (e.vy > 0) {
          const g = groundBelow(t, e.x, e.y - 8, 40);
          if (g !== null && e.y >= g - LURKER_STAND) {
            d.groundY = g;
            e.y = g - LURKER_STAND;
            d.state = 'sink';
            d.t = 14;
          }
        }
        if (e.y > d.groundY + 480) e.alive = false;
        return;
      }
      case 'sink':
        e.y += 1;
        if (d.t < 8) e.intangible = true;
        if (--d.t <= 0) {
          d.state = 'buried';
          d.cooldown = 70;
          e.y = d.groundY + 1;
        }
        return;
    }
  },
  draw: drawDuneLurker,
};

// ===========================================================================
// 7. Strobodrone — Neon
// ===========================================================================

const STROBE_FIELDS: PluginConfigField[] = [
  { key: 'patrol', label: 'Pattuglia px', default: 96, min: 0, max: 192, step: 8 },
  { key: 'reload', label: 'Ricarica frame', default: 90, min: 45, max: 180, step: 15 },
  { key: 'laser', label: 'Velocità laser', default: 5, min: 3, max: 8, step: 1 },
];
const ST = fieldsOf(STROBE_FIELDS);
export const STROBE_CHARGE = 30;
const STROBE_TURN = 16;
/** Fin dove lo Strobodrone vede l'eroe (in orizzontale) e si prepara a sparare. */
export const STROBE_SIGHT = 180;

export interface StrobeDroneData {
  homeX: number;
  homeY: number;
  patrol: number;
  reload: number;
  laser: number;
  state: 'patrol' | 'turn' | 'charge' | 'recoil';
  t: number;
  facing: number;
  cooldown: number;
  phase: number;
}

export const strobeDronePlugin: BadnikPlugin = {
  kind: 'strobe-drone',
  label: 'Strobodrone',
  biome: 'neon',
  description:
    'Drone che pattuglia e, se sei alla sua altezza davanti a lui, si ferma, carica (la lente si gonfia di luce) e spara un laser dritto. Cambia altezza o saltalo.',
  hitboxRadius: 10,
  placement: 'air',
  config: STROBE_FIELDS,
  create: (x, y, config) =>
    base(x, y, {
      homeX: x,
      homeY: y,
      patrol: cfg(config, ST.patrol),
      reload: Math.round(cfg(config, ST.reload)),
      laser: cfg(config, ST.laser),
      state: 'patrol',
      t: 0,
      facing: -1,
      cooldown: 30,
      phase: 0,
    } satisfies StrobeDroneData),
  step: (e, ctx) => {
    const d = e.data as unknown as StrobeDroneData;
    const p = ctx.player;
    const dx = p.x - e.x;
    const lined = !p.dead && Math.abs(p.y - e.y) < 28 && Math.abs(dx) < STROBE_SIGHT;
    switch (d.state) {
      case 'patrol': {
        if (d.cooldown > 0) d.cooldown--;
        d.phase += 0.02;
        const tx = d.homeX + Math.sin(d.phase) * d.patrol;
        const mx = clamp(tx - e.x, -1.2, 1.2);
        e.x += mx;
        e.y += clamp(d.homeY + Math.sin(d.phase * 3) * 2 - e.y, -1, 1);
        if (Math.abs(mx) > 0.05) d.facing = mx > 0 ? 1 : -1;
        if (lined && d.cooldown === 0) {
          if (Math.sign(dx) === d.facing) {
            d.state = 'charge';
            d.t = STROBE_CHARGE;
          } else {
            // Si gira con calma: alle spalle c'è un attimo per scappare.
            d.state = 'turn';
            d.t = STROBE_TURN;
          }
        }
        return;
      }
      case 'turn':
        if (--d.t <= 0) {
          d.facing = -d.facing;
          d.state = lined ? 'charge' : 'patrol';
          d.t = STROBE_CHARGE;
        }
        return;
      case 'charge':
        if (--d.t <= 0) {
          ctx.spawnProjectile?.({ x: e.x + d.facing * 12, y: e.y, vx: d.facing * d.laser, vy: 0, life: 60, radius: 5, skin: 'laser' });
          d.state = 'recoil';
          d.t = 12;
          d.cooldown = d.reload;
        }
        return;
      case 'recoil':
        e.x -= d.facing * (d.t / 12) * 1.5;
        if (--d.t <= 0) d.state = 'patrol';
        return;
    }
  },
  draw: drawStrobeDrone,
};

// ===========================================================================
// 8. Gravimina — Fortress
// ===========================================================================

const MINE_FIELDS: PluginConfigField[] = [
  { key: 'accel', label: 'Spinta %', default: 100, min: 50, max: 200, step: 10 },
  { key: 'leash', label: 'Guinzaglio px', default: 128, min: 48, max: 256, step: 16 },
  { key: 'cycle', label: 'Ciclo punte frame', default: 150, min: 90, max: 300, step: 10 },
];
const MI = fieldsOf(MINE_FIELDS);
export const MINE_WARN = 20;
const MINE_MAX_SPEED = 1.2;

export interface GravMineData {
  homeX: number;
  homeY: number;
  accel: number;
  leash: number;
  cycle: number;
  t: number;
  spikes: number;
  warn: boolean;
}

/** Fine della fase innocua (punte dentro) nel ciclo. */
export function mineSafeEnd(d: GravMineData): number {
  return Math.round(d.cycle * 0.45);
}

export const gravMinePlugin: BadnikPlugin = {
  kind: 'grav-mine',
  label: 'Gravimina',
  biome: 'fortress',
  description:
    'Mina che fluttua verso di te senza allontanarsi troppo dalla sua base. Con le punte dentro (nucleo viola) si può colpire; quando il nucleo lampeggia rosso le punte stanno per uscire.',
  hitboxRadius: 11,
  placement: 'air',
  config: MINE_FIELDS,
  create: (x, y, config) =>
    base(x, y, {
      homeX: x,
      homeY: y,
      accel: cfg(config, MI.accel) / 100,
      leash: cfg(config, MI.leash),
      cycle: Math.round(cfg(config, MI.cycle)),
      t: 0,
      spikes: 0,
      warn: false,
    } satisfies GravMineData),
  step: (e, ctx) => {
    const d = e.data as unknown as GravMineData;
    const p = ctx.player;
    const t = ctx.terrain;
    d.t = (d.t + 1) % d.cycle;
    const safeEnd = mineSafeEnd(d);
    const out = d.t >= safeEnd;
    d.warn = !out && d.t >= safeEnd - MINE_WARN;
    d.spikes = out ? Math.min(1, d.spikes + 0.12) : Math.max(0, d.spikes - 0.12);
    e.armored = d.spikes >= 0.5;

    const chasing = !p.dead && Math.hypot(p.x - d.homeX, p.y - d.homeY) < d.leash + 96;
    let ax: number;
    let ay: number;
    if (chasing) {
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const len = Math.hypot(dx, dy) || 1;
      ax = (dx / len) * 0.035 * d.accel;
      ay = (dy / len) * 0.035 * d.accel;
    } else {
      ax = (d.homeX - e.x) * 0.002;
      ay = (d.homeY - e.y) * 0.002;
    }
    e.vx = (e.vx + ax) * 0.98;
    e.vy = (e.vy + ay) * 0.98;
    const sp = Math.hypot(e.vx, e.vy);
    if (sp > MINE_MAX_SPEED) {
      e.vx *= MINE_MAX_SPEED / sp;
      e.vy *= MINE_MAX_SPEED / sp;
    }
    let nx = e.x + e.vx;
    let ny = e.y + e.vy;
    // Guinzaglio: resta entro `leash` px dalla base.
    const hx = nx - d.homeX;
    const hy = ny - d.homeY;
    const hd = Math.hypot(hx, hy);
    if (hd > d.leash) {
      nx = d.homeX + (hx / hd) * d.leash;
      ny = d.homeY + (hy / hd) * d.leash;
      e.vx *= 0.5;
      e.vy *= 0.5;
    }
    // Non entra nel terreno.
    if (wallAhead(t, nx, ny, Math.sign(e.vx) || 1, 9)) {
      nx = e.x;
      e.vx = 0;
    }
    const down = t.castSensor(nx, ny + 10, SensorDir.DOWN, 0, true);
    const up = t.castSensor(nx, ny - 10, SensorDir.UP, 0, true);
    if ((e.vy > 0 && down.found && down.distance < 0) || (e.vy < 0 && up.found && up.distance < 0)) {
      ny = e.y;
      e.vy = 0;
    }
    e.x = nx;
    e.y = ny;
  },
  draw: drawGravMine,
};

/** Gli otto nemici di zona, nell'ordine delle Zone 1–8. */
export const ZONE_BADNIK_PLUGINS: readonly BadnikPlugin[] = [
  skimmerPlugin,
  glyphSentryPlugin,
  slagRollerPlugin,
  icicleDropPlugin,
  threadSpiderPlugin,
  duneLurkerPlugin,
  strobeDronePlugin,
  gravMinePlugin,
];
