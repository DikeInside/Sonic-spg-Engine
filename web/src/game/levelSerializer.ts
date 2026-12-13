import { TILE_SIZE } from '../engine/constants';
import { PlaneSwitcher, TerrainMap } from '../engine/terrain';
import {
  NonEmptyTileKind,
  TILE,
  TILE_BASE_MASK,
  TileVisualType,
  decodeTileMask,
  encodeTileMask,
} from '../engine/tiles';
import { BiomeId, parseBiome } from './biome';
import { LevelData, LoopPlacement } from './levelEmeraldCoast';
import {
  BossObj,
  CapsuleObj,
  LevelObjects,
  MonitorKind,
  SceneryProp,
  SignpostObj,
  resetBoss,
} from './objects';
import { LEVEL_LIMITS, sanitizeLevelJSON } from './levelValidation';

export const CUSTOM_LEVEL_STORAGE_KEY = 'sonic3_custom_level_v1';

export interface CustomTileJSON {
  id: number;
  kind?: NonEmptyTileKind;
  visual?: TileVisualType;
  angle: number;
  flagged?: boolean;
  hasGrassTop?: boolean;
  /** Maschera 16×16 codificata in 64 cifre esadecimali (16 righe × 4 cifre, bit 15 = x=0). */
  mask: string;
}

export interface PlaneSwitcherJSON {
  x: number;
  y: number;
  w: number;
  h: number;
  targetLayerRight: 0 | 1;
  targetLayerLeft: 0 | 1;
  axis?: 'x' | 'y';
  mode?: 'cross' | 'set';
  targetLayerDown?: 0 | 1;
  targetLayerUp?: 0 | 1;
  groundedOnly?: boolean;
}

export interface SonicLevelJSON {
  version: 1;
  name: string;
  zoneName: string;
  actNumber: 1 | 2;
  biome?: BiomeId;
  theme: 'morning' | 'sunset';
  waterLevelY?: number | null;
  lavaLevelY?: number | null;
  /** Volcano Foundry Act 2 rising lava (resting level = lavaLevelY). */
  lavaRise?: { triggerX: number; stopX: number; topY: number; speed: number; rumbleFrames: number } | null;
  width: number;
  height: number;
  spawnX: number;
  spawnY: number;
  solidRuns: Array<[number, number]>;
  /** Tile con maschera propria usate nel livello (id 32..16383; omesse se il livello usa solo tile di base e loop). */
  customTiles?: CustomTileJSON[];
  /** Terreno sul piano A (layer 0) posato a mano, compresso RLE (escluse le tile generate dai loop). */
  planeARuns?: Array<[number, number]>;
  /** Terreno sul piano B (layer 1) posato a mano, compresso RLE (escluse le tile generate dai loop). */
  planeBRuns?: Array<[number, number]>;
  /** Sovrapposizione in primo piano (disegnata sopra l'eroe sul piano B) posata a mano, compressa RLE. */
  fgRuns?: Array<[number, number]>;
  /** Cambi di strato A/B posati a mano (esclusi quelli generati automaticamente dai loop). */
  switchers?: PlaneSwitcherJSON[];
  loops: LoopPlacement[];
  rings: Array<{ x: number; y: number }>;
  springs: Array<{ x: number; y: number; dir: 'up' | 'right' | 'up_right'; color: 'red' | 'yellow' }>;
  dashPads: Array<{ x: number; y: number; dir: 1 | -1 }>;
  spikes: Array<{ x: number; y: number }>;
  monitors: Array<{ x: number; y: number; kind: MonitorKind }>;
  checkpoints: Array<{ x: number; y: number }>;
  bumpers?: Array<{ x: number; y: number }>;
  pushBlocks?: Array<{ x: number; y: number }>;
  rocks: Array<{ x: number; y: number }>;
  breakableWalls: Array<{ x: number; y: number }>;
  bridges: Array<{ x: number; y: number; logCount: number }>;
  movingPlatforms: Array<{
    baseX: number;
    baseY: number;
    ampX: number;
    ampY: number;
    speed: number;
    phase: number;
  }>;
  collapsingLedges?: Array<{ x: number; y: number; width: number }>;
  swingingPlatforms?: Array<{
    pivotX: number;
    pivotY: number;
    chainLinks: number;
    maxAngle: number;
    speed: number;
    phase: number;
  }>;
  speedTubes?: Array<{ x: number; y: number; w: number; h: number; exitDir: 1 | -1; boostSpeed: number }>;
  giantRings?: Array<{ x: number; y: number }>;
  airBubblers?: Array<{ x: number; y: number; timer?: number }>;
  conveyors?: Array<{ x: number; y: number; width: number; speed: number }>;
  flameJets?: Array<{ x: number; y: number; period: number; activeFrames: number; height: number; timer: number; laser?: boolean }>;
  /** Zone 4 Glacier ice sheets. */
  iceSheets?: Array<{ x: number; y: number; width: number }>;
  /** Zone 5 Jungle vines. */
  vines?: Array<{ pivotX: number; pivotY: number; length: number; maxAngle: number; speed: number; phase: number }>;
  /** Zone 6 Desert quicksand pools. */
  quicksands?: Array<{ x: number; y: number; width: number }>;
  /** Zone 7 Neon blinking platforms. */
  neonPlatforms?: Array<{ x: number; y: number; width: number; period: number; onFrames: number; timer: number }>;
  /** Zone 8 Fortress anti-gravity columns. */
  gravityZones?: Array<{ x: number; width: number; scale: number }>;
  enemies: Array<{
    startX: number;
    startY: number;
    vx: number;
    vy?: number;
    patrolRange: number;
    kind: 'motobug' | 'buzzbomber' | 'chopper' | 'crabmeat' | 'coconuts' | 'newtron' | 'sol' | 'masher';
    phase?: number;
    cloakAlpha?: number;
  }>;
  /** Badnik dei plugin (`registerBadnikPlugin`): tipo, posizione e parametri numerici. */
  pluginBadniks?: Array<{ kind: string; x: number; y: number; config?: Record<string, number> }>;
  /** Gimmick dei plugin (`registerGimmickPlugin`). */
  pluginGimmicks?: Array<{ kind: string; x: number; y: number; config?: Record<string, number> }>;
  scenery: SceneryProp[];
  boss?: {
    name: string;
    kind?: BossObj['kind'];
    homeX: number;
    homeY: number;
    arenaMinX: number;
    arenaMaxX: number;
    triggerX: number;
    maxHp: number;
    spikeCount: number;
    chainLinks?: number;
    dropSignpostOnDefeat: boolean;
  } | null;
  capsule?: { x: number; y: number } | null;
  signpost?: { x: number; y: number; groundY?: number; hidden?: boolean } | null;
}

export function encodeSolidRLE(solid: Uint16Array): Array<[number, number]> {
  const runs: Array<[number, number]> = [];
  if (solid.length === 0) return runs;
  let cur = solid[0];
  let count = 1;
  for (let i = 1; i < solid.length; i++) {
    if (solid[i] === cur) {
      count++;
    } else {
      runs.push([cur, count]);
      cur = solid[i];
      count = 1;
    }
  }
  runs.push([cur, count]);
  return runs;
}

export function decodeSolidRLE(runs: Array<[number, number]>, target: Uint16Array): void {
  let idx = 0;
  for (const [tileId, count] of runs) {
    const end = Math.min(target.length, idx + count);
    while (idx < end) {
      target[idx++] = tileId;
    }
  }
}

/** Estrae solo le tile posate a mano su planeA/planeB/fg (escludendo quelle generate da stampLoop). Null se tutto vuoto. */
function extractManualLayer(terrain: TerrainMap, target: 'planeA' | 'planeB' | 'fg'): Uint16Array | null {
  const src = target === 'planeA' ? terrain.planeA : target === 'planeB' ? terrain.planeB : terrain.fgOverlay;
  let hasAny = false;
  const out = new Uint16Array(src.length);
  for (let ty = 0; ty < terrain.height; ty++) {
    const row = ty * terrain.width;
    for (let tx = 0; tx < terrain.width; tx++) {
      const id = src[row + tx];
      if (id !== TILE.EMPTY && !terrain.isLoopOwned(tx, ty, target)) {
        out[row + tx] = id;
        hasAny = true;
      }
    }
  }
  return hasAny ? out : null;
}

/** Raccoglie le definizioni delle tile custom (`id >= TILE.DYNAMIC_START`) effettivamente riferite nelle griglie del livello. */
function collectReferencedCustomTiles(
  terrain: TerrainMap,
  grids: ReadonlyArray<Uint16Array | null>
): CustomTileJSON[] {
  const ids = new Set<number>();
  for (const grid of grids) {
    if (!grid) continue;
    for (let i = 0; i < grid.length; i++) {
      const baseId = grid[i] & TILE_BASE_MASK;
      if (baseId >= TILE.DYNAMIC_START) ids.add(baseId);
    }
  }
  if (ids.size === 0) return [];
  const sorted = Array.from(ids).sort((a, b) => a - b);
  const out: CustomTileJSON[] = [];
  for (const id of sorted) {
    const def = terrain.registry.get(id);
    if (def.kind === 'empty' || def.id !== id) continue;
    const entry: CustomTileJSON = {
      id: def.id,
      angle: def.angle & 0xff,
      mask: encodeTileMask(def.mask),
    };
    if (def.kind !== 'solid') entry.kind = def.kind;
    if (def.visual !== 'loop_curve') entry.visual = def.visual;
    if (def.flagged) entry.flagged = true;
    if (def.hasGrassTop) entry.hasGrassTop = true;
    out.push(entry);
  }
  return out;
}

function serializeSwitcher(sw: PlaneSwitcher): PlaneSwitcherJSON {
  const out: PlaneSwitcherJSON = {
    x: Math.round(sw.x),
    y: Math.round(sw.y),
    w: Math.round(sw.w),
    h: Math.round(sw.h),
    targetLayerRight: sw.targetLayerRight,
    targetLayerLeft: sw.targetLayerLeft,
  };
  if (sw.axis === 'y') out.axis = 'y';
  if (sw.mode === 'set') out.mode = 'set';
  if (sw.targetLayerDown !== undefined) out.targetLayerDown = sw.targetLayerDown;
  if (sw.targetLayerUp !== undefined) out.targetLayerUp = sw.targetLayerUp;
  if (sw.groundedOnly) out.groundedOnly = true;
  return out;
}

export function serializeLevel(level: LevelData): SonicLevelJSON {
  const { terrain, objects } = level;
  const manualA = extractManualLayer(terrain, 'planeA');
  const manualB = extractManualLayer(terrain, 'planeB');
  const manualFg = extractManualLayer(terrain, 'fg');
  const customTiles = collectReferencedCustomTiles(terrain, [terrain.solid, manualA, manualB, manualFg]);
  const manualSwitchers = terrain.getManualSwitchers().map(serializeSwitcher);
  return {
    version: 1,
    name: level.name,
    zoneName: level.zoneName,
    actNumber: level.actNumber,
    biome: level.biome ?? 'emerald',
    theme: level.theme ?? (level.actNumber === 2 ? 'sunset' : 'morning'),
    waterLevelY: level.waterLevelY ?? null,
    // A run caught mid-escape still saves the resting lava level
    lavaLevelY: objects.lavaRise && objects.lavaLevelY !== null ? objects.lavaRise.baseY : objects.lavaLevelY,
    lavaRise: objects.lavaRise
      ? {
          triggerX: objects.lavaRise.triggerX,
          stopX: objects.lavaRise.stopX,
          topY: objects.lavaRise.topY,
          speed: objects.lavaRise.speed,
          rumbleFrames: objects.lavaRise.rumbleFrames,
        }
      : null,
    width: terrain.width,
    height: terrain.height,
    spawnX: level.spawnX,
    spawnY: level.spawnY,
    solidRuns: encodeSolidRLE(terrain.solid),
    ...(customTiles.length > 0 ? { customTiles } : {}),
    ...(manualA ? { planeARuns: encodeSolidRLE(manualA) } : {}),
    ...(manualB ? { planeBRuns: encodeSolidRLE(manualB) } : {}),
    ...(manualFg ? { fgRuns: encodeSolidRLE(manualFg) } : {}),
    ...(manualSwitchers.length > 0 ? { switchers: manualSwitchers } : {}),
    loops: (level.loops ?? []).map((l) => ({ ...l })),
    rings: objects.rings.filter((r) => !r.scattered).map((r) => ({ x: Math.round(r.x), y: Math.round(r.y) })),
    springs: objects.springs.map((s) => ({ x: Math.round(s.x), y: Math.round(s.y), dir: s.dir, color: s.color })),
    dashPads: objects.dashPads.map((d) => ({ x: Math.round(d.x), y: Math.round(d.y), dir: d.dir })),
    spikes: objects.spikes.map((s) => ({ x: Math.round(s.x), y: Math.round(s.y) })),
    monitors: objects.monitors.map((m) => ({ x: Math.round(m.x), y: Math.round(m.y), kind: m.kind })),
    checkpoints: objects.checkpoints.map((c) => ({ x: Math.round(c.x), y: Math.round(c.y) })),
    bumpers: objects.bumpers.map((b) => ({ x: Math.round(b.x), y: Math.round(b.y) })),
    pushBlocks: objects.pushBlocks.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
    rocks: objects.rocks.map((r) => ({ x: Math.round(r.x), y: Math.round(r.y) })),
    breakableWalls: objects.breakableWalls.map((w) => ({ x: Math.round(w.x), y: Math.round(w.y) })),
    bridges: objects.bridges.map((b) => ({ x: Math.round(b.x), y: Math.round(b.y), logCount: b.logCount })),
    movingPlatforms: objects.movingPlatforms.map((mp) => ({
      baseX: Math.round(mp.baseX),
      baseY: Math.round(mp.baseY),
      ampX: mp.ampX,
      ampY: mp.ampY,
      speed: mp.speed,
      phase: mp.phase,
    })),
    collapsingLedges: objects.collapsingLedges.map((cl) => ({
      x: Math.round(cl.x),
      y: Math.round(cl.y),
      width: cl.width,
    })),
    swingingPlatforms: objects.swingingPlatforms.map((sw) => ({
      pivotX: Math.round(sw.pivotX),
      pivotY: Math.round(sw.pivotY),
      chainLinks: sw.chainLinks,
      maxAngle: sw.maxAngle,
      speed: sw.speed,
      phase: sw.phase,
    })),
    speedTubes: objects.speedTubes.map((tb) => ({ ...tb })),
    giantRings: objects.giantRings.map((gr) => ({ x: Math.round(gr.x), y: Math.round(gr.y) })),
    airBubblers: objects.airBubblers.map((ab) => {
      const t = Number.isFinite(ab.timer) ? ((Math.floor(ab.timer) % 120) + 120) % 120 : 0;
      return t !== 0
        ? { x: Math.round(ab.x), y: Math.round(ab.y), timer: t }
        : { x: Math.round(ab.x), y: Math.round(ab.y) };
    }),
    conveyors: objects.conveyors.map((cv) => ({
      x: Math.round(cv.x),
      y: Math.round(cv.y),
      width: cv.width,
      speed: cv.speed,
    })),
    flameJets: objects.flameJets.map((fj) => ({
      x: Math.round(fj.x),
      y: Math.round(fj.y),
      period: fj.period,
      activeFrames: fj.activeFrames,
      height: fj.height,
      timer: fj.timer,
      ...(fj.laser ? { laser: true } : {}),
    })),
    iceSheets: objects.iceSheets.map((ice) => ({ x: Math.round(ice.x), y: Math.round(ice.y), width: ice.width })),
    vines: objects.vines.map((v) => ({
      pivotX: Math.round(v.pivotX),
      pivotY: Math.round(v.pivotY),
      length: v.length,
      maxAngle: v.maxAngle,
      speed: v.speed,
      phase: v.phase,
    })),
    quicksands: objects.quicksands.map((qs) => ({ x: Math.round(qs.x), y: Math.round(qs.y), width: qs.width })),
    neonPlatforms: objects.neonPlatforms.map((np) => ({
      x: Math.round(np.x),
      y: Math.round(np.y),
      width: np.width,
      period: np.period,
      onFrames: np.onFrames,
      timer: np.timer,
    })),
    gravityZones: objects.gravityZones.map((gz) => ({ x: Math.round(gz.x), width: gz.width, scale: gz.scale })),
    enemies: objects.enemies.map((e) => ({
      startX: Math.round(e.startX),
      startY: Math.round(e.startY),
      vx: e.vx,
      ...(e.vy !== undefined ? { vy: e.vy } : {}),
      patrolRange: e.patrolRange,
      kind: e.kind,
      ...(e.phase !== 0 && Number.isFinite(e.phase) ? { phase: e.phase } : {}),
      ...(typeof e.cloakAlpha === 'number' && Number.isFinite(e.cloakAlpha)
        ? { cloakAlpha: Math.max(0, Math.min(1, e.cloakAlpha)) }
        : {}),
    })),
    pluginBadniks: objects.pluginBadniks.map((b) => ({
      kind: b.kind,
      x: Math.round(b.startX),
      y: Math.round(b.startY),
      config: { ...b.config },
    })),
    pluginGimmicks: objects.pluginGimmicks.map((g) => ({
      kind: g.kind,
      x: Math.round(g.startX),
      y: Math.round(g.startY),
      config: { ...g.config },
    })),
    scenery: objects.scenery.map((sc) => ({ ...sc })),
    boss: objects.boss
      ? {
          name: objects.boss.name,
          kind: objects.boss.kind ?? 'giganorbi',
          homeX: objects.boss.homeX,
          homeY: objects.boss.homeY,
          arenaMinX: objects.boss.arenaMinX,
          arenaMaxX: objects.boss.arenaMaxX,
          triggerX: objects.boss.triggerX,
          maxHp: objects.boss.maxHp,
          spikeCount: objects.boss.spikeCount,
          chainLinks: objects.boss.chainLinks,
          dropSignpostOnDefeat: objects.boss.dropSignpostOnDefeat,
        }
      : null,
    capsule: objects.capsule ? { x: objects.capsule.x, y: objects.capsule.y } : null,
    signpost: objects.signpost
      ? {
          x: objects.signpost.x,
          y: objects.signpost.y,
          groundY: objects.signpost.groundY,
          hidden: objects.signpost.hidden,
        }
      : null,
  };
}

function applyManualLayerRuns(
  terrain: TerrainMap,
  runs: Array<[number, number]> | undefined,
  target: 'planeA' | 'planeB' | 'fg'
): void {
  if (!runs || runs.length === 0) return;
  const buf = new Uint16Array(terrain.width * terrain.height);
  decodeSolidRLE(runs, buf);
  for (let ty = 0; ty < terrain.height; ty++) {
    const row = ty * terrain.width;
    for (let tx = 0; tx < terrain.width; tx++) {
      const id = buf[row + tx];
      if (id !== TILE.EMPTY) terrain.setTile(tx, ty, id, target);
    }
  }
}

export function deserializeLevel(json: SonicLevelJSON): LevelData {
  const width = Math.max(
    LEVEL_LIMITS.levelWidth[0],
    Math.min(LEVEL_LIMITS.levelWidth[1], Math.floor(json.width || 180))
  );
  const height = Math.max(
    LEVEL_LIMITS.levelHeight[0],
    Math.min(LEVEL_LIMITS.levelHeight[1], Math.floor(json.height || 44))
  );
  const terrain = new TerrainMap(width, height);

  // Le tile custom vanno registrate prima di `stampLoop`, così gli id fissati dal JSON non entrano in conflitto con i loop.
  for (const ct of json.customTiles ?? []) {
    const mask = decodeTileMask(ct.mask);
    if (!mask) continue;
    if (!Number.isInteger(ct.id) || ct.id < TILE.DYNAMIC_START || ct.id > TILE_BASE_MASK) continue;
    terrain.registry.registerCustomTileWithId(
      ct.id,
      mask,
      ct.angle & 0xff,
      ct.visual ?? 'loop_curve',
      Boolean(ct.hasGrassTop),
      Boolean(ct.flagged),
      ct.kind ?? 'solid'
    );
  }

  decodeSolidRLE(json.solidRuns ?? [], terrain.solid);

  const loops: LoopPlacement[] = (json.loops ?? []).map((l) => ({
    centerTx: l.centerTx,
    bottomFloorTy: l.bottomFloorTy,
    radiusTiles: l.radiusTiles || 8,
  }));
  for (const l of loops) {
    terrain.stampLoop(l.centerTx, l.bottomFloorTy, l.radiusTiles);
  }

  // Strati A/B/FG e cambi di strato posati a mano (applicati dopo i loop così prevalgono dove sovrapposti).
  applyManualLayerRuns(terrain, json.planeARuns, 'planeA');
  applyManualLayerRuns(terrain, json.planeBRuns, 'planeB');
  applyManualLayerRuns(terrain, json.fgRuns, 'fg');
  for (const sw of json.switchers ?? []) {
    terrain.addPlaneSwitcher({
      x: sw.x,
      y: sw.y,
      w: sw.w,
      h: sw.h,
      targetLayerRight: sw.targetLayerRight === 1 ? 1 : 0,
      targetLayerLeft: sw.targetLayerLeft === 1 ? 1 : 0,
      ...(sw.axis === 'y' ? { axis: 'y' as const } : {}),
      ...(sw.mode === 'set' ? { mode: 'set' as const } : {}),
      ...(sw.targetLayerDown !== undefined ? { targetLayerDown: sw.targetLayerDown === 1 ? 1 : 0 } : {}),
      ...(sw.targetLayerUp !== undefined ? { targetLayerUp: sw.targetLayerUp === 1 ? 1 : 0 } : {}),
      ...(sw.groundedOnly ? { groundedOnly: true } : {}),
    });
  }

  const objects = new LevelObjects();
  for (const r of json.rings ?? []) objects.addRing(r.x, r.y);
  for (const s of json.springs ?? []) {
    objects.springs.push({ x: s.x, y: s.y, dir: s.dir, color: s.color, animTimer: 0 });
  }
  for (const d of json.dashPads ?? []) {
    objects.dashPads.push({ x: d.x, y: d.y, dir: d.dir, cooldown: 0 });
  }
  for (const sp of json.spikes ?? []) objects.spikes.push({ x: sp.x, y: sp.y });
  for (const m of json.monitors ?? []) objects.monitors.push({ x: m.x, y: m.y, kind: m.kind, broken: false });
  for (const cp of json.checkpoints ?? []) objects.checkpoints.push({ x: cp.x, y: cp.y, activated: false });
  for (const bp of json.bumpers ?? []) objects.addBumper(bp.x, bp.y);
  for (const pb of json.pushBlocks ?? []) objects.addPushBlock(pb.x, pb.y);
  for (const rk of json.rocks ?? []) objects.rocks.push({ x: rk.x, y: rk.y });
  for (const bw of json.breakableWalls ?? []) objects.breakableWalls.push({ x: bw.x, y: bw.y, broken: false });
  for (const br of json.bridges ?? []) objects.addBridge(br.x, br.y, br.logCount);
  for (const mp of json.movingPlatforms ?? []) {
    objects.movingPlatforms.push({
      x: mp.baseX,
      y: mp.baseY,
      baseX: mp.baseX,
      baseY: mp.baseY,
      ampX: mp.ampX,
      ampY: mp.ampY,
      speed: mp.speed,
      phase: mp.phase,
    });
  }
  for (const cl of json.collapsingLedges ?? []) objects.addCollapsingLedge(cl.x, cl.y, cl.width);
  for (const sw of json.swingingPlatforms ?? []) {
    objects.addSwingingPlatform(sw.pivotX, sw.pivotY, sw.chainLinks, sw.maxAngle, sw.speed, sw.phase);
  }
  for (const tb of json.speedTubes ?? []) objects.speedTubes.push({ ...tb });
  for (const gr of json.giantRings ?? []) objects.giantRings.push({ x: gr.x, y: gr.y, collected: false, flashTimer: 0 });
  for (const ab of json.airBubblers ?? []) {
    const t =
      typeof ab.timer === 'number' && Number.isFinite(ab.timer) ? ((Math.floor(ab.timer) % 120) + 120) % 120 : 0;
    objects.airBubblers.push({ x: ab.x, y: ab.y, timer: t });
  }
  for (const cv of json.conveyors ?? []) {
    objects.addConveyor(cv.x, cv.y, Math.max(32, cv.width || 128), Number.isFinite(cv.speed) ? cv.speed : 2);
  }
  for (const fj of json.flameJets ?? []) {
    const period = Math.max(60, Math.floor(fj.period || 150));
    const active = Math.max(12, Math.min(period - 50, Math.floor(fj.activeFrames || 54)));
    objects.addFlameJet(fj.x, fj.y, period, active, Math.max(32, fj.height || 80), Math.max(0, Math.floor(fj.timer || 0)) % period);
    if (fj.laser) objects.flameJets[objects.flameJets.length - 1].laser = true;
  }
  const num = (v: unknown, fallback: number, min: number, max: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
  for (const ice of json.iceSheets ?? []) objects.addIceSheet(ice.x, ice.y, num(ice.width, 160, 32, 1024));
  for (const v of json.vines ?? []) {
    objects.addVine(v.pivotX, v.pivotY, num(v.length, 96, 48, 176), num(v.maxAngle, 0.85, 0.17, 1.31), num(v.speed, 0.035, 0.015, 0.07), num(v.phase, 0, -1e6, 1e6));
  }
  for (const qs of json.quicksands ?? []) objects.addQuicksand(qs.x, qs.y, num(qs.width, 128, 48, 320));
  for (const np of json.neonPlatforms ?? []) {
    const period = Math.floor(num(np.period, 150, 60, 300));
    const on = Math.floor(num(np.onFrames, 100, 40, period - 20));
    objects.addNeonPlatform(np.x, np.y, num(np.width, 64, 32, 128), period, on, Math.floor(num(np.timer, 0, 0, period - 1)));
  }
  for (const gz of json.gravityZones ?? []) objects.addGravityZone(gz.x, num(gz.width, 128, 48, 512), num(gz.scale, 0.45, 0.3, 0.9));
  objects.lavaLevelY = typeof json.lavaLevelY === 'number' ? json.lavaLevelY : null;
  const lr = json.lavaRise;
  if (lr && objects.lavaLevelY !== null && [lr.triggerX, lr.stopX, lr.topY].every(Number.isFinite)) {
    objects.setLavaRise(
      lr.triggerX,
      Math.max(lr.triggerX, lr.stopX),
      Math.min(lr.topY, objects.lavaLevelY - TILE_SIZE),
      Number.isFinite(lr.speed) ? Math.max(0.2, Math.min(2, lr.speed)) : 0.6,
      Number.isFinite(lr.rumbleFrames) ? Math.max(0, Math.floor(lr.rumbleFrames)) : 70
    );
  }
  for (const e of json.enemies ?? []) {
    objects.enemies.push({
      x: e.startX,
      y: e.startY,
      startX: e.startX,
      startY: e.startY,
      vx: e.vx,
      ...(e.vy !== undefined ? { vy: e.vy } : {}),
      patrolRange: e.patrolRange,
      kind: e.kind,
      alive: true,
      phase: typeof e.phase === 'number' && Number.isFinite(e.phase) ? e.phase : 0,
      ...(typeof e.cloakAlpha === 'number' && Number.isFinite(e.cloakAlpha)
        ? { cloakAlpha: Math.max(0, Math.min(1, e.cloakAlpha)) }
        : {}),
    });
  }
  for (const b of json.pluginBadniks ?? []) objects.addPluginBadnik(b.kind, b.x, b.y, b.config ?? {});
  for (const g of json.pluginGimmicks ?? []) objects.addPluginGimmick(g.kind, g.x, g.y, g.config ?? {});
  for (const sc of json.scenery ?? []) objects.scenery.push({ ...sc });

  if (json.boss) {
    const chainLinks = json.boss.chainLinks;
    const b: BossObj = {
      name: json.boss.name,
      kind: json.boss.kind ?? 'giganorbi',
      x: json.boss.homeX,
      y: json.boss.homeY - 82,
      homeX: json.boss.homeX,
      homeY: json.boss.homeY,
      arenaMinX: json.boss.arenaMinX,
      arenaMaxX: json.boss.arenaMaxX,
      triggerX: json.boss.triggerX,
      hp: json.boss.maxHp,
      maxHp: json.boss.maxHp,
      spikeCount: json.boss.spikeCount,
      spikeOrbitAngle: 0,
      chainLinks,
      ballAngle: 0,
      ballX: json.boss.homeX,
      ballY: json.boss.homeY + 20 + (chainLinks ?? 4) * 16,
      laserState: 'sweep',
      laserTimer: 96,
      laserX: json.boss.homeX,
      hammerState: 'patrol',
      hammerTimer: 0,
      hammerX: json.boss.homeX,
      facing: -1,
      enraged: false,
      phase: 0,
      state: 'sleeping',
      hurtTimer: 0,
      attackTimer: 0,
      diveTimer: 0,
      defeatTimer: 0,
      dropSignpostOnDefeat: json.boss.dropSignpostOnDefeat,
    };
    resetBoss(b);
    objects.boss = b;
  }

  if (json.capsule) {
    const cap: CapsuleObj = {
      x: json.capsule.x,
      y: json.capsule.y,
      opened: false,
      openTimer: 0,
    };
    objects.capsule = cap;
  }

  if (json.signpost) {
    const sg: SignpostObj = {
      x: json.signpost.x,
      y: json.signpost.y,
      groundY: json.signpost.groundY,
      vy: 0,
      falling: false,
      hidden: Boolean(json.signpost.hidden),
      triggered: false,
      spinTimer: 0,
    };
    objects.signpost = sg;
  }

  return {
    name: json.name || 'CUSTOM ZONE ACT 1',
    zoneName: json.zoneName || 'CUSTOM ZONE',
    actNumber: json.actNumber === 2 ? 2 : 1,
    biome: parseBiome(json.biome),
    theme: json.theme === 'sunset' ? 'sunset' : 'morning',
    waterLevelY: typeof json.waterLevelY === 'number' ? json.waterLevelY : undefined,
    terrain,
    objects,
    loops,
    spawnX: json.spawnX ?? 64,
    spawnY: json.spawnY ?? 26 * TILE_SIZE - 22,
  };
}

export function cloneLevelData(level: LevelData): LevelData {
  return deserializeLevel(serializeLevel(level));
}

export function createBlankCustomLevel(): LevelData {
  const W = 200;
  const H = 44;
  const terrain = new TerrainMap(W, H);
  const objects = new LevelObjects();

  for (let tx = 0; tx < W; tx++) {
    terrain.setTile(tx, 26, TILE.GRASS_FLAT, 'solid');
    for (let ty = 27; ty < H; ty++) {
      terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
    }
  }

  objects.addRingLine(160, 26 * 16 - 24, 5, 22, 0);
  objects.scenery.push({ x: 100, y: 26 * 16, kind: 'palm' });
  objects.scenery.push({ x: 132, y: 26 * 16, kind: 'sunflower_ghz' });
  objects.signpost = {
    x: (W - 14) * 16,
    y: 26 * 16,
    groundY: 26 * 16,
    triggered: false,
    spinTimer: 0,
  };

  return {
    name: 'CUSTOM COAST ACT 1',
    zoneName: 'CUSTOM COAST',
    actNumber: 1,
    theme: 'morning',
    terrain,
    objects,
    loops: [],
    spawnX: 64,
    spawnY: 26 * TILE_SIZE - 22,
  };
}

export function saveCustomLevelToStorage(level: LevelData): boolean {
  try {
    const json = serializeLevel(level);
    localStorage.setItem(CUSTOM_LEVEL_STORAGE_KEY, JSON.stringify(json));
    return true;
  } catch {
    return false;
  }
}

export function loadCustomLevelFromStorage(): LevelData | null {
  try {
    const raw = localStorage.getItem(CUSTOM_LEVEL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = sanitizeLevelJSON(JSON.parse(raw));
    return parsed ? deserializeLevel(parsed) : null;
  } catch {
    return null;
  }
}

export function hasCustomLevelInStorage(): boolean {
  try {
    return localStorage.getItem(CUSTOM_LEVEL_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}
