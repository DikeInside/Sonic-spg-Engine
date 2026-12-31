import { beforeAll, describe, expect, it } from 'vitest';
import { TILE_SIZE as T } from '../src/engine/constants';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { DEMO_LEVELS } from '../src/game/demoLevels';
import { zonePropsFor } from '../src/game/editor';
import { buildKiteBay } from '../src/game/levelKiteBay';
import { deserializeLevel, serializeLevel, type SonicLevelJSON } from '../src/game/levelSerializer';
import { loadLevelSlot, saveLevelSlot } from '../src/game/levelSlots';
import { sanitizeLevelJSON } from '../src/game/levelValidation';
import { buildMapLevel } from '../src/game/mapLevels';
import { StageSim } from '../src/game/stageSim';
import { drawZoneScenery } from '../src/gfx/zoneObjectsArt';
import { NO_INPUT } from './kit';

const ID = 'demo:kite-bay';
let saved: SonicLevelJSON;
beforeAll(() => {
  registerBuiltinPlugins();
  saved = serializeLevel(buildKiteBay());
});

describe('Baia degli Aquiloni', () => {
  it('la vela si disegna a pixel interi e il pennone resta fermo mentre la bandiera sventola', () => {
    const draw = (tick: number) => {
      const rects: number[][] = [];
      const ctx = { fillRect: (...rect: number[]) => rects.push(rect) } as unknown as CanvasRenderingContext2D;
      drawZoneScenery(ctx, 'harbor_sail', 64, 100, tick);
      return rects;
    };
    const first = draw(0), later = draw(12);
    expect(first.flat().every(Number.isInteger)).toBe(true);
    expect(first.some(([, y, , h]) => y + h === 100)).toBe(true);
    expect(later).not.toEqual(first);
    expect(later.filter(([, y]) => y >= 18)).toEqual(first.filter(([, y]) => y >= 18));
  });

  it('il template, la mappa e lo slot conservano lo stesso livello, anche dopo aver modificato una copia', () => {
    const demo = DEMO_LEVELS.find((d) => d.id === ID)!;
    const level = demo.build();
    expect(sanitizeLevelJSON(saved)).toEqual(saved);
    expect(serializeLevel(buildMapLevel(ID)!)).toEqual(saved);
    expect(zonePropsFor(level.biome)).toContain('harbor_sail');
    expect(level.objects.scenery.some((p) => p.kind === 'harbor_sail')).toBe(true);
    let json: string | null = null;
    const storage = { getItem: () => json, setItem: (_key: string, value: string) => { json = value; } };
    const result = saveLevelSlot(level, '', null, storage);
    if (!result.ok) throw new Error(result.reason);
    level.objects.rings.length = 0;
    expect(serializeLevel(loadLevelSlot(result.slot.id, storage)!)).toEqual(saved);
    expect(serializeLevel(demo.build())).toEqual(saved);
  });

  // Stessa partenza, tre scelte reali con i soli tasti destra e salto. Le quote si
  // misurano nei due bivi, non basta arrivare tre volte al cartello per la stessa via.
  const routes = [
    { name: 'sotto i moli', jumps: [38, 314, 406, 437], kites: 0, first: 51, second: 49 },
    { name: 'da un molo all’altro', jumps: [437], kites: 2, first: 33, second: 35 },
    { name: 'sui tetti, staccandosi ai due rombi', jumps: [59, 169, 254, 345, 437, 470], kites: 4, first: 27, second: 12 },
  ];
  for (const route of routes) {
    it.each(['sonic', 'tails', 'knuckles'] as const)('%s arriva ' + route.name + ' senza aiuti', (character) => {
      const sim = StageSim.start(deserializeLevel(saved), { character, rings: 0 });
      const p = sim.player;
      let next = 0, hold = 0, kites = 0;
      const rows: number[] = [];
      const samples = [90, 389];
      for (let frame = 0; frame < 3000 && !p.dead && !sim.state.actClear; frame++) {
        const jump = next < route.jumps.length && p.x >= route.jumps[next] * T && (p.grounded || p.objectHang);
        if (jump) {
          next++;
          hold = 26;
        }
        const held = p.objectHang;
        sim.step({ ...NO_INPUT, right: true, jumpPressed: jump, jumpHeld: hold-- > 0 });
        if (!held && p.objectHang) kites++;
        if (rows.length < samples.length && p.x >= samples[rows.length] * T) rows.push((p.y + p.heightRadius) / T);
      }
      expect(sim.state.actClear, 'colonna ' + Math.floor(p.x / T)).toBe(true);
      expect(p.dead).toBe(false);
      expect(kites).toBe(route.kites);
      expect(Math.abs(rows[0] - route.first)).toBeLessThan(3);
      expect(Math.abs(rows[1] - route.second)).toBeLessThan(3);
      expect(sim.state.rings).toBeGreaterThan(0);
    }, 20000);
  }
});
