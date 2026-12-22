import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { TailsSidekick } from '../src/engine/sidekick';
import { TerrainMap } from '../src/engine/terrain';
import { TILE } from '../src/engine/tiles';
import { LEVEL_SELECT_ROWS, STAGES, bossStartPoint, buildStage, moveSpawnToBoss, nextCampaignStep } from '../src/game/stages';
import { StageSim } from '../src/game/stageSim';
import { NO_INPUT } from './kit';

const IDLE = NO_INPUT;
const RIGHT = { ...IDLE, right: true };

describe('Level Select — stage registry', () => {
  it('lists every built-in act once, in campaign order, followed by the extra rows', () => {
    expect(STAGES.map((s) => s.id)).toEqual([
      'act1',
      'act2',
      'ruins',
      'ruins2',
      'foundry',
      'foundry2',
      'glacier',
      'glacier2',
      'jungle',
      'jungle2',
      'desert',
      'desert2',
      'neon',
      'neon2',
      'fortress',
      'fortress2',
    ]);
    // 8 zones, two acts each, every zone with its own biome
    expect(new Set(STAGES.map((s) => s.zoneNumber)).size).toBe(8);
    expect(new Set(STAGES.map((s) => s.biome)).size).toBe(8);
    for (let z = 1; z <= 8; z++) expect(STAGES.filter((s) => s.zoneNumber === z).map((s) => s.act)).toEqual([1, 2]);
    const stageRows = LEVEL_SELECT_ROWS.filter((r) => r.kind === 'stage');
    expect(stageRows.length).toBe(STAGES.length);
    expect(LEVEL_SELECT_ROWS.slice(STAGES.length).map((r) => r.kind)).toEqual(['special', 'bonus', 'hero', 'start', 'super']);
  });

  it('chains the campaign: seamless into each Act 2, fade into a new zone, ending after Zone 8 Act 2', () => {
    expect(nextCampaignStep('act1')).toEqual({ kind: 'seamless', stage: 'act2' });
    expect(nextCampaignStep('act2')).toEqual({ kind: 'fade', stage: 'ruins' });
    expect(nextCampaignStep('ruins')).toEqual({ kind: 'seamless', stage: 'ruins2' });
    expect(nextCampaignStep('ruins2')).toEqual({ kind: 'fade', stage: 'foundry' });
    expect(nextCampaignStep('foundry')).toEqual({ kind: 'seamless', stage: 'foundry2' });
    expect(nextCampaignStep('foundry2')).toEqual({ kind: 'fade', stage: 'glacier' });
    expect(nextCampaignStep('glacier')).toEqual({ kind: 'seamless', stage: 'glacier2' });
    expect(nextCampaignStep('glacier2')).toEqual({ kind: 'fade', stage: 'jungle' });
    expect(nextCampaignStep('jungle2')).toEqual({ kind: 'fade', stage: 'desert' });
    expect(nextCampaignStep('desert2')).toEqual({ kind: 'fade', stage: 'neon' });
    expect(nextCampaignStep('neon2')).toEqual({ kind: 'fade', stage: 'fortress' });
    expect(nextCampaignStep('fortress')).toEqual({ kind: 'seamless', stage: 'fortress2' });
    expect(nextCampaignStep('fortress2')).toEqual({ kind: 'ending' });
  });

  it('builds each stage with the zone, act and boss the menu shows', () => {
    for (const st of STAGES) {
      const lvl = buildStage(st.id);
      expect(lvl.zoneName).toBe(st.zone);
      expect(lvl.actNumber).toBe(st.act);
      expect(lvl.biome ?? 'emerald').toBe(st.biome);
      expect(lvl.objects.boss?.name).toBe(st.boss);
    }
  });

  it('ogni Act: 2 o 3 segnapunti, al più 6 monitor, una sola invincibilità e nessun monitor da 10 anelli', () => {
    for (const st of STAGES) {
      const o = buildStage(st.id).objects;
      const kinds = o.monitors.map((m) => m.kind);
      expect(o.checkpoints.length, st.id).toBeGreaterThanOrEqual(2);
      expect(o.checkpoints.length, st.id).toBeLessThanOrEqual(3);
      expect(kinds.length, st.id).toBeLessThanOrEqual(6);
      expect(kinds.filter((k) => k === 'invincibility').length, st.id).toBeLessThanOrEqual(1);
      expect(kinds.filter((k) => k === 'ring').length, st.id).toBe(0);
    }
  });
});

describe('Super Sonic & CPU Tails', () => {
  it('flying Tails grabs a falling Sonic, but never a Super Sonic', () => {
    const terrain = new TerrainMap(60, 40);
    for (const superSonic of [false, true]) {
      const sonic = new Player(300, 200, 'sonic');
      sonic.grounded = false;
      sonic.jumping = true;
      sonic.ysp = 1;
      sonic.isSuper = superSonic;
      // Sotto i piedi di Tails: fra 32 e 48 px sotto il suo centro, a meno di 16 px di lato (S3K)
      const sk = new TailsSidekick(300, 200 - 36);
      sk.player.x = 300;
      sk.player.grounded = false;
      sk.player.flying = true;
      sk.step(sonic, IDLE, terrain, false);
      expect(sk.carryingLeader).toBe(!superSonic);
    }
  });
});

describe('Level Select — start in front of the boss', () => {
  for (const st of STAGES) {
    it(`${st.zone} ACT ${st.act}: spawns on the arena floor and walking right wakes ${st.boss}`, () => {
      const lvl = buildStage(st.id);
      const b = lvl.objects.boss!;
      const p0 = bossStartPoint(lvl)!;
      expect(p0).not.toBeNull();
      expect(p0.x).toBeGreaterThanOrEqual(b.arenaMinX);
      expect(p0.x).toBeLessThan(b.triggerX);
      const tx = Math.floor(p0.x / TILE_SIZE);
      const floorTy = Math.floor((p0.y + 22) / TILE_SIZE);
      expect(lvl.terrain.solid[floorTy * lvl.terrain.width + tx]).not.toBe(TILE.EMPTY);
      expect(lvl.terrain.solid[(floorTy - 1) * lvl.terrain.width + tx]).toBe(TILE.EMPTY);

      expect(moveSpawnToBoss(lvl)).toBe(true);
      expect(lvl.spawnX).toBe(p0.x);
      expect(lvl.spawnY).toBe(p0.y);

      const sim = StageSim.start(lvl, { character: 'sonic' });
      const p = sim.player;
      for (let i = 0; i < 30; i++) sim.step(IDLE);
      expect(p.grounded).toBe(true);
      expect(b.state).toBe('sleeping');

      for (let i = 0; i < 240 && b.state === 'sleeping'; i++) sim.step(RIGHT);
      expect(b.state).not.toBe('sleeping');
      expect(p.dead).toBe(false);
    });
  }
});
