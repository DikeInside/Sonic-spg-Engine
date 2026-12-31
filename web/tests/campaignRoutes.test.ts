import { beforeAll, describe, expect, it } from 'vitest';
import { measureAct } from '../src/game/actMetrics';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { CAMPAIGN_SCENERY } from '../src/game/objectTypes';
import { getGimmickPlugin } from '../src/game/plugins';
import { STAGES, buildStage } from '../src/game/stages';
import { runBot } from './kit';

beforeAll(registerBuiltinPlugins);

describe.each(STAGES)('Campagna v3 — $id', ({ id, biome }) => {
  it('mantiene dislivello, vie sovrapposte e punti di riferimento', () => {
    const level = buildStage(id);
    const m = measureAct(level);
    const o = level.objects;
    const thousands = level.terrain.pixelWidth / 1000;
    expect(m.widthTiles).toBeGreaterThanOrEqual(1024);
    expect(m.floorBottom - m.floorTop).toBeGreaterThanOrEqual(50);
    expect(m.screenSpanMean).toBeGreaterThanOrEqual(18);
    expect(m.layerShare[2] + m.layerShare[3]).toBeGreaterThan(.5);
    expect(m.counts.rings / thousands).toBeGreaterThanOrEqual(12);
    expect(m.counts.enemies / thousands).toBeGreaterThanOrEqual(1.4);
    expect(o.checkpoints).toHaveLength(3);
    expect(o.giantRings).toHaveLength(1);
    expect(o.pluginBadniks.length).toBeGreaterThanOrEqual(4);
    const mechanisms = new Set(o.pluginGimmicks.map(g => g.kind));
    if (o.vines.length) mechanisms.add('vine');
    expect(mechanisms.size).toBeGreaterThanOrEqual(2);
    for (const kind of CAMPAIGN_SCENERY[biome]) {
      expect(o.scenery.filter(s => s.kind === kind).length, kind).toBeGreaterThanOrEqual(3);
    }
    const buried = [...o.rings, ...o.enemies, ...o.pluginBadniks.map(b => ({ x: b.startX, y: b.startY }))]
      .filter(({ x, y }) => level.terrain.isSolidPixel(x, y, 0) && level.terrain.isSolidPixel(x, y, 1));
    expect(buried).toEqual([]);
    for (const g of o.pluginGimmicks) {
      const plugin = getGimmickPlugin(g.kind)!;
      expect(plugin, g.kind).toBeDefined();
      for (const [k, v] of Object.entries(g.config)) {
        const f = plugin.config?.find(field => field.key === k);
        expect(f && v >= f.min && v <= f.max, `${g.kind} ${k}=${v}`).toBe(true);
      }
    }
  });

  it.each(['sonic', 'tails', 'knuckles'] as const)('%s attiva tre segnapunti e il boss al primo tentativo', character => {
    const level = buildStage(id);
    // runBot di solito rifornisce gli anelli a ogni passo. Qui contano solo quelli raccolti.
    let rings = 0;
    const run = runBot(level, {
      character, rings, maxDeaths: 0, warpAfter: Infinity, maxFrames: 14000,
      beforeStep(sim) { sim.state.rings = rings; },
      afterStep(sim) { rings = sim.state.rings; },
    });
    expect(run.warps).toBe(0);
    expect(run.deaths).toBe(0);
    expect(run.reached, `ultimi ostacoli a x ${run.stalls.slice(-4)}`).toBe(true);
    expect(run.sim.bossActive).toBe(true);
    expect(level.objects.checkpoints.filter(cp => cp.activated)).toHaveLength(3);
  }, 30000);
});
