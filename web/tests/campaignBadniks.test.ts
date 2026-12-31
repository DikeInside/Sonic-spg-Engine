import { beforeAll, describe, expect, it, vi } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player, type InputState } from '../src/engine/player';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import {
  CAMPAIGN_BADNIKS,
  REDESIGNED_ACTS,
  ZONE_BADNIK_TIERS,
  campaignBadnikConfig,
  encounterBody,
  encounterReach,
  encounterTrap,
  placeCampaignBadniks,
  type CampaignBadnik,
  type ClearKind,
} from '../src/game/campaignBadniks';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import type { SpringDir } from '../src/game/objectTypes';
import { getBadnikPlugin, pluginConfigDefaults, type BadnikPlugin } from '../src/game/plugins';
import { RAW_STAGE_BUILDERS, buildCampaignV2Stage } from '../src/game/stageBuilders';
import { STAGES, buildStage } from '../src/game/stages';
import { StageSim, freshStageState } from '../src/game/stageSim';
import { NO_INPUT, runBot } from './kit';
import {
  ICICLE_HALF,
  ISLAND_ART_DEPTH,
  SKIMMER_SIGHT,
  STROBE_SIGHT,
  groundBelow,
  hangPointAbove,
  type IcicleDropData,
  type ThreadSpiderData,
} from '../src/game/zoneBadniks';

beforeAll(() => registerBuiltinPlugins());

const GROUND = new Set(['glyph-sentry', 'slag-roller', 'dune-lurker']);
/** Act 1 senza incontri: la presentazione della Zona apre l'Act 2. */
const INTRO_IN_ACT2 = ['neon', 'fortress'];
/** Altezza sul pavimento dei Badnik che volano. */
const FLY_HEIGHT: Record<string, number> = { skimmer: 104, 'strobe-drone': 24, 'grav-mine': 56 };

function plugin(kind: string): BadnikPlugin {
  const p = getBadnikPlugin(kind);
  if (!p) throw new Error(`plugin ${kind} non registrato`);
  return p;
}

/** Pavimento piano (entro 4 px) da x0 a x1, alla quota `floor`. */
function flat(level: LevelData, x0: number, x1: number, floor: number): boolean {
  for (let x = x0; x <= x1; x += 8) {
    const g = groundBelow(level.terrain, x, floor - 8, 24);
    if (g === null || Math.abs(g - floor) > 4) return false;
  }
  return true;
}

/** Massimo scarto del pavimento a ±24 px da x rispetto a `floor` (Infinity se c'è un buco). */
function floorAround(level: LevelData, x: number, floor: number): number {
  let worst = 0;
  for (let d = -24; d <= 24; d += 8) {
    const g = groundBelow(level.terrain, x + d, floor - 16, 32);
    worst = g === null ? Infinity : Math.max(worst, Math.abs(g - floor));
  }
  return worst;
}

/** Pavimento da x0 a x1 (campioni ogni 8 px): il punto più alto, il più basso, il gradino più grande; null se c'è un buco. */
function profile(level: LevelData, x0: number, x1: number, floor: number): { hi: number; lo: number; step: number } | null {
  let hi = Infinity, lo = -Infinity, step = 0;
  let prev: number | null = null;
  for (let x = x0; x <= x1; x += 8) {
    const g = groundBelow(level.terrain, x, floor - 48, 96);
    if (g === null) return null;
    hi = Math.min(hi, g);
    lo = Math.max(lo, g);
    if (prev !== null) step = Math.max(step, Math.abs(g - prev));
    prev = g;
  }
  return { hi, lo, step };
}

/** Il pavimento su cui si gioca l'incontro. */
function encounterFloor(level: LevelData, b: CampaignBadnik): number {
  if (b.kind in FLY_HEIGHT) return b.y + FLY_HEIGHT[b.kind];
  if (GROUND.has(b.kind)) return b.y + plugin(b.kind).hitboxRadius;
  return floorUnder(level, b)!;
}

/** Pavimento sotto un Badnik. */
function floorUnder(level: LevelData, b: CampaignBadnik): number | null {
  return groundBelow(level.terrain, b.x, b.y, 240);
}

/** Segnapunti del livello originale che un oggetto spostato da x a nx scavalcherebbe. */
function checkpointsBetween(raw: LevelData, x: number, nx: number, self?: number): number[] {
  return raw.objects.checkpoints.map((q) => q.x).filter((c) => c !== self && (c - x) * (c - nx) < 0);
}

/**
 * Il primo posto libero per un acceleratore subito dopo il corpo del nemico, o null: entro 480 px da dove era,
 * sullo stesso pavimento (davanti può salire di al più 4 px), senza scavalcare segnapunti, lontano dagli altri
 * oggetti del livello originale (48 px), dai loop e dagli altri ritocchi dello stesso incontro (`taken`).
 */
function padSpot(raw: LevelData, b: CampaignBadnik, pad: { x: number; y: number }, taken: number[]): number | null {
  const t = raw.terrain;
  const g0 = groundBelow(t, pad.x, pad.y - 24, 96);
  if (g0 === null) return null;
  const pts: [number, number][] = [];
  for (const arr of Object.values(raw.objects)) {
    if (!Array.isArray(arr)) continue;
    for (const q of arr as Record<string, unknown>[]) {
      const x = (q.x ?? q.startX ?? q.pivotX) as number | undefined;
      const y = (q.y ?? q.startY ?? q.pivotY) as number | undefined;
      if (typeof x === 'number' && typeof y === 'number') pts.push([x, y]);
    }
  }
  const base = encounterBody(b) + 33;
  for (let k = 0; k < 48; k++) {
    const nx = Math.round(b.x + base + k * 8);
    if (Math.abs(nx - pad.x) > 480) continue;
    if (taken.some((q) => Math.abs(q - nx) < 48) || checkpointsBetween(raw, pad.x, nx).length) continue;
    if (groundBelow(t, nx - 16, pad.y - 24, 96) !== g0 || groundBelow(t, nx, pad.y - 24, 96) !== g0) continue;
    const ahead = groundBelow(t, nx + 16, pad.y - 24, 96);
    if (!(ahead !== null && ahead <= g0 && g0 - ahead <= 4)) continue;
    if (pts.some(([px, py]) => !(px === pad.x && py === pad.y) && Math.abs(px - nx) < 48 && Math.abs(py - pad.y) < 64)) continue;
    if ((raw.loops ?? []).some((l) => Math.abs(l.centerTx * TILE_SIZE - nx) < l.radiusTiles * TILE_SIZE + 16)) continue;
    return nx;
  }
  return null;
}

describe('Badnik delle Zone nella campagna v2 (percorsi storici)', () => {
  it('ogni Act ha il Badnik della sua Zona, da uno a tre incontri (Neon e Fortress Act 1 nessuno, gli Act ridisegnati da quattro a sei)', () => {
    let total = 0;
    for (const st of STAGES) {
      const list = CAMPAIGN_BADNIKS[st.id];
      total += list.length;
      if (REDESIGNED_ACTS.includes(st.id)) {
        // Il disegno lascia liberi i posti: niente ritocchi, niente nemici sostituiti, niente mensole aggiunte
        expect(list.length, st.id).toBeGreaterThanOrEqual(4);
        expect(list.length, st.id).toBeLessThanOrEqual(6);
        for (const b of list) expect([b.clear, b.replaces, b.ledge], `${st.id} ${b.x}`).toEqual([undefined, undefined, undefined]);
        continue;
      }
      // Neon Metropolis Act 1 e Orbital Fortress Act 1 non hanno un posto giusto per la presentazione con piccoli
      // ritocchi: la Zona presenta il suo Badnik nell'Act 2 (si rivede quando si rifanno i livelli)
      expect(list.length, st.id).toBeGreaterThanOrEqual(INTRO_IN_ACT2.includes(st.id) ? 0 : 1);
      expect(list.length, st.id).toBeLessThanOrEqual(INTRO_IN_ACT2.includes(st.id) ? 0 : 3);
      for (const b of list) expect(plugin(b.kind).biome, `${st.id} ${b.kind}`).toBe(st.biome);
      const placed = buildCampaignV2Stage(st.id).objects.pluginBadniks;
      expect(placed.map((p) => [p.kind, p.startX, p.startY, p.config]), st.id).toEqual(
        list.map((b) => [b.kind, b.x, b.y, campaignBadnikConfig(b)])
      );
    }
    expect(total).toBeGreaterThanOrEqual(38);
  });

  it('il primo incontro della Zona è la presentazione, poi i parametri normali; l\'Act 2 usa la variante difficile', () => {
    for (const zone of new Set(STAGES.map((s) => s.zoneNumber))) {
      const acts = STAGES.filter((s) => s.zoneNumber === zone).sort((a, b) => a.act - b.act);
      const tiers = acts.flatMap((st) => [...CAMPAIGN_BADNIKS[st.id]].sort((a, b) => a.x - b.x).map((b) => [st.act, b.tier] as const));
      expect(tiers.length, `Zona ${zone}`).toBeGreaterThan(0);
      expect(tiers, `Zona ${zone}`).toEqual(tiers.map(([act], i) => [act, i === 0 ? 'intro' : act === 1 ? 'normal' : 'hard']));
    }
  });

  it('la difficoltà cresce da presentazione a normale a difficile, parametro per parametro', () => {
    // +1: più alto è più difficile; -1: più basso è più difficile (attese, ricariche, cicli)
    const HARDER: Record<string, 1 | -1> = {
      dive: 1, speed: 1, range: 1, every: -1, mode: 1, cycle: -1, width: 1, regrow: -1, shards: 1,
      pause: -1, sniff: 1, leap: 1, reload: -1, laser: 1, accel: 1, leash: 1,
    };
    for (const [kind, t] of Object.entries(ZONE_BADNIK_TIERS)) {
      const keys = Object.keys(t.intro);
      expect(Object.keys(t.normal), kind).toEqual(keys);
      expect(Object.keys(t.hard), kind).toEqual(keys);
      for (const [a, b] of [['intro', 'normal'], ['normal', 'hard']] as const) {
        let harder = 0;
        for (const k of keys) {
          expect(HARDER[k], `${kind}.${k}: verso non dichiarato`).toBeDefined();
          const d = (t[b][k] - t[a][k]) * HARDER[k];
          expect(d, `${kind}.${k} da ${a} a ${b}`).toBeGreaterThanOrEqual(0);
          if (d > 0) harder++;
        }
        expect(harder, `${kind}: ${b} uguale a ${a}`).toBeGreaterThan(0);
      }
    }
  });

  it('i parametri esistono e restano nei limiti del plugin', () => {
    for (const [kind, tiers] of Object.entries(ZONE_BADNIK_TIERS)) {
      const fields = plugin(kind).config ?? [];
      for (const tier of Object.values(tiers)) {
        for (const [key, v] of Object.entries(tier)) {
          const f = fields.find((q) => q.key === key);
          expect(f, `${kind}.${key}`).toBeDefined();
          expect(v, `${kind}.${key}`).toBeGreaterThanOrEqual(f!.min);
          expect(v, `${kind}.${key}`).toBeLessThanOrEqual(f!.max);
        }
      }
    }
    for (const st of STAGES) {
      for (const b of CAMPAIGN_BADNIKS[st.id]) {
        const fields = plugin(b.kind).config ?? [];
        for (const [key, v] of Object.entries(b.config ?? {})) {
          const f = fields.find((q) => q.key === key);
          expect(f && v >= f.min && v <= f.max, `${st.id} ${b.kind}.${key}=${v}`).toBe(true);
        }
      }
    }
  });

  it('ogni nemico classico sostituito c\'è una sola volta nel livello e sparisce', () => {
    for (const st of STAGES) {
      const raw = RAW_STAGE_BUILDERS[st.id]().objects.enemies;
      const built = buildCampaignV2Stage(st.id).objects.enemies;
      const replaced = CAMPAIGN_BADNIKS[st.id].filter((b) => b.replaces);
      for (const b of replaced) {
        const [kind, x] = b.replaces!;
        expect(raw.filter((e) => e.kind === kind && e.startX === x).length, `${st.id} ${kind}@${x}`).toBe(1);
        expect(built.some((e) => e.kind === kind && e.startX === x), `${st.id} ${kind}@${x}`).toBe(false);
      }
      const removed = CAMPAIGN_BADNIKS[st.id].flatMap((b) => b.clear ?? []).filter((q) => q[0] === 'enemy');
      expect(built.length, st.id).toBe(raw.length - replaced.length - removed.length);
    }
  });

  it('il posto è adatto al nemico: pavimento senza buchi, soffitto o isola sopra, aria libera', () => {
    for (const st of STAGES) {
      const level = buildCampaignV2Stage(st.id);
      const t = level.terrain;
      for (const b of CAMPAIGN_BADNIKS[st.id]) {
        const where = `${st.id} ${b.kind}@${b.x}`;
        const cfg = campaignBadnikConfig(b);
        const floor = floorUnder(level, b);
        expect(floor, where).not.toBeNull();
        if (level.waterLevelY !== undefined) expect(floor!, `${where}: sott'acqua`).toBeLessThan(level.waterLevelY);
        if (GROUND.has(b.kind)) {
          // Appoggiato al pavimento, piano dove nasce; chi cammina segue il suolo, quindi basta una pattuglia
          // senza buchi e senza gradini (le dune possono salire e scendere di più)
          expect(floor! - b.y, where).toBe(plugin(b.kind).hitboxRadius);
          const dune = b.kind === 'dune-lurker';
          expect(flat(level, b.x - (dune ? 16 : 24), b.x + (dune ? 16 : 24), floor!), where).toBe(true);
          expect(hangPointAbove(t, b.x, floor! - 32, 16), `${where}: niente soffitto addosso`).toBeNull();
          if (cfg.patrol) {
            const pr = profile(level, b.x - cfg.patrol / 2 - 16, b.x + cfg.patrol / 2 + 16, floor!);
            expect(pr, `${where}: buco nella pattuglia`).not.toBeNull();
            expect(pr!.step, `${where}: gradino`).toBeLessThanOrEqual(dune ? 8 : 6);
            expect(pr!.lo - pr!.hi, `${where}: dislivello`).toBeLessThanOrEqual(dune ? 64 : 32);
          }
        } else if (b.kind === 'icicle-drop') {
          // Appeso subito sotto il soffitto o l'isola, abbastanza in basso da restare nell'inquadratura
          expect(hangPointAbove(t, b.x, b.y, ICICLE_HALF + 8), where).toBe(b.y - ICICLE_HALF);
          expect(floor! - (b.y - ICICLE_HALF), where).toBeGreaterThanOrEqual(56);
          expect(floor! - (b.y - ICICLE_HALF), where).toBeLessThanOrEqual(112);
          // Sotto c'è pavimento, al più in discesa; la presentazione lo vuole piano
          expect(floorAround(level, b.x, floor!), where).toBeLessThanOrEqual(b.tier === 'intro' ? 4 : 12);
        } else if (b.kind === 'thread-spider') {
          // Il filo parte 14 px sotto il punto d'aggancio e arriva all'altezza della testa dell'eroe
          expect(hangPointAbove(t, b.x, b.y, 160), where).toBe(b.y - 14);
          expect(floor! - (b.y - 14), `${where}: resta nell'inquadratura`).toBeLessThanOrEqual(128);
          expect(floorAround(level, b.x, floor!), where).toBeLessThanOrEqual(12);
          expect(b.y + cfg.length, where).toBeLessThanOrEqual(floor! - 20);
          expect(b.y + cfg.length, where).toBeGreaterThanOrEqual(floor! - 40);
        } else {
          // In volo: alla sua quota sopra il punto più alto del pavimento che sorvola, che non sale né scende
          // troppo (il Gabbiadrone vola alto e regge 16 px; lo Strobodrone spara basso: 8 px; la Gravimina insegue
          // l'eroe in ogni direzione, entro il guinzaglio: regge un avvallamento di 24 px)
          const reach = b.kind === 'grav-mine' ? 32 : cfg.patrol + 16;
          const pr = profile(level, b.x - reach, b.x + reach, floor!);
          expect(pr, `${where}: buco sotto`).not.toBeNull();
          expect(pr!.hi - b.y, where).toBe(FLY_HEIGHT[b.kind]);
          expect(pr!.lo - pr!.hi, `${where}: dislivello`).toBeLessThanOrEqual(
            b.kind === 'skimmer' ? 16 : b.kind === 'grav-mine' ? 24 : 8
          );
          const r = plugin(b.kind).hitboxRadius;
          for (let dx = -reach; dx <= reach; dx += 16) {
            expect(hangPointAbove(t, b.x + dx, b.y, r + 12), `${where} dx ${dx}: soffitto`).toBeNull();
            const g = groundBelow(t, b.x + dx, b.y, 240);
            expect(g === null || g >= b.y + r + 12, `${where} dx ${dx}: pavimento ${g}`).toBe(true);
          }
          if (b.kind === 'skimmer') expect(b.y + cfg.dive, `${where}: il tuffo resta sopra il pavimento`).toBeLessThan(floor!);
        }
      }
    }
  });

  it('le mensole aggiunte occupano solo spazio vuoto, lontano da oggetti, e ci si può salire sopra', () => {
    let ledges = 0;
    for (const st of STAGES) {
      const raw = RAW_STAGE_BUILDERS[st.id]();
      const built = buildCampaignV2Stage(st.id);
      const points: [number, number][] = [];
      // Gli oggetti del livello vero, compresi quelli spostati dai ritocchi (non i Badnik della Zona)
      for (const [key, arr] of Object.entries(built.objects)) {
        if (!Array.isArray(arr) || key === 'pluginBadniks') continue;
        for (const o of arr as Record<string, unknown>[]) {
          const x = (o.x ?? o.startX ?? o.pivotX) as number | undefined;
          const y = (o.y ?? o.startY ?? o.pivotY) as number | undefined;
          if (typeof x === 'number' && typeof y === 'number') points.push([x, y]);
        }
      }
      for (const b of CAMPAIGN_BADNIKS[st.id]) {
        if (!b.ledge) continue;
        ledges++;
        const [tx0, tx1, ty] = b.ledge;
        const where = `${st.id} mensola ${tx0}-${tx1}@${ty}`;
        expect(tx1 - tx0, where).toBe(3);
        expect(b.x >= tx0 * TILE_SIZE && b.x < (tx1 + 1) * TILE_SIZE, where).toBe(true);
        // Tre righe libere sopra (ci si sta in piedi) e niente fra la mensola e il pavimento
        const floorRow = Math.floor(floorUnder(built, b)! / TILE_SIZE);
        for (let y = ty - 3; y < floorRow; y++) {
          for (let x = tx0 - 1; x <= tx1 + 1; x++) {
            expect(raw.terrain.getTileDefAt(x, y, 0).kind, `${where}: tile ${x},${y}`).toBe('empty');
            const now = built.terrain.getTileDefAt(x, y, 0).kind;
            expect(now, `${where}: tile ${x},${y}`).toBe(y === ty && x >= tx0 && x <= tx1 ? 'top_only' : 'empty');
          }
        }
        // Niente anelli o oggetti attorno al disegno della mensola (spesso ISLAND_ART_DEPTH px), con margine:
        // un arco di anelli lì sotto porterebbe a saltare dentro il nemico appeso
        const near = points.filter(
          ([x, y]) =>
            x >= tx0 * TILE_SIZE - 40 &&
            x <= (tx1 + 1) * TILE_SIZE + 40 &&
            y >= ty * TILE_SIZE - 64 &&
            y <= ty * TILE_SIZE + ISLAND_ART_DEPTH + 40
        );
        expect(near, where).toEqual([]);
      }
    }
    expect(ledges).toBeGreaterThan(0);
  });

  it("niente trappole: vicino all'incontro nessun oggetto ferma o lancia l'eroe, nessun altro nemico", () => {
    for (const st of STAGES) {
      // Il livello vero, con i ritocchi: un oggetto spostato non deve finire in un altro incontro
      const level = buildCampaignV2Stage(st.id);
      for (const b of CAMPAIGN_BADNIKS[st.id]) {
        expect(encounterTrap(level, b, encounterFloor(level, b)), `${st.id} ${b.kind}@${b.x}`).toBeNull();
      }
    }
  });

  it("la regola delle trappole vede gli oggetti attorno all'incontro, larghi o stretti, prima o dopo", () => {
    const clean = () => buildCampaignV2Stage('neon2');
    const b = CAMPAIGN_BADNIKS.neon2[0];
    const floor = encounterFloor(clean(), b);
    const reach = encounterReach(b);
    // Lo Strobodrone vede l'eroe fino a 180 px oltre la pattuglia: un monitor lì dentro è una trappola
    expect(reach).toBe(campaignBadnikConfig(b).patrol + STROBE_SIGHT);
    // Il Gabbiadrone picchia su chi vede fino a 60 px oltre la pattuglia; il suo corpo resta nella pattuglia
    const sk = CAMPAIGN_BADNIKS.act1[0];
    expect(encounterReach(sk)).toBe(campaignBadnikConfig(sk).patrol + SKIMMER_SIGHT);
    expect(encounterBody(sk)).toBe(campaignBadnikConfig(sk).patrol + 16);
    const withObj = (add: (l: LevelData) => void) => {
      const l = clean();
      add(l);
      return encounterTrap(l, b, floor);
    };
    expect(withObj(() => {})).toBeNull();
    expect(withObj((l) => l.objects.monitors.push({ x: b.x - reach, y: floor - 16, kind: 'ring', broken: false }))).toBe('monitor');
    expect(withObj((l) => l.objects.bumpers.push({ x: b.x + reach + 20, y: floor - 48, hitTimer: 0, hitsLeft: 0 }))).toBe('respingente');
    // Le sabbie hanno la x al centro: metà della loro larghezza arriva fino all'incontro
    expect(withObj((l) => l.objects.quicksands.push({ x: b.x + reach + 32 + 60, y: floor, width: 160, sink: 0 }))).toBe('sabbie');
    // Un acceleratore conta anche dopo il Badnik, dentro l'incontro, e fino a 160 px prima
    expect(withObj((l) => l.objects.dashPads.push({ x: b.x + 40, y: floor - 8, dir: 1, cooldown: 0 }))).toBe('acceleratore');
    expect(withObj((l) => l.objects.dashPads.push({ x: b.x - reach - 150, y: floor - 8, dir: 1, cooldown: 0 }))).toBe('acceleratore');
    expect(withObj((l) => l.objects.dashPads.push({ x: b.x - reach - 200, y: floor - 8, dir: 1, cooldown: 0 }))).toBeNull();
    // Dopo il nemico conta solo il suo corpo, se l'acceleratore spinge avanti (porta via chi l'ha superato);
    // se spinge indietro, rimanda l'eroe nel raggio del laser
    const body = encounterBody(b);
    expect(body).toBe(campaignBadnikConfig(b).patrol + 16);
    expect(withObj((l) => l.objects.dashPads.push({ x: b.x + body + 40, y: floor - 8, dir: 1, cooldown: 0 }))).toBeNull();
    expect(withObj((l) => l.objects.dashPads.push({ x: b.x + body + 40, y: floor - 8, dir: -1, cooldown: 0 }))).toBe('acceleratore');
    // Le molle spingono in su o avanti: prima dell'incontro lanciano l'eroe dentro il nemico, dopo il corpo lo portano via
    const spring = (x: number, dir: SpringDir = 'up') => (l: LevelData) => l.objects.springs.push({ x, y: floor - 8, dir, color: 'yellow', animTimer: 0 });
    expect(withObj(spring(b.x - reach - 100))).toBe('molla');
    expect(withObj(spring(b.x + body + 40))).toBeNull();
    // Verso sinistra rimandano indietro, come un acceleratore
    for (const dir of ['left', 'up_left'] as const) expect(withObj(spring(b.x + body + 40, dir))).toBe('molla');
    // Un anello gigante porta allo Special Stage: al ritorno l'eroe riappare lì, alla stessa velocità, addosso al nemico
    expect(withObj((l) => l.objects.giantRings.push({ x: b.x + 20, y: floor - 40, collected: false, flashTimer: 0 }))).toBe('anello gigante');
    // Un altro nemico alla stessa quota, entro la portata + 96 px
    expect(withObj((l) => l.objects.enemies.push({ kind: 'motobug', startX: b.x + reach + 90, startY: floor - 16 } as never))).toMatch(/^motobug@/);
  });

  it('i ritocchi sono pochi e piccoli: oggetti che esistono, spostati su un pavimento piano o tolti', () => {
    const MOVE = new Set<ClearKind>(['monitor', 'checkpoint', 'flameJet', 'spikes', 'dashPad']);
    const HAZARD = new Set<ClearKind>(['flameJet', 'spikes']);
    let total = 0;
    for (const st of STAGES) {
      const raw = RAW_STAGE_BUILDERS[st.id]();
      const built = buildCampaignV2Stage(st.id);
      const listOf = (l: LevelData, kind: ClearKind): { x: number; y: number }[] =>
        kind === 'enemy'
          ? l.objects.enemies.map((e) => ({ x: e.startX, y: e.startY }))
          : {
              monitor: l.objects.monitors,
              checkpoint: l.objects.checkpoints,
              flameJet: l.objects.flameJets,
              spikes: l.objects.spikes,
              dashPad: l.objects.dashPads,
              bumper: l.objects.bumpers,
            }[kind];
      const others: [number, number][] = [];
      for (const [key, arr] of Object.entries(built.objects)) {
        if (!Array.isArray(arr) || key === 'pluginBadniks') continue;
        for (const q of arr as Record<string, unknown>[]) {
          const x = (q.x ?? q.startX) as number | undefined;
          const y = (q.y ?? q.startY) as number | undefined;
          if (typeof x === 'number' && typeof y === 'number') others.push([x, y]);
        }
      }
      for (const b of CAMPAIGN_BADNIKS[st.id]) {
        const clear = b.clear ?? [];
        total += clear.length;
        // Al più due ritocchi per incontro; tre solo per la presentazione della Zona
        expect(clear.length, `${st.id} ${b.kind}@${b.x}`).toBeLessThanOrEqual(b.tier === 'intro' ? 3 : 2);
        for (const [kind, x, nx, ny] of clear) {
          const where = `${st.id} ${b.kind}@${b.x}: ${kind}@${x}`;
          const before = listOf(raw, kind).filter((q) => q.x === x);
          expect(before.length, `${where} c'è una volta nel livello`).toBe(1);
          if (!MOVE.has(kind) || (kind === 'dashPad' && nx === null)) {
            // Respingenti e nemici classici si tolgono soltanto; un acceleratore che spinge avanti si toglie solo se
            // subito dopo il nemico non c'è posto (uno che spinge indietro non può restare vicino all'incontro)
            expect(nx, where).toBeNull();
            expect(listOf(built, kind).some((q) => q.x === x), where).toBe(false);
            const pad = kind === 'dashPad' ? raw.objects.dashPads.find((q) => q.x === x)! : null;
            if (pad && pad.dir > 0) {
              const taken = clear.filter((q) => q[1] !== x && q[2] !== null).map((q) => q[2]!);
              expect(padSpot(raw, b, pad, taken), `${where}: c'era posto`).toBeNull();
            }
            continue;
          }
          expect(nx, where).not.toBeNull();
          const y = ny ?? before[0].y;
          expect(listOf(built, kind).filter((q) => q.x === nx && q.y === y).length, where).toBe(1);
          expect(Math.abs(nx! - x), `${where}: si sposta di poco`).toBeLessThanOrEqual(480);
          // Non scavalca un segnapunti: chi riparte da lì trova il tratto seguente con gli stessi oggetti di prima
          const crossed = checkpointsBetween(raw, x, nx!, kind === 'checkpoint' ? x : undefined);
          expect(crossed, `${where} → ${nx}: scavalca un segnapunti`).toEqual([]);
          if (kind === 'dashPad') {
            // Un acceleratore va subito dopo il corpo del nemico, sullo stesso pavimento, e spinge ancora avanti;
            // può stare al piede della salita che serve (davanti il suolo sale di al più 4 px)
            expect(raw.objects.dashPads.find((q) => q.x === x)!.dir, where).toBe(1);
            expect(nx!, `${where}: dopo il nemico`).toBeGreaterThan(b.x + encounterBody(b) + 32);
            for (const d of [-16, 0]) expect(groundBelow(built.terrain, nx! + d, y - 24, 48), `${where} → ${nx}`).toBe(y);
            const g = groundBelow(built.terrain, nx! + 16, y - 24, 48);
            expect(g !== null && g <= y && y - g <= 4, `${where} → ${nx}: davanti ${g}`).toBe(true);
          } else {
            // Su un pavimento piano, fuori dall'incontro
            for (const d of [-16, 0, 16]) expect(groundBelow(built.terrain, nx! + d, y - 24, 48), `${where} → ${nx}`).toBe(y);
            expect(Math.abs(nx! - b.x), where).toBeGreaterThan(encounterReach(b) + 32);
            // Un segnapunti resta dalla stessa parte dell'incontro, un monitor sullo stesso percorso (alla sua quota)
            if (kind === 'checkpoint') expect((nx! - b.x) * (x - b.x), `${where}: cambia lato`).toBeGreaterThan(0);
            if (kind === 'monitor') expect(Math.abs(y - before[0].y), `${where}: cambia quota`).toBeLessThanOrEqual(16);
            if (HAZARD.has(kind)) {
              // Un pericolo spostato resta ad almeno 128 px dagli altri: due fiamme vicine sono un muro di fuoco
              const close = [...built.objects.flameJets, ...built.objects.spikes].filter(
                (q) => !(q.x === nx && q.y === y) && Math.abs(q.x - nx!) < 128 && Math.abs(q.y - y) < 96
              );
              expect(close.map((q) => q.x), `${where} → ${nx}`).toEqual([]);
            }
          }
          // Lontano dagli altri oggetti
          const crowd = others.filter(([ox, oy]) => !(ox === nx && oy === y) && Math.abs(ox - nx!) < 48 && Math.abs(oy - y) < 64);
          expect(crowd, `${where} → ${nx}`).toEqual([]);
          // Un segnapunti spostato non fa ripartire addosso a fiamme o spine, e un pericolo spostato non finisce
          // accanto a un segnapunti: almeno 128 px fra loro
          const hazards = [...built.objects.flameJets, ...built.objects.spikes];
          const clash = (kind === 'checkpoint' ? hazards : HAZARD.has(kind) ? built.objects.checkpoints : []).filter(
            (q) => !(q.x === nx && q.y === y) && Math.abs(q.x - nx!) < 128 && Math.abs(q.y - y) < 96
          );
          expect(clash.map((q) => q.x), `${where} → ${nx}`).toEqual([]);
        }
      }
    }
    expect(total).toBeGreaterThan(0);
  });

  describe('ogni Act si attraversa fino al boss come nel livello originale', () => {
    // Giocatore automatico invulnerabile e senza nemici classici: tiene destra, salta sui monitor; se si blocca
    // prova lo spindash, il salto, poi arretra e riprende la rincorsa; dopo otto tentativi salta avanti di 256 px
    // (Volcano Foundry Act 2 ne ha bisogno già nel livello originale: le fosse, da rifare con la Zona 3).
    // Parte anche con 11 e 23 frame di ritardo: i gimmick a tempo trovano l'eroe in un altro momento, e un
    // ritocco che funziona solo per caso (un acceleratore spostato, per esempio) si vede.
    const NO = NO_INPUT;
    interface Run {
      reached: boolean;
      deaths: number;
      warps: number;
      /** Dove il bot si è fermato e ha dovuto riprovare. */
      stalls: number[];
      /** Frame del primo passaggio da ogni tratto di 400 px. */
      marks: number[];
      /** Segnapunti toccati. */
      activated: number[];
      /** Punti del percorso: x e piedi. */
      path: [number, number][];
      /** Colpi presi (solo da vulnerabile): dove, a che velocità andava l'eroe subito prima, da cosa. */
      hits: Hit[];
      /** Velocità dell'eroe quando entra per la prima volta in ogni tratto di 32 px. */
      speed: Map<number, number>;
    }
    interface Hit {
      x: number;
      v: number;
      cause: string;
      /** Frame da quando l'eroe è atterrato (0 se era in aria). */
      landed: number;
      /** Quota dei piedi. */
      feet: number;
    }
    /**
     * Il giocatore automatico comune (`runBot` in kit.ts) parte dalla partenza dell'Act (o da `from`) e corre fino
     * all'arena del boss (o fino a `from.to`). Da vulnerabile tiene i nemici classici, toglie i Badnik delle Zone e conta
     * i colpi; altrimenti è invulnerabile e senza nemici classici.
     */
    const cross = (level: LevelData, delay: number, from?: { x: number; y: number; to: number }, vulnerable = false): Run => {
      const o = level.objects;
      if (vulnerable) o.pluginBadniks.length = 0;
      else o.enemies.length = 0;
      const trigger = from?.to ?? o.boss?.triggerX ?? level.terrain.width * TILE_SIZE - 600;
      const run: Run = { reached: false, deaths: 0, warps: 0, stalls: [], marks: [], activated: [], path: [], hits: [], speed: new Map() };
      let wasHurt = false;
      let wasGrounded = false;
      let landedAt = 0;
      let v = 0;
      let air = false;
      const bot = runBot(level, {
        delay,
        from,
        until: (p) => p.x >= trigger,
        invulnerable: !vulnerable,
        beforeStep: ({ player: p }, f) => {
          if (f === 0) wasGrounded = p.grounded;
          v = Math.hypot(p.xsp, p.ysp);
          if (p.grounded && !wasGrounded) landedAt = f;
          wasGrounded = p.grounded;
          air = !p.grounded;
        },
        afterStep: ({ player: p }, f) => {
          if (p.hurt && !wasHurt) {
            const cause =
              o.enemies.find((e) => Math.hypot(e.x - p.x, e.y - p.y) < 64)?.kind ??
              (o.projectiles.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 40) ? 'proiettile' : o.flameJets.some((j) => Math.abs(j.x - p.x) < 48) ? 'getto' : 'pericolo');
            run.hits.push({ x: Math.round(p.x), v, cause, landed: air ? 0 : f - landedAt, feet: Math.round(p.y + p.heightRadius) });
          }
          wasHurt = p.hurt;
          if (!run.speed.has(Math.floor(p.x / 32))) run.speed.set(Math.floor(p.x / 32), Math.hypot(p.xsp, p.ysp));
          const last = run.path[run.path.length - 1];
          const feet = p.y + p.heightRadius;
          if (!last || Math.abs(p.x - last[0]) >= 4 || Math.abs(feet - last[1]) >= 8) run.path.push([Math.round(p.x), Math.round(feet)]);
          while (run.marks.length <= Math.floor(p.x / 400)) run.marks.push(f);
        },
      });
      run.reached = bot.reached;
      run.deaths = bot.deaths;
      run.warps = bot.warps;
      run.stalls = bot.stalls;
      run.activated = o.checkpoints.filter((c) => c.activated).map((c) => c.x);
      return run;
    };
    /**
     * Blocchi del livello, non dei Badnik, che si vedono solo nella campagna perché la campagna cambia strada al bot.
     * Mirage Desert Act 1: tolto l'acceleratore a 5856 si resta sulla strada bassa, dove a 6963 si cade da una sporgenza
     * su una salita di 26,7°; con le fasce di atterraggio della SPG (Milestone 8, punto 3) l'eroe al massimo della corsa
     * cade un po' più veloce di quanto corre e riparte all'indietro, poi arriva più lento al loop di 7911. Da rifare con
     * il level design (Milestone 7).
     * Emerald Coast Act 2: l'eroe atterra sott'acqua sulla lunga salita di 27° a 6645, cadendo più veloce di quanto
     * corre, e la fascia di atterraggio lo fa ripartire all'indietro; risale a dente di sega a 0,1–0,3 px per frame
     * (già prima, per circa 1300 frame). Con la decelerazione dimezzata sott'acqua (0,25 come nella SPG, Milestone 8,
     * punto 4) nella campagna il bot a 6651 resta fermo abbastanza da contare un blocco. Da rifare con il level design.
     */
    const KNOWN_STALLS: Partial<Record<string, number[]>> = { desert: [6967, 7911], act2: [6651] };
    const newStalls = (id: string, before: Run, after: Run) =>
      after.stalls.filter((x) => !before.stalls.some((y) => Math.abs(x - y) <= 128) && !(KNOWN_STALLS[id] ?? []).some((y) => Math.abs(x - y) <= 128));
    // Il bot passa sopra un monitor (x, y del pavimento) o ci arriva accanto
    const passes = (run: Run, x: number, y: number) => run.path.some(([px, py]) => Math.abs(px - x) < 24 && py >= y - 96 && py <= y + 4);

    it.each(STAGES.map((s) => s.id))(
      '%s: arriva, senza blocchi, rallentamenti o salti avanti nuovi',
      (id) => {
        const st = STAGES.find((s) => s.id === id)!;
        const raw = RAW_STAGE_BUILDERS[st.id]();
        for (const delay of [0, 11, 23]) {
          const before = cross(RAW_STAGE_BUILDERS[st.id](), delay);
          const after = cross(buildCampaignV2Stage(id), delay);
          const where = `${id}, ${delay} frame di ritardo`;
          expect(before.reached, `${where}: livello originale`).toBe(true);
          expect(after.reached, where).toBe(true);
          expect(after.deaths, where).toBeLessThanOrEqual(before.deaths);
          expect(after.warps, where).toBeLessThanOrEqual(before.warps);
          // Ogni punto in cui il bot si ferma e riprova c'era già (entro 128 px) nel livello originale
          expect(newStalls(id, before, after), `${where}: blocchi nuovi`).toEqual([]);
          // Nessun tratto di 400 px costa più di 90 frame (1,5 s) in più: per esempio un acceleratore tolto prima
          // di un loop o di una laguna da attraversare di corsa
          for (let i = 1; i < Math.min(before.marks.length, after.marks.length); i++) {
            const extra = after.marks[i] - after.marks[i - 1] - (before.marks[i] - before.marks[i - 1]);
            expect(extra, `${where}: tratto da x ${(i - 1) * 400}`).toBeLessThanOrEqual(90);
          }
          // Segnapunti e monitor spostati restano sul percorso
          for (const b of CAMPAIGN_BADNIKS[id]) {
            for (const [kind, x, nx, ny] of b.clear ?? []) {
              if (nx === null) continue;
              if (kind === 'checkpoint' && before.activated.includes(x)) {
                expect(after.activated, `${where}: segnapunti ${x} → ${nx}`).toContain(nx);
              }
              if (kind === 'monitor') {
                const y0 = raw.objects.monitors.find((m) => m.x === x)!.y;
                if (passes(before, x, y0)) expect(passes(after, nx, ny ?? y0), `${where}: monitor ${x} → ${nx}`).toBe(true);
              }
            }
          }
        }
      },
      60000
    );

    it('il tratto di ogni acceleratore spostato si attraversa come prima, anche dove il bot non passa', () => {
      // Il bot che parte dall'inizio dell'Act non passa da tutti i posti degli acceleratori spostati (in Jungle Act 2
      // né dal vecchio né dal nuovo, in Orbital Fortress Act 2 non dal vecchio): qui parte 240 px prima del posto
      // vecchio, sul suo pavimento, e corre fino a 800 px dopo il posto nuovo
      let moved = 0;
      for (const st of STAGES) {
        for (const b of CAMPAIGN_BADNIKS[st.id]) {
          for (const [kind, x, nx] of b.clear ?? []) {
            if (kind !== 'dashPad' || nx === null) continue;
            moved++;
            const pad = RAW_STAGE_BUILDERS[st.id]().objects.dashPads.find((q) => q.x === x)!;
            const from = { x: x - 240, y: pad.y - 20, to: nx + 800 };
            for (const delay of [0, 11, 23]) {
              const where = `${st.id}, acceleratore ${x} → ${nx}, ${delay} frame di ritardo`;
              const before = cross(RAW_STAGE_BUILDERS[st.id](), delay, from);
              const after = cross(buildCampaignV2Stage(st.id), delay, from);
              expect(before.reached, `${where}: livello originale`).toBe(true);
              expect(after.reached, where).toBe(true);
              expect(after.deaths, where).toBeLessThanOrEqual(before.deaths);
              expect(after.warps, where).toBeLessThanOrEqual(before.warps);
              expect(after.stalls.filter((q) => !before.stalls.some((r) => Math.abs(q - r) <= 128)), `${where}: blocchi nuovi`).toEqual([]);
              const last = Math.min(before.marks.length, after.marks.length) - 1;
              const start = Math.floor(from.x / 400);
              for (let i = start + 1; i <= last; i++) {
                const extra = after.marks[i] - after.marks[i - 1] - (before.marks[i] - before.marks[i - 1]);
                expect(extra, `${where}: tratto da x ${(i - 1) * 400}`).toBeLessThanOrEqual(90);
              }
            }
          }
        }
      }
      expect(moved).toBeGreaterThan(0);
    }, 60000);

    it.each(STAGES.map((s) => s.id))(
      "%s: nessun ritocco lancia l'eroe contro un nemico o un pericolo che non vede",
      (id) => {
        // Il bot vulnerabile, con i nemici classici e senza i Badnik delle Zone, misura solo i ritocchi. Un colpo è
        // nuovo se nel livello originale non arriva mai lì (entro 200 px, con nessun ritardo) e nel ritoccato arriva
        // con almeno due ritardi su tre. È una trappola se l'eroe non vede il nemico in tempo: va ad almeno 9 px/frame
        // e 3 px/frame più veloce che nel livello originale lì attorno (un ritocco lo ha lanciato), oppure è in aria o
        // atterrato da al più 10 frame su una strada che nel livello originale non faceva (un ritocco gli ha cambiato
        // strada e ci atterra addosso). A terra e più piano lo vede e lo salta; veloce e sulla strada di prima, il
        // colpo dipende solo dal momento in cui arriva (in fondo a Fortress Act 2 si va a 13 px/frame, a balzi, anche
        // nell'originale).
        // Un getto a tempo colpisce o no secondo il momento d'arrivo: lo controlla il test dei getti.
        const st = STAGES.find((s) => s.id === id)!;
        const raw = [0, 11, 23].map((d) => cross(RAW_STAGE_BUILDERS[st.id](), d, undefined, true));
        const before = raw.map((r) => r.hits);
        const after = [0, 11, 23].map((d) => cross(buildCampaignV2Stage(id), d, undefined, true).hits);
        const near = (a: Hit, b: Hit) => Math.abs(a.x - b.x) <= 200;
        const speedBefore = (x: number) => {
          let v = 0;
          for (const r of raw) for (let k = -2; k <= 2; k++) v = Math.max(v, r.speed.get(Math.floor(x / 32) + k) ?? 0);
          return v;
        };
        const newRoute = (h: Hit) => !raw.some((r) => r.path.some(([px, py]) => Math.abs(px - h.x) <= 24 && Math.abs(py - h.feet) <= 32));
        const launched = after
          .flat()
          .filter((h) => ((h.v >= 9 && h.v >= speedBefore(h.x) + 3) || (h.landed <= 10 && newRoute(h))) && h.cause !== 'getto')
          .filter((h) => !before.flat().some((g) => near(g, h)) && after.filter((hs) => hs.some((g) => near(g, h))).length >= 2);
        expect(
          launched.map((h) => `${h.cause} a x ${h.x}, ${h.v.toFixed(1)} px/frame (prima ${speedBefore(h.x).toFixed(1)}), ${h.landed ? `atterrato da ${h.landed} frame` : 'in aria'}${newRoute(h) ? ', strada nuova' : ''}`),
          id
        ).toEqual([]);
      },
      60000
    );

    it('i getti di fiamma spostati si passano come prima, in qualunque momento si arrivi', () => {
      // Il bot aspetta da 0 a 139 frame (un periodo intero) 150 px prima del primo getto del tratto, poi corre, oppure
      // corre e salta 40 px prima del primo getto; si contano le attese che passano tutto il tratto senza colpi
      let moved = 0;
      for (const st of STAGES) {
        const xs = CAMPAIGN_BADNIKS[st.id].flatMap((b) => (b.clear ?? []).filter(([k, , nx]) => k === 'flameJet' && nx !== null).flatMap(([, x, nx]) => [x, nx!]));
        if (xs.length === 0) continue;
        moved += xs.length / 2;
        const x0 = Math.min(...xs) - 150;
        const x1 = Math.max(...xs) + 60;
        const safe = (make: () => LevelData, jump: boolean) => {
          let ok = 0;
          for (let w = 0; w < 140; w++) {
            const l = make();
            l.objects.enemies.length = 0;
            l.objects.pluginBadniks.length = 0;
            l.objects.monitors.length = 0;
            const first = Math.min(...l.objects.flameJets.filter((j) => j.x >= x0 && j.x <= x1).map((j) => j.x));
            const jet = l.objects.flameJets.find((j) => j.x === first)!;
            const p = new Player(x0, jet.y - 32, 'sonic');
            p.y = (groundBelow(l.terrain, x0, jet.y - 64, 128) ?? jet.y) - p.heightRadius - 1;
            const s = { ...freshStageState(l, 10), respawnX: x0, respawnY: p.y };
            const sim = new StageSim({ level: l, player: p, state: s });
            let script: InputState[] = [];
            let hit = false;
            for (let f = 0; f < w + 200 && p.x < x1; f++) {
              let inp: InputState = f < w ? { ...NO } : { ...NO, right: true };
              if (script.length > 0) inp = script.shift()!;
              else if (jump && f >= w && p.grounded && first - p.x < 40 && first - p.x > 0) {
                inp = { ...NO, right: true, jumpPressed: true, jumpHeld: true };
                script = Array.from({ length: 40 }, () => ({ ...NO, right: true, jumpHeld: true }));
              }
              sim.step(inp);
              if (p.hurt || p.dead) {
                hit = true;
                break;
              }
            }
            if (!hit && p.x >= x1) ok++;
          }
          return ok;
        };
        for (const jump of [false, true]) {
          const before = safe(() => RAW_STAGE_BUILDERS[st.id](), jump);
          const after = safe(() => buildCampaignV2Stage(st.id), jump);
          expect(after, `${st.id}, ${jump ? 'saltando' : 'di corsa'}: attese senza colpi (prima ${before})`).toBeGreaterThanOrEqual(Math.floor(before * 0.9));
        }
      }
      expect(moved).toBeGreaterThan(0);
    }, 60000);
  });

  it("un ritocco o un nemico sostituito che manca o c'è due volte si ferma con un errore", () => {
    const st = STAGES.find((s) => CAMPAIGN_BADNIKS[s.id].some((b) => b.clear?.some((q) => q[0] === 'monitor' || q[0] === 'checkpoint')))!;
    const [kind, x] = CAMPAIGN_BADNIKS[st.id].flatMap((b) => b.clear ?? []).find((q) => q[0] === 'monitor' || q[0] === 'checkpoint')!;
    const list = (l: LevelData): { x: number }[] => (kind === 'monitor' ? l.objects.monitors : l.objects.checkpoints);
    expect(() => placeCampaignBadniks(st.id, RAW_STAGE_BUILDERS[st.id]())).not.toThrow();
    const missing = RAW_STAGE_BUILDERS[st.id]();
    list(missing).splice(list(missing).findIndex((q) => q.x === x), 1);
    expect(() => placeCampaignBadniks(st.id, missing)).toThrow(`${kind}@${x} trovato 0 volte`);
    const twice = RAW_STAGE_BUILDERS[st.id]();
    const copy = list(twice).find((q) => q.x === x)!;
    list(twice).push({ ...copy } as never);
    expect(() => placeCampaignBadniks(st.id, twice)).toThrow(`${kind}@${x} trovato 2 volte`);
    // Lo stesso per il nemico classico di cui un Badnik prende il posto
    const rs = STAGES.find((q) => CAMPAIGN_BADNIKS[q.id].some((c) => c.replaces))!;
    const [rk, rx] = CAMPAIGN_BADNIKS[rs.id].find((c) => c.replaces)!.replaces!;
    const noEnemy = RAW_STAGE_BUILDERS[rs.id]();
    noEnemy.objects.enemies.splice(noEnemy.objects.enemies.findIndex((e) => e.kind === rk && e.startX === rx), 1);
    expect(() => placeCampaignBadniks(rs.id, noEnemy)).toThrow(`${rk}@${rx} trovato 0 volte`);
  });
});

describe.each([
  { name: 'campagna v2', build: buildCampaignV2Stage },
  { name: 'campagna attuale', build: buildStage },
])('Badnik delle Zone ($name)', ({ build }) => {
  it('lontani dalla partenza, dall\'arena del boss e fra loro', () => {
    for (const st of STAGES) {
      const level = build(st.id);
      const end = level.objects.boss?.triggerX ?? level.terrain.width * TILE_SIZE - 600;
      const xs = level.objects.pluginBadniks.map((b) => b.startX).sort((a, b) => a - b);
      if (xs.length === 0) continue;
      expect(xs[0], st.id).toBeGreaterThan(level.spawnX + 360);
      expect(xs[xs.length - 1], st.id).toBeLessThan(end - 480);
      for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1], st.id).toBeGreaterThanOrEqual(600);
    }
  });

  it('il bioma e i parametri di ciascun nemico corrispondono al plugin', () => {
    for (const st of STAGES) {
      for (const b of build(st.id).objects.pluginBadniks) {
        const p = plugin(b.kind);
        const where = `${st.id} ${b.kind}@${b.startX}`;
        expect(p.biome, where).toBe(st.biome);
        for (const [k, value] of Object.entries(b.config)) {
          const field = p.config?.find((f) => f.key === k);
          expect(field && value >= field.min && value <= field.max, `${where} ${k}=${value}`).toBe(true);
        }
      }
    }
  });

  it('Stalattibot e Ragnobot si agganciano dove sono stati messi', () => {
    const seen = new Set<string>();
    for (const st of STAGES) {
      const level = build(st.id);
      const player = new Player(level.spawnX, level.spawnY, 'sonic');
      const ctx = {
        player,
        terrain: level.terrain,
        tick: 0,
        damagePlayer: vi.fn(),
        awardScore: vi.fn(),
        spawnProjectile: vi.fn(),
      };
      for (const b of level.objects.pluginBadniks) {
        if (b.kind !== 'icicle-drop' && b.kind !== 'thread-spider') continue;
        seen.add(b.kind);
        const p = plugin(b.kind);
        const e = p.create(b.startX, b.startY, { ...pluginConfigDefaults(p.config), ...b.config });
        for (let i = 0; i < 30; i++) {
          ctx.tick++;
          p.step(e, ctx);
        }
        const where = `${st.id} ${b.kind}@${b.startX}`;
        // Senza soffitto il plugin conserva la quota iniziale. Verifichiamo anche il punto di aggancio.
        const offset = b.kind === 'icicle-drop' ? ICICLE_HALF : 14;
        expect(hangPointAbove(level.terrain, b.startX, b.startY), where).toBe(b.startY - offset);
        if (b.kind === 'icicle-drop') {
          expect((e.data as unknown as IcicleDropData).anchorY, where).toBe(b.startY);
          expect(e.y, where).toBe(b.startY);
        } else {
          expect((e.data as unknown as ThreadSpiderData).anchorY, where).toBe(b.startY - 14);
        }
      }
    }
    expect(seen).toEqual(new Set(['icicle-drop', 'thread-spider']));
  });
});
