import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player, type InputState } from '../src/engine/player';
import { TILE } from '../src/engine/tiles';
import { blockObjectCount, blockToRegionClip, regionClipToTileBlock } from '../src/game/blockLibrary';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { copyRegion, pasteRegion, type RegionClip } from '../src/game/editorRegion';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { createBlankCustomLevel, deserializeLevel, serializeLevel, type SonicLevelJSON } from '../src/game/levelSerializer';
import { OBJECT_LISTS, sanitizeLevelJSON } from '../src/game/levelValidation';
import { objectKind } from '../src/game/objectRegistry';
import { registerGimmickPlugin, unregisterGimmickPlugin } from '../src/game/plugins';
import { StageSim } from '../src/game/stageSim';
import { NO_INPUT, freshState } from './kit';

/**
 * Blocchi specchiati con i loro oggetti. La prova vera è giocarli: un blocco e il suo specchio, con i comandi
 * specchiati, devono dare lo stesso gioco visto allo specchio.
 */
registerBuiltinPlugins();

type Item = Record<string, unknown>;
const T = TILE_SIZE;
/** Riquadro di prova: 60×20 tile, con il pavimento alla riga 16. */
const W = 60;
const H = 20;
const FLOOR = 16;
const LEFT: InputState = { ...NO_INPUT, left: true };
const RIGHT: InputState = { ...NO_INPUT, right: true };

function emptyLevel(): SonicLevelJSON {
  const json = serializeLevel(createBlankCustomLevel());
  const rec = json as unknown as Record<string, unknown>;
  for (const key of Object.keys(OBJECT_LISTS)) if (rec[key]) rec[key] = [];
  json.loops = [];
  json.solidRuns = [[0, json.width * json.height]];
  json.boss = null;
  json.capsule = null;
  json.signpost = null;
  return json;
}

/** Un blocco W×H con il pavimento e gli oggetti dati (coordinate relative al blocco). */
function block(objects: Record<string, Item[]>, loops: RegionClip['loops'] = [], floor = true) {
  const solid = Array.from({ length: W * H }, (_, i) => (floor && Math.floor(i / W) >= FLOOR ? TILE.GRASS_FLAT : TILE.EMPTY));
  const made = regionClipToTileBlock({ w: W, h: H, solid, objects, loops }, 'prova', 'PROVA')!;
  expect(blockObjectCount(made)).toBe(Object.values(objects).flat().length + loops.length);
  return made;
}

const AT = 40;
/** Il blocco posato in un livello vuoto con un pavimento lungo ai due lati, così chi ne esce non cade. */
function placed(clip: RegionClip): LevelData {
  const json = emptyLevel();
  const solid: Array<[number, number]> = [
    [TILE.EMPTY, json.width * (AT + FLOOR)],
    [TILE.GRASS_FLAT, json.width * 4],
    [TILE.EMPTY, json.width * (json.height - AT - FLOOR - 4)],
  ];
  json.solidRuns = AT + FLOOR + 4 <= json.height ? solid : json.solidRuns;
  expect(pasteRegion(json, clip, AT, json.height >= AT + H ? AT : 0)).not.toBeNull();
  return deserializeLevel(sanitizeLevelJSON(json)!);
}

const samples: Record<string, Item[]> = {
  rings: [{ x: 40, y: 60 }],
  springs: [
    { x: 48, y: 256, dir: 'up', color: 'red' },
    { x: 80, y: 256, dir: 'right', color: 'red' },
    { x: 112, y: 256, dir: 'up_right', color: 'yellow' },
  ],
  dashPads: [{ x: 72, y: 256, dir: 1 }],
  spikes: [{ x: 72, y: 256 }],
  monitors: [{ x: 72, y: 256, kind: 'ring' }],
  checkpoints: [{ x: 72, y: 256 }],
  bumpers: [{ x: 72, y: 100 }],
  pushBlocks: [{ x: 72, y: 256 }],
  rocks: [{ x: 72, y: 256 }],
  breakableWalls: [{ x: 72, y: 256 }],
  bridges: [{ x: 160, y: 200, logCount: 12 }],
  movingPlatforms: [{ baseX: 200, baseY: 100, ampX: 64, ampY: 0, speed: 0.02, phase: 0 }],
  collapsingLedges: [{ x: 200, y: 100, width: 64 }],
  swingingPlatforms: [{ pivotX: 200, pivotY: 40, chainLinks: 5, maxAngle: 1, speed: 0.032, phase: 0.5 }],
  speedTubes: [{ x: 200, y: 200, w: 96, h: 40, exitDir: 1, boostSpeed: 12 }],
  giantRings: [{ x: 200, y: 100 }],
  airBubblers: [{ x: 200, y: 256 }],
  conveyors: [{ x: 200, y: 256, width: 128, speed: 2 }],
  flameJets: [{ x: 200, y: 256, period: 150, activeFrames: 54, height: 80, timer: 0 }],
  iceSheets: [{ x: 200, y: 256, width: 160 }],
  vines: [{ pivotX: 200, pivotY: 20, length: 96, maxAngle: 0.85, speed: 0.035, phase: 0 }],
  quicksands: [{ x: 200, y: 256, width: 128 }],
  neonPlatforms: [{ x: 200, y: 100, width: 64, period: 150, onFrames: 100, timer: 0 }],
  gravityZones: [{ x: 480, width: 128, scale: 0.45 }],
  enemies: [
    { startX: 200, startY: 240, vx: -1, patrolRange: 60, kind: 'motobug' },
    { startX: 200, startY: 100, vx: 1, patrolRange: 60, kind: 'buzzbomber' },
  ],
  pluginBadniks: [
    { kind: 'skimmer', x: 200, y: 100, config: {} },
    { kind: 'thread-spider', x: 300, y: 40, config: {} },
  ],
  pluginGimmicks: [{ kind: 'path-tube', x: 100, y: 200, config: { dx1: 5, dy1: -3 } }],
  scenery: [{ x: 200, y: 256, kind: 'palm' }],
  cameraZones: [{ x: 100, y: 10, w: 424, h: 240 }],
  backWalls: [{ x: 32, y: 48, w: 64, h: 80 }],
};

/** Blocco (posato a x = AT tile) e specchio: la x di uno vista dall'altro. */
const across = (x: number) => (2 * AT + W) * T - x;

describe('Specchiare gli oggetti di un blocco', () => {
  it('ogni elenco del registro ha la sua specchiatura: di lato si porta tutto, due volte torna com\'era', () => {
    expect(Object.keys(samples).sort()).toEqual(Object.keys(OBJECT_LISTS).sort());
    for (const [list, items] of Object.entries(samples)) {
      const spec = objectKind(list)!;
      for (const o of items) {
        const once = spec.mirror(o, 'h', W * T)!;
        expect(once, list).not.toBeNull();
        const twice = spec.mirror(once, 'h', W * T)!;
        for (const [k, v] of Object.entries(o)) {
          if (k === 'phase') expect(Math.cos((twice[k] as number) - (v as number)), list).toBeCloseTo(1, 6);
          else if (k === 'config') expect(twice[k], list).toMatchObject(v as Item);
          else expect(twice[k], `${list}.${k}`).toEqual(v);
        }
      }
    }
  });

  it('sottosopra restano solo quelli sospesi, i muri e i rettangoli; gli altri e i loop restano fuori, contati', () => {
    const all = block(samples, [{ centerTx: 40, bottomFloorTy: 16, radiusTiles: 5 }]);
    const clip = blockToRegionClip(all, { flipV: true });
    expect(Object.fromEntries(Object.entries(clip.objects).map(([k, v]) => [k, v.length]))).toEqual({
      rings: 1,
      springs: 1,
      bumpers: 1,
      breakableWalls: 1,
      movingPlatforms: 1,
      speedTubes: 1,
      giantRings: 1,
      neonPlatforms: 1,
      gravityZones: 1,
      enemies: 1,
      pluginBadniks: 1,
      pluginGimmicks: 1,
      cameraZones: 1,
      backWalls: 1,
    });
    expect(clip.loops).toEqual([]);
    expect(blockObjectCount(clip)).toBe(14);
    // Il muro occupava le righe da 192 a 256: capovolto va da 64 a 128. La parete di fondo da 48–128 a 192–272
    expect(clip.objects.breakableWalls[0]).toEqual({ x: 72, y: 128 });
    expect(clip.objects.backWalls[0]).toEqual({ x: 32, y: 192, w: 64, h: 80 });
    expect(clip.objects.pluginGimmicks[0]).toMatchObject({ x: 100, y: 120, config: { dx1: 5, dy1: 3 } });
    // Il blocco della libreria non cambia
    expect(all).toEqual(block(samples, [{ centerTx: 40, bottomFloorTy: 16, radiusTiles: 5 }]));
  });

  it('i plugin di altri: senza `mirror` si spostano e basta, uno che sbaglia resta fuori senza fermare l\'editor', () => {
    const base = { label: 'x', create: (x: number, y: number) => ({ x, y, data: {} }), step: () => {} };
    registerGimmickPlugin({ ...base, kind: 'prova-aria', placement: 'air' });
    registerGimmickPlugin({ ...base, kind: 'prova-terra' });
    registerGimmickPlugin({ ...base, kind: 'prova-errore', mirror: () => { throw new Error('no'); } });
    registerGimmickPlugin({ ...base, kind: 'prova-nan', mirror: () => ({ dx: NaN }) });
    const kinds = ['prova-aria', 'prova-terra', 'prova-errore', 'prova-nan', 'sconosciuto'];
    try {
      const made = block({ pluginGimmicks: kinds.map((kind) => ({ kind, x: 100, y: 50, config: { a: 1 } })) });
      const seen = (opts: { flipH?: boolean; flipV?: boolean }) => blockToRegionClip(made, opts).objects.pluginGimmicks;
      expect(seen({ flipH: true })).toEqual(['prova-aria', 'prova-terra', 'sconosciuto'].map((kind) => ({ kind, x: W * T - 100, y: 50, config: { a: 1 } })));
      expect(seen({ flipV: true })).toEqual([{ kind: 'prova-aria', x: 100, y: H * T - 50, config: { a: 1 } }]);
    } finally {
      for (const kind of kinds) unregisterGimmickPlugin(kind);
    }
  });

  it('chi si muove da solo si muove allo specchio, fotogramma per fotogramma', () => {
    const objects: Record<string, Item[]> = {
      movingPlatforms: [
        { baseX: 200, baseY: 60, ampX: 64, ampY: 0, speed: 0.02, phase: 0.7 },
        { baseX: 420, baseY: 90, ampX: 0, ampY: 40, speed: 0.03, phase: 0 },
        { baseX: 620, baseY: 90, ampX: 50, ampY: 30, speed: 0.03, phase: 1 },
      ],
      swingingPlatforms: [{ pivotX: 300, pivotY: 40, chainLinks: 5, maxAngle: 1, speed: 0.032, phase: 0.5 }],
      vines: [{ pivotX: 500, pivotY: 20, length: 96, maxAngle: 0.85, speed: 0.035, phase: 0 }],
      enemies: [
        { startX: 200, startY: 240, vx: -1, patrolRange: 60, kind: 'motobug' },
        { startX: 420, startY: 80, vx: 1, patrolRange: 60, kind: 'buzzbomber' },
      ],
      pluginGimmicks: [
        { kind: 'path-platform', x: 700, y: 120, config: { dx1: 6, dy1: -2, dx2: 2, dy2: 4 } },
        { kind: 'path-platform', x: 700, y: 60, config: { dx1: 6, dy1: 0, dx2: 0, dy2: 4, loop: 1 } },
      ],
    };
    const made = block(objects);
    const run = (flipH: boolean) => {
      const level = placed(blockToRegionClip(made, { flipH }));
      const sim = new StageSim({ level, player: new Player(100, 100), state: freshState() });
      const o = level.objects;
      const track: number[][] = [];
      for (let f = 0; f < 500; f++) {
        sim.step(NO_INPUT);
        track.push([...o.movingPlatforms, ...o.swingingPlatforms, ...o.vines, ...o.enemies, ...o.pluginGimmicks.map((g) => g.inst!)].flatMap((p) => [p.x, p.y]));
      }
      return track;
    };
    const a = run(false);
    const b = run(true);
    expect(a[0]).toHaveLength(18);
    for (let i = 0; i < 18; i += 2) {
      let span = 0;
      for (let f = 0; f < a.length; f++) {
        expect(Math.abs(across(a[f][i]) - b[f][i]), `x ${i} f${f}`).toBeLessThan(0.05);
        expect(Math.abs(a[f][i + 1] - b[f][i + 1]), `y ${i} f${f}`).toBeLessThan(0.05);
        span = Math.max(span, Math.abs(a[f][i] - a[0][i]) + Math.abs(a[f][i + 1] - a[0][i + 1]));
      }
      expect(span, `oggetto ${i} fermo`).toBeGreaterThan(10);
    }
  });

  const courses: Array<[string, Record<string, Item[]>, { from: number; speed?: number; y?: number; loops?: RegionClip['loops']; frames?: number }]> = [
    ['molla di lato', { springs: [{ x: 300, y: 256, dir: 'right', color: 'yellow' }] }, { from: 200, speed: 3 }],
    ['molla diagonale', { springs: [{ x: 300, y: 256, dir: 'up_right', color: 'red' }] }, { from: 200, speed: 3 }],
    ['pedana', { dashPads: [{ x: 300, y: 256, dir: 1 }] }, { from: 200, speed: 3 }],
    ['nastro contrario', { conveyors: [{ x: 300, y: 256, width: 128, speed: -3 }] }, { from: 200, speed: 3 }],
    ['tubo veloce', { speedTubes: [{ x: 350, y: 236, w: 128, h: 40, exitDir: 1, boostSpeed: 12 }] }, { from: 200, speed: 3 }],
    ['molla in 8 direzioni', { pluginGimmicks: [{ kind: 'spring-8', x: 320, y: 250, config: { dir: 135, power: 12 } }] }, { from: 200, speed: 3 }],
    ['tubo di vetro', { pluginGimmicks: [{ kind: 'path-tube', x: 300, y: 240, config: { dx1: 6, dy1: -6, dx2: 4 } }] }, { from: 200, speed: 3 }],
    ['cavatappi', { pluginGimmicks: [{ kind: 'corkscrew', x: 300, y: 248, config: { turns: 2, span: 12, depth: 32 } }] }, { from: 200, speed: 8, frames: 60 }],
    ['corrente', { pluginGimmicks: [{ kind: 'water-current', x: 350, y: 220, config: { width: 10, height: 6, dir: 0, speed: 8 } }] }, { from: 200, speed: 3 }],
    ['anello bussola', { pluginGimmicks: [{ kind: 'boost-hoop', x: 300, y: 238, config: { angle: 45, sweep: 0 } }] }, { from: 200, speed: 3 }],
    ['zattera', { pluginGimmicks: [{ kind: 'sand-skiff', x: 300, y: 150, config: { distance: 160, dir: 0 } }] }, { from: 300, y: 120, frames: 200 }],
    ['aquilone', { pluginGimmicks: [{ kind: 'sea-kite', x: 300, y: 240, config: {} }] }, { from: 200, speed: 3 }],
    ['muro', { breakableWalls: [{ x: 400, y: 256 }] }, { from: 200, speed: 3 }],
    ['loop', {}, { from: 200, speed: 10, loops: [{ centerTx: 30, bottomFloorTy: FLOOR, radiusTiles: 6 }], frames: 130 }],
  ];
  it.each(courses)('giocato allo specchio dà lo stesso gioco: %s', (_, objects, opts) => {
    const made = block(objects, opts.loops);
    const run = (clip: RegionClip, flip: boolean) => {
      const level = placed(clip);
      const from = AT * T + opts.from;
      const floorY = level.terrain.pixelHeight >= (AT + H) * T ? (AT + FLOOR) * T : FLOOR * T;
      const p = new Player(flip ? across(from) : from, opts.y === undefined ? floorY - 19 : floorY - FLOOR * T + opts.y);
      const dir = flip ? -1 : 1;
      p.gsp = p.xsp = (opts.speed ?? 0) * dir;
      p.facing = dir;
      const sim = new StageSim({ level, player: p, state: freshState() });
      const input = opts.speed ? (flip ? LEFT : RIGHT) : NO_INPUT;
      const track: Array<[number, number]> = [];
      for (let f = 0; f < (opts.frames ?? 110); f++) {
        sim.step(input);
        track.push([p.x, p.y]);
      }
      return track;
    };
    const a = run(blockToRegionClip(made), false);
    const b = run(blockToRegionClip(made, { flipH: true }), true);
    const none = run(blockToRegionClip(made, { terrainOnly: true }), false);
    const far = (m: Array<[number, number]>, n: Array<[number, number]>, f: number) => Math.hypot(m[f][0] - n[f][0], m[f][1] - n[f][1]);
    const back = b.map(([x, y]): [number, number] => [across(x), y]);
    let moved = 0;
    let worst = 0;
    for (let f = 0; f < a.length; f++) {
      moved = Math.max(moved, far(a, none, f));
      worst = Math.max(worst, far(a, back, f));
    }
    // L'oggetto conta (senza, la corsa è un'altra) e lo specchio fa la stessa corsa, a meno di un paio di pixel
    expect(moved).toBeGreaterThan(20);
    expect(worst).toBeLessThan(3);
  });
});
