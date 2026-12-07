import { afterEach, describe, expect, it } from 'vitest';
import {
  Camera,
  FIXED_DT,
  PHYS,
  Player,
  SonicAnimator,
  TILE,
  TILE_SIZE,
  TailsSidekick,
  TerrainMap,
} from '../src/engine';
import {
  clearCustomPlugins,
  getBadnikPlugin,
  getBiomePlugin,
  getGimmickPlugin,
  listPlugins,
  registerBadnikPlugin,
  registerBiomePlugin,
  registerGimmickPlugin,
  unregisterBiomePlugin,
} from '../src/game/plugins';
import { biomeStyle } from '../src/gfx/biomeStyle';

describe('Milestone 5 — Zero-DOM Core Engine Barrel & Modular Plugin API', () => {
  afterEach(() => {
    clearCustomPlugins();
  });

  it('runs a full deterministic headless simulation exclusively from the zero-DOM engine/ barrel', () => {
    expect(FIXED_DT).toBeCloseTo(1 / 60, 6);
    const terrain = new TerrainMap(60, 32);
    for (let tx = 0; tx < 60; tx++) {
      terrain.setTile(tx, 24, TILE.GRASS_FLAT, 'solid');
      for (let ty = 25; ty < 32; ty++) terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
    }
    const player = new Player(64, 24 * TILE_SIZE - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    const sidekick = new TailsSidekick(40, 24 * TILE_SIZE - PHYS.STAND_HEIGHT_RADIUS);
    const camera = new Camera();
    const anim = new SonicAnimator();
    camera.snapTo(player, terrain.pixelWidth, terrain.pixelHeight);

    const runRight = { left: false, right: true, up: false, down: false, jumpHeld: false, jumpPressed: false };
    for (let i = 0; i < 60; i++) {
      player.step(runRight, terrain);
      sidekick.step(player, runRight, terrain, false);
      camera.update(player, terrain.pixelWidth, terrain.pixelHeight);
      anim.update(player, false);
    }
    expect(player.x).toBeGreaterThan(120);
    expect(player.grounded).toBe(true);
    expect(camera.x).toBeGreaterThanOrEqual(0);
  });

  it('registers, resolves via biomeStyle(), lists, and unregisters custom Biome plugins', () => {
    const customStyle = { ...biomeStyle('emerald'), platformFallback: '#ff00aa' };
    registerBiomePlugin({ id: 'crystal_cave', label: 'Crystal Cave', style: customStyle });
    expect(getBiomePlugin('crystal_cave')?.label).toBe('Crystal Cave');
    expect(biomeStyle('crystal_cave').platformFallback).toBe('#ff00aa');
    expect(listPlugins().biomes).toContain('crystal_cave');

    expect(unregisterBiomePlugin('crystal_cave')).toBe(true);
    expect(biomeStyle('crystal_cave')).toBe(biomeStyle('emerald'));
  });

  it('registers and executes custom Badnik and Gimmick plugins cleanly', () => {
    registerBadnikPlugin({
      kind: 'cyber_beetle',
      label: 'Cyber Beetle',
      hitboxRadius: 14,
      create: (x, y) => ({ x, y, vx: -1.5, vy: 0, alive: true, data: {} }),
      step: (inst) => {
        inst.x += inst.vx;
      },
    });
    registerGimmickPlugin({
      kind: 'boost_ring',
      label: 'Boost Ring',
      create: (x, y) => ({ x, y, data: { boost: 12 } }),
      step: (inst, ctx) => {
        if (Math.abs(ctx.player.x - inst.x) < 16) ctx.player.gsp = Number(inst.data.boost);
      },
    });

    const badnikDef = getBadnikPlugin('cyber_beetle')!;
    const gimmickDef = getGimmickPlugin('boost_ring')!;
    expect(listPlugins().badniks).toEqual(['cyber_beetle']);
    expect(listPlugins().gimmicks).toEqual(['boost_ring']);

    const bInst = badnikDef.create(200, 300);
    const gInst = gimmickDef.create(100, 300);
    const p = new Player(100, 300, 'sonic');
    const t = new TerrainMap(40, 20);
    badnikDef.step(bInst, { player: p, terrain: t, tick: 1, damagePlayer: () => {}, awardScore: () => {} });
    gimmickDef.step(gInst, { player: p, terrain: t, tick: 1 });
    expect(bInst.x).toBe(198.5);
    expect(p.gsp).toBe(12);
  });

  it('rejects malformed plugin identifiers', () => {
    expect(() =>
      registerBiomePlugin({ id: 'Bad ID!', label: 'Invalid', style: biomeStyle('emerald') })
    ).toThrow();
  });
});
