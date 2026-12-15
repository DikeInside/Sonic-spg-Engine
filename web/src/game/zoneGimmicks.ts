import { PHYS, SensorDir } from '../engine/constants';
import type { Player } from '../engine/player';
import type { TerrainMap } from '../engine/terrain';
import { drawBoostHoop, drawSandSkiff, drawSteamPiston, drawVineHammock } from '../gfx/zoneGimmickArt';
import type { GimmickInstance, GimmickPlugin, GimmickPluginContext, PluginConfigField } from './plugins';

/**
 * Quattro gimmick originali scritti come plugin con la sola Plugin API pubblica.
 *
 * Ognuno introduce una sola idea, che il giocatore attiva e capisce da solo:
 * - Pistone a vapore: una botola a filo del pavimento; ci sali, sbuffa e ti porta in alto.
 * - Amaca di liane: ogni rimbalzo di fila va più in alto, e la serie continua da un'amaca
 *   all'altra finché non tocchi terra (le bacche accese dicono a che punto sei).
 * - Zattera a vela: parte quando ci sali, si ferma ai muri e torna a casa quando scendi.
 * - Anello bussola: la freccia gira a scatti fra due direzioni; ti lancia dove punta quando entri.
 * Tutti i numeri regolabili stanno nei campi `config`, modificabili nell'Inspector dell'editor.
 */

type Config = Record<string, unknown> | undefined;

function cfg(config: Config, field: PluginConfigField): number {
  const v = Number(config?.[field.key]);
  return Number.isFinite(v) ? Math.max(field.min, Math.min(field.max, v)) : field.default;
}

function fieldsOf(fields: PluginConfigField[]): Record<string, PluginConfigField> {
  return Object.fromEntries(fields.map((f) => [f.key, f]));
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function inst(x: number, y: number, data: object): GimmickInstance {
  return { x, y, data: data as Record<string, unknown> };
}

/** Eroe e, se c'è, Tails. */
function actorsOf(ctx: GimmickPluginContext): Player[] {
  return ctx.sidekick ? [ctx.player, ctx.sidekick] : [ctx.player];
}

/** Distanza libera sopra (x, y) fino al primo soffitto solido, entro `reach` (Infinity se non c'è). */
function headroom(t: TerrainMap, x: number, y: number, reach: number): number {
  for (let off = 0; off <= reach; off += 16) {
    const s = t.castSensor(x, y - off, SensorDir.UP, 0, true);
    if (s.found && s.surfaceCoord <= y) return y - s.surfaceCoord;
  }
  return Infinity;
}

/** true se c'è un muro solido entro `reach` px nella direzione `dir`, all'altezza y. */
function wallWithin(t: TerrainMap, x: number, y: number, dir: number, reach: number): boolean {
  const s = t.castSensor(x + dir * reach, y, dir > 0 ? SensorDir.RIGHT : SensorDir.LEFT, 0, true);
  return s.found && s.distance <= 0;
}

/** y del centro di un personaggio portato in (x, y), senza farlo entrare nel pavimento sotto. */
function clearOfFloor(t: TerrainMap, x: number, y: number, heightRadius: number): number {
  const s = t.castSensor(x, y, SensorDir.DOWN, 0, false);
  if (s.found && s.surfaceCoord < y + heightRadius) return s.surfaceCoord - heightRadius;
  return y;
}

// ===========================================================================
// 1. Pistone a vapore — Foundry
// ===========================================================================

export interface SteamPistonData {
  rise: number;
  speed: number;
  wait: number;
  state: 'rest' | 'hiss' | 'up' | 'top' | 'down';
  t: number;
  /** Quanto è salito il piatto rispetto alla posizione di riposo (px). */
  lift: number;
}

const PISTON_FIELDS: PluginConfigField[] = [
  { key: 'rise', label: 'Salita px', default: 96, min: 32, max: 256, step: 8 },
  { key: 'speed', label: 'Velocità %', default: 100, min: 50, max: 200, step: 10 },
  { key: 'wait', label: 'Sosta frame', default: 60, min: 0, max: 240, step: 10 },
];
const PF = fieldsOf(PISTON_FIELDS);
export const PISTON_HALF_W = 20;
/** Sbuffo di avviso prima di partire. */
export const PISTON_HISS = 14;
/** Spazio da lasciare sopra il piatto perché l'eroe non resti schiacciato. */
export const PISTON_CLEARANCE = 44;
/** A riposo il piatto è a filo del pavimento: il punto d'appoggio ('ground', size 16) sta 16 px più su. */
const PISTON_REST = 16;
/** Spessore del piatto e mezza larghezza dello stelo, come nel disegno (zoneGimmickArt.ts). */
export const PISTON_PLATE_H = 9;
export const PISTON_STEM_HALF_W = 6;

/** y del piano del piatto (dove si appoggiano i piedi). */
export function pistonTopY(g: GimmickInstance): number {
  return g.y + PISTON_REST - (g.data as unknown as SteamPistonData).lift;
}

/** Spazio libero sopra il piatto: il minimo fra centro, bordi e chi ci sta sopra (anche sul bordo). */
function pistonRoom(g: GimmickInstance, ctx: GimmickPluginContext, top: number): number {
  const xs = [g.x - (PISTON_HALF_W - 2), g.x, g.x + (PISTON_HALF_W - 2)];
  for (const a of actorsOf(ctx)) {
    if (a.dead || Math.abs(a.x - g.x) > PISTON_HALF_W + a.widthRadius) continue;
    if (Math.abs(a.y + a.heightRadius - top) > 4) continue;
    xs.push(a.x - (a.widthRadius - 1), a.x, a.x + (a.widthRadius - 1));
  }
  let room = Infinity;
  for (const x of xs) room = Math.min(room, headroom(ctx.terrain, x, top - 1, PISTON_CLEARANCE + 16));
  return room;
}

export const steamPistonPlugin: GimmickPlugin = {
  kind: 'steam-piston',
  label: 'Pistone',
  biome: 'foundry',
  description:
    'Botola a strisce nel pavimento: salici sopra, sbuffa vapore e ti porta in alto su un pistone (Tails viene con te, ma da solo non la fa partire). Resta su finché ci state sopra, poi riscende piano. Si ferma da solo sotto un soffitto.',
  placement: 'ground',
  size: 16,
  editorBox: () => ({ left: -24, top: 0, right: 24, bottom: 26 }),
  config: PISTON_FIELDS,
  create: (x, y, config) =>
    inst(x, y, {
      rise: cfg(config, PF.rise),
      speed: cfg(config, PF.speed) / 100,
      wait: cfg(config, PF.wait),
      state: 'rest',
      t: 0,
      lift: 0,
    } satisfies SteamPistonData),
  step: (g, ctx) => {
    const d = g.data as unknown as SteamPistonData;
    const riding = (g.carrying ?? 0) > 0;
    const before = pistonTopY(g);
    // Parte solo per l'eroe: Tails che lo segue non lo manda su da solo (ma viene portato).
    const p = ctx.player;
    const heroOn =
      !p.dead &&
      p.grounded &&
      Math.abs(p.x - g.x) <= PISTON_HALF_W + p.widthRadius - 2 &&
      Math.abs(p.y + p.heightRadius - before) <= 1;
    switch (d.state) {
      case 'rest':
        if (heroOn) {
          d.state = 'hiss';
          d.t = PISTON_HISS;
          ctx.playSound?.('push');
        }
        break;
      case 'hiss':
        if (--d.t <= 0) d.state = 'up';
        break;
      case 'up': {
        const v = clamp(1.5 * d.speed, 0.5, 3);
        const room = pistonRoom(g, ctx, before);
        const next = Math.min(d.rise, d.lift + Math.min(v, Math.max(0, room - PISTON_CLEARANCE)));
        const blocked = next <= d.lift;
        d.lift = next;
        if (d.lift >= d.rise || blocked) {
          d.state = 'top';
          d.t = d.wait;
          ctx.playSound?.('spring');
        }
        break;
      }
      case 'top':
        if (riding) d.t = d.wait;
        else if (--d.t <= 0) d.state = 'down';
        break;
      case 'down':
        if (heroOn) {
          d.state = 'hiss';
          d.t = Math.ceil(PISTON_HISS / 2);
          break;
        }
        d.lift = Math.max(0, d.lift - clamp(0.75 * d.speed, 0.25, 1.5));
        if (d.lift <= 0) d.state = 'rest';
        break;
    }
    const top = pistonTopY(g);
    g.solid = { halfW: PISTON_HALF_W, topY: top, dy: top - before };
    // Lo stelo sotto il piatto è pieno: di lato ci si ferma, da sotto si sbatte la testa (come lo disegna l'arte).
    const shaftTop = top + PISTON_PLATE_H;
    const floor = g.y + PISTON_REST;
    g.solidBox =
      floor - shaftTop > 2 ? { halfW: PISTON_STEM_HALF_W, halfH: (floor - shaftTop) / 2, cx: g.x, cy: (floor + shaftTop) / 2 } : null;
  },
  draw: drawSteamPiston,
};

// ===========================================================================
// 2. Amaca di liane — Jungle
// ===========================================================================

export interface VineHammockData {
  power: number;
  levels: number;
  /** Livello del prossimo rimbalzo dell'eroe su questa amaca (per le bacche). */
  chain: number;
  /** Frame di schiacciamento dopo un rimbalzo (animazione). */
  squash: number;
  /** Frame di attesa per non contare due volte lo stesso contatto. */
  cooldown: number;
}

const HAMMOCK_FIELDS: PluginConfigField[] = [
  { key: 'power', label: 'Spinta %', default: 100, min: 60, max: 160, step: 10 },
  { key: 'levels', label: 'Livelli', default: 3, min: 1, max: 3, step: 1 },
  { key: 'width', label: 'Larghezza px', default: 40, min: 32, max: 64, step: 8 },
];
const HF = fieldsOf(HAMMOCK_FIELDS);
/** Velocità verso l'alto dei tre rimbalzi (poi moltiplicate per la spinta): circa 130, 205 e 300 px. */
export const HAMMOCK_BOUNCE = [7.5, 9.5, 11.5] as const;
/** Sotto questa velocità orizzontale (px/frame) chi rimbalza è considerato fermo. */
export const HAMMOCK_DRIFT = 1.5;

/**
 * La rete è incurvata: chi atterra fuori centro riceve una piccola spinta che lo riporta al centro
 * nel corso del rimbalzo (spostamento diviso per il tempo di volo), così ricade sulla rete.
 */
export function hammockCenterPull(offset: number, bounceVy: number): number {
  const flight = (2 * Math.abs(bounceVy)) / PHYS.GRV;
  const pull = flight > 0 ? -offset / flight : 0;
  return Number.isFinite(pull) ? clamp(pull, -1, 1) : 0;
}

/**
 * Rimbalzi di fila dell'eroe, condivisi da tutte le amache: saltando da un'amaca all'altra la serie
 * continua; si azzera quando l'eroe tocca terra.
 */
const heroChain = new WeakMap<Player, number>();

export function hammockTopY(g: GimmickInstance): number {
  return g.y - 6;
}

export function hammockHalfW(g: GimmickInstance): number {
  return Number((g.data as { width?: number }).width ?? 40) / 2;
}

export const vineHammockPlugin: GimmickPlugin = {
  kind: 'vine-hammock',
  label: 'Amaca',
  biome: 'jungle',
  description:
    'Amaca di liane tesa fra due pali: ci rimbalzi sopra. Ogni rimbalzo di fila va più in alto, anche passando da un\'amaca all\'altra; le bacche accese dicono quanto. La rete ti riporta al centro: per passare all\'amaca vicina spingiti di lato. Toccando terra si riparte dal primo.',
  placement: 'ground',
  size: 16,
  editorBox: (c) => {
    const half = clamp(Number(c.width) || 40, 32, 64) / 2;
    return { left: -half - 4, top: -14, right: half + 4, bottom: 16 };
  },
  config: HAMMOCK_FIELDS,
  create: (x, y, config) =>
    inst(x, y, {
      power: cfg(config, HF.power) / 100,
      levels: Math.round(cfg(config, HF.levels)),
      width: cfg(config, HF.width),
      chain: 0,
      squash: 0,
      cooldown: 0,
    } satisfies VineHammockData & { width: number }),
  step: (g, ctx) => {
    const d = g.data as unknown as VineHammockData;
    if (d.squash > 0) d.squash--;
    if (d.cooldown > 0) d.cooldown--;
    const top = hammockTopY(g);
    const half = hammockHalfW(g);
    const p = ctx.player;
    // Sull'amaca non si sta mai in piedi: chi è a terra ha interrotto la serie di rimbalzi.
    if (p.grounded) heroChain.set(p, 0);
    let chain = heroChain.get(p) ?? 0;
    for (const a of actorsOf(ctx)) {
      if (a.dead || a.ysp <= 0) continue;
      if (Math.abs(a.x - g.x) > half + a.widthRadius - 4) continue;
      const feet = a.y + a.heightRadius;
      // Anche chi cade veloce (fino a 16 px per frame) e l'ha attraversata in questo frame.
      const touching = feet >= top - 2 && feet <= top + 12;
      const crossed = feet - a.ysp <= top + 2 && feet >= top;
      if (!touching && !crossed) continue;
      const level = a === p ? Math.min(chain, d.levels - 1) : 0;
      const vy = -HAMMOCK_BOUNCE[level] * d.power;
      a.launchFromSpring(0, vy);
      // Chi arriva quasi fermo viene riportato al centro (la deriva di prima si annulla);
      // a chi arriva lanciato si aggiunge solo la piccola spinta, senza frenarlo.
      const pull = hammockCenterPull(clamp(a.x - g.x, -half, half), vy);
      a.xsp = Math.abs(a.xsp) <= HAMMOCK_DRIFT ? pull : a.xsp + pull;
      a.y = top - a.heightRadius - 1;
      if (a === p && d.cooldown === 0) {
        chain = Math.min(chain + 1, HAMMOCK_BOUNCE.length - 1);
        heroChain.set(p, chain);
      }
      d.cooldown = 6;
      d.squash = 10;
      ctx.playSound?.('spring');
    }
    d.chain = Math.min(chain, d.levels - 1);
  },
  draw: drawVineHammock,
};

// ===========================================================================
// 3. Zattera a vela — Desert
// ===========================================================================

export interface SandSkiffData {
  distance: number;
  speed: number;
  dir: number;
  homeX: number;
  state: 'dock' | 'wobble' | 'sail' | 'stop' | 'back';
  t: number;
  /** Frame passati senza nessuno sopra. */
  empty: number;
  /** Fase dell'ondeggiamento (animazione della vela). */
  sway: number;
}

const SKIFF_FIELDS: PluginConfigField[] = [
  { key: 'distance', label: 'Tragitto px', default: 256, min: 64, max: 960, step: 16 },
  { key: 'speed', label: 'Velocità %', default: 100, min: 50, max: 200, step: 10 },
  { key: 'dir', label: 'Verso (0 dx, 1 sx)', default: 0, min: 0, max: 1, step: 1 },
];
const SF = fieldsOf(SKIFF_FIELDS);
export const SKIFF_HALF_W = 24;
export const SKIFF_WOBBLE = 10;
/** Frame vuota prima di tornare a casa. */
export const SKIFF_RETURN_DELAY = 90;
/** Fin dove arriva chi sta sulla prua: mezza zattera, più un eroe sul bordo (31 px) e il suo corpo. */
const SKIFF_RIDER_REACH = 16;

export function skiffTopY(g: GimmickInstance): number {
  return g.y - 4;
}

export const sandSkiffPlugin: GimmickPlugin = {
  kind: 'sand-skiff',
  label: 'Zattera',
  biome: 'desert',
  description:
    'Zattera a vela sospesa: quando ci sali ondeggia e parte nel verso della vela. Si ferma a fine tragitto o contro un muro; se scendi, dopo un po\' torna a casa da sola.',
  placement: 'air',
  size: 16,
  editorBox: () => ({ left: -27, top: -28, right: 27, bottom: 10 }),
  config: SKIFF_FIELDS,
  create: (x, y, config) =>
    inst(x, y, {
      distance: cfg(config, SF.distance),
      speed: cfg(config, SF.speed) / 100,
      dir: Math.round(cfg(config, SF.dir)) === 1 ? -1 : 1,
      homeX: x,
      state: 'dock',
      t: 0,
      empty: 0,
      sway: 0,
    } satisfies SandSkiffData),
  step: (g, ctx) => {
    const d = g.data as unknown as SandSkiffData;
    const riding = (g.carrying ?? 0) > 0;
    d.empty = riding ? 0 : d.empty + 1;
    d.sway += riding ? 0.2 : 0.06;
    const top = skiffTopY(g);
    const x0 = g.x;
    /** Muro davanti allo scafo, o davanti a chi sta sulla prua (piedi, busto e testa). */
    const blocked = (dir: number, v: number): boolean => {
      const t = ctx.terrain;
      const edge = g.x + dir * SKIFF_HALF_W;
      if (wallWithin(t, edge, top + 3, dir, v + 1)) return true;
      for (const y of [top - 6, top - 20, top - 36]) if (wallWithin(t, edge, y, dir, v + SKIFF_RIDER_REACH)) return true;
      return false;
    };
    switch (d.state) {
      case 'dock':
        if (riding) {
          d.state = 'wobble';
          d.t = SKIFF_WOBBLE;
        }
        break;
      case 'wobble':
        if (--d.t <= 0) d.state = 'sail';
        break;
      case 'sail': {
        const v = clamp(1.6 * d.speed, 0.5, 3.5);
        const travelled = Math.abs(g.x - d.homeX);
        const left = d.distance - travelled;
        if (left <= 0 || blocked(d.dir, v)) {
          d.state = 'stop';
          break;
        }
        g.x += d.dir * Math.min(v, left);
        if (!riding && d.empty > SKIFF_RETURN_DELAY) d.state = 'back';
        break;
      }
      case 'stop':
        if (!riding && d.empty > SKIFF_RETURN_DELAY) d.state = 'back';
        break;
      case 'back': {
        if (riding) {
          d.state = 'wobble';
          d.t = SKIFF_WOBBLE;
          break;
        }
        const v = clamp(1.0 * d.speed, 0.4, 2);
        const toHome = d.homeX - g.x;
        if (Math.abs(toHome) <= v) {
          g.x = d.homeX;
          d.state = 'dock';
          break;
        }
        const dir = Math.sign(toHome);
        if (blocked(dir, v)) break;
        g.x += dir * v;
        break;
      }
    }
    g.solid = { halfW: SKIFF_HALF_W, topY: top, dx: g.x - x0 };
  },
  draw: drawSandSkiff,
};

// ===========================================================================
// 4. Anello bussola — Neon
// ===========================================================================

export interface BoostHoopData {
  /** Prima direzione della freccia, in gradi (0 = destra, 90 = su). */
  angle: number;
  /** Ampiezza del giro: la freccia va avanti e indietro fra angle e angle + sweep, a scatti di 45°. */
  sweep: number;
  speed: number;
  /** Frame dall'inizio: decide dove punta la freccia. */
  phase: number;
  /** Direzione attuale della freccia. */
  aim: number;
  /** Pausa dopo un lancio, separata per l'eroe e per Tails. */
  cooldown: number;
  cooldownTails: number;
  flash: number;
  /** true negli ultimi frame prima che la freccia scatti (le frecce lampeggiano). */
  turning: boolean;
}

const HOOP_FIELDS: PluginConfigField[] = [
  { key: 'angle', label: 'Direzione °', default: 0, min: 0, max: 315, step: 45 },
  { key: 'sweep', label: 'Giro ° (0 fisso)', default: 0, min: 0, max: 180, step: 45 },
  { key: 'speed', label: 'Velocità', default: 10, min: 6, max: 16, step: 1 },
  { key: 'size', label: 'Raggio px', default: 14, min: 10, max: 24, step: 2 },
];
const OF = fieldsOf(HOOP_FIELDS);
export const HOOP_COOLDOWN = 24;
/** Frame fra uno scatto della freccia e il successivo. */
export const HOOP_TURN = 50;
/** Frame prima dello scatto in cui le frecce lampeggiano. */
export const HOOP_TURN_WARN = 12;

/** Direzione della freccia al frame `phase`: avanti e indietro fra angle e angle + sweep. */
export function hoopAim(angle: number, sweep: number, phase: number): number {
  const n = Math.round(sweep / 45);
  if (n <= 0) return angle;
  const idx = Math.floor(Math.max(0, phase) / HOOP_TURN) % (2 * n);
  const pos = idx <= n ? idx : 2 * n - idx;
  return (angle + pos * 45) % 360;
}

/** true negli ultimi frame prima che la freccia scatti (per l'avviso). */
export function hoopTurningSoon(sweep: number, phase: number): boolean {
  return sweep > 0 && phase % HOOP_TURN >= HOOP_TURN - HOOP_TURN_WARN;
}

/** Spinta (vx, vy) per una direzione in gradi, 0 = destra, 90 = su. */
export function hoopLaunch(aim: number, speed: number): { vx: number; vy: number } {
  const rad = (aim * Math.PI) / 180;
  const round = (v: number) => Math.round(v * 1000) / 1000 + 0;
  return { vx: round(Math.cos(rad) * speed), vy: round(-Math.sin(rad) * speed) };
}

export const boostHoopPlugin: GimmickPlugin = {
  kind: 'boost-hoop',
  label: 'Anello bussola',
  biome: 'neon',
  description:
    'Anello di luce: attraversalo e ti lancia dove punta la freccia. Con «Giro» oltre 0 la freccia gira a scatti fra due direzioni (i punti sul bordo dicono quali) e lampeggia prima di girare: bisogna entrare al momento giusto.',
  placement: 'air',
  size: 16,
  editorBox: (c) => {
    const r = clamp(Number(c.size) || 14, 10, 24) + 4;
    return { left: -r, top: -r, right: r, bottom: r };
  },
  config: HOOP_FIELDS,
  create: (x, y, config) => {
    const angle = cfg(config, OF.angle);
    return inst(x, y, {
      angle,
      sweep: cfg(config, OF.sweep),
      speed: cfg(config, OF.speed),
      radius: cfg(config, OF.size),
      phase: 0,
      aim: angle,
      cooldown: 0,
      cooldownTails: 0,
      flash: 0,
      turning: false,
    } satisfies BoostHoopData & { radius: number });
  },
  step: (g, ctx) => {
    const d = g.data as unknown as BoostHoopData & { radius: number };
    d.phase++;
    d.aim = hoopAim(d.angle, d.sweep, d.phase);
    d.turning = hoopTurningSoon(d.sweep, d.phase);
    if (d.flash > 0) d.flash--;
    if (d.cooldown > 0) d.cooldown--;
    if (d.cooldownTails > 0) d.cooldownTails--;
    const { vx, vy } = hoopLaunch(d.aim, d.speed);
    for (const a of actorsOf(ctx)) {
      const isHero = a === ctx.player;
      if (a.dead || (isHero ? d.cooldown : d.cooldownTails) > 0) continue;
      if (Math.hypot(a.x - g.x, a.y - g.y) > d.radius + 4) continue;
      a.x = g.x;
      // Al centro dell'anello, ma mai dentro il pavimento; chi è a terra ci resta se non va in su.
      if (!a.grounded || vy < 0) a.y = clearOfFloor(ctx.terrain, g.x, g.y, a.heightRadius);
      if (vy === 0) {
        // Lancio orizzontale: chi è a terra resta a terra (come una pedana turbo).
        a.launchFromSpring(vx, 0, 16);
        if (!a.grounded) a.ysp = 0;
      } else {
        a.launchFromSpring(vx, vy, 0);
        // Anche in verticale la spinta laterale è quella della freccia, non la corsa di prima.
        a.xsp = vx;
        a.gsp = vx;
      }
      if (isHero) d.cooldown = HOOP_COOLDOWN;
      else d.cooldownTails = HOOP_COOLDOWN;
      d.flash = 14;
      ctx.playSound?.('dash_pad');
    }
  },
  draw: drawBoostHoop,
};

export const ZONE_GIMMICK_PLUGINS: readonly GimmickPlugin[] = [steamPistonPlugin, vineHammockPlugin, sandSkiffPlugin, boostHoopPlugin];
