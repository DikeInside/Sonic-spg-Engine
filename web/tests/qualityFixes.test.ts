import { describe, expect, it } from 'vitest';
import { PHYS, TILE_SIZE } from '../src/engine/constants';
import { InputState, Player } from '../src/engine/player';
import { TerrainMap } from '../src/engine/terrain';
import { TILE } from '../src/engine/tiles';
import { isZoneBossKind } from '../src/game/zoneBosses';
import { ResizeReport, decodeLevelFromShareCode, resizeLevelWidth } from '../src/game/levelShare';
import { SonicLevelJSON, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { LEVEL_LIMITS, sanitizeLevelJSON } from '../src/game/levelValidation';
import { LevelObjects, resetBoss } from '../src/game/objects';
import { STAGES, buildStage } from '../src/game/stages';

const NO_INPUT: InputState = {
  left: false,
  right: false,
  up: false,
  down: false,
  jumpHeld: false,
  jumpPressed: false,
};

function toShareCode(json: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(json));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return `j:${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')}`;
}

function baseLevelJSON(): SonicLevelJSON {
  return serializeLevel(buildStage('act1'));
}

describe('Livelli da fuori: validazione di link, file importati e salvataggi', () => {
  it('lascia intatti tutti i livelli della campagna', () => {
    for (const st of STAGES) {
      const json = serializeLevel(buildStage(st.id));
      expect(sanitizeLevelJSON(json), st.id).toEqual(json);
    }
  });

  it('riporta nei limiti anelli giganti, ponti e boss costruiti ad arte', () => {
    const json = baseLevelJSON() as unknown as Record<string, unknown>;
    json.loops = [
      { centerTx: 40, bottomFloorTy: 26, radiusTiles: 1_000_000 },
      { centerTx: 120, bottomFloorTy: 26, radiusTiles: 4 },
    ];
    json.bridges = [
      { x: 100, y: 300, logCount: -5 },
      { x: 200, y: 300, logCount: 1e9 },
      { x: 300, y: 300, logCount: 7.5 },
    ];
    json.boss = { ...(json.boss as object), maxHp: 'immortale', spikeCount: 99, kind: 'mega_boss' };

    const safe = sanitizeLevelJSON(json)!;
    expect(safe).not.toBeNull();
    expect(safe.loops.map((l) => l.radiusTiles)).toEqual([8, 8]);
    expect(safe.bridges.map((b) => b.logCount)).toEqual([4, 24, 8]);
    expect(safe.boss!.maxHp).toBe(8);
    expect(safe.boss!.spikeCount).toBe(LEVEL_LIMITS.bossSpikes[1]);
    expect(safe.boss!.kind).toBeUndefined();

    const started = performance.now();
    const level = deserializeLevel(safe);
    expect(performance.now() - started).toBeLessThan(2000);
    expect(level.objects.boss!.hp).toBe(8);
  });

  it('toglie oggetti senza coordinate valide o di tipo sconosciuto e limita le liste enormi', () => {
    const json = baseLevelJSON() as unknown as Record<string, unknown>;
    json.rings = Array.from({ length: 10_000 }, (_, i) => ({ x: i, y: 100 }));
    json.springs = [{ x: 'abc', y: 10, dir: 'up', color: 'red' }, null, 5];
    json.enemies = [
      { startX: 10, startY: 10, vx: 1, patrolRange: 40, kind: 'motobug' },
      { startX: 10, startY: 10, vx: 1, patrolRange: 40, kind: 'godzilla' },
    ];
    json.monitors = [{ x: 1, y: 2, kind: 'nuke' }];

    const safe = sanitizeLevelJSON(json)!;
    expect(safe.rings).toHaveLength(LEVEL_LIMITS.maxObjectsPerList);
    expect(safe.springs).toHaveLength(0);
    expect(safe.enemies.map((e) => e.kind)).toEqual(['motobug']);
    expect(safe.monitors).toHaveLength(0);
  });

  it('scarta strutture non valide e numeri infiniti', () => {
    expect(sanitizeLevelJSON(null)).toBeNull();
    expect(sanitizeLevelJSON({ ...baseLevelJSON(), version: 2 })).toBeNull();
    expect(sanitizeLevelJSON({ ...baseLevelJSON(), solidRuns: 'tutto' })).toBeNull();
    expect(sanitizeLevelJSON({ ...baseLevelJSON(), solidRuns: [[1.5, 3]] })).toBeNull();
    // JSON.parse trasforma 1e999 in Infinity.
    expect(sanitizeLevelJSON(JSON.parse('{"version":1,"width":1e999,"height":44,"spawnX":0,"spawnY":0,"solidRuns":[]}'))).toBeNull();
  });

  it('decodifica un link ostile in un livello sicuro e rifiuta i link spazzatura', async () => {
    const json = baseLevelJSON() as unknown as Record<string, unknown>;
    json.loops = [{ centerTx: 40, bottomFloorTy: 26, radiusTiles: 999_999 }];
    const decoded = await decodeLevelFromShareCode(toShareCode(json));
    expect(decoded).not.toBeNull();
    expect(decoded!.loops[0].radiusTiles).toBe(LEVEL_LIMITS.loopRadius[1]);

    expect(await decodeLevelFromShareCode('j:non-è-un-livello')).toBeNull();
    expect(await decodeLevelFromShareCode(toShareCode({ version: 1 }))).toBeNull();
  });
});

describe('Restringere la mappa nell’editor', () => {
  it('toglie gli oggetti oltre il bordo e, senza boss, rende visibile il cartello', () => {
    const level = buildStage('act1');
    const oldWidthPx = level.terrain.pixelWidth;
    expect(level.objects.boss).not.toBeNull();

    const report: ResizeReport = { removed: 0, bossRemoved: false };
    const shrunk = resizeLevelWidth(level, 180, report);
    const limit = 180 * TILE_SIZE;
    expect(oldWidthPx).toBeGreaterThan(limit);

    const json = serializeLevel(shrunk);
    const xs = [
      ...json.rings.map((o) => o.x),
      ...json.springs.map((o) => o.x),
      ...json.monitors.map((o) => o.x),
      ...json.checkpoints.map((o) => o.x),
      ...json.enemies.map((o) => o.startX),
      ...json.scenery.map((o) => o.x),
    ];
    expect(xs.every((x) => x < limit)).toBe(true);
    expect(report.removed).toBeGreaterThan(0);
    expect(report.bossRemoved).toBe(true);
    expect(shrunk.objects.boss).toBeNull();
    expect(shrunk.objects.signpost).not.toBeNull();
    expect(shrunk.objects.signpost!.hidden ?? false).toBe(false);
    expect(shrunk.objects.signpost!.x).toBeLessThan(limit);
  });
});

describe('Reset di boss e giocatore', () => {
  it('resetBoss riporta il boss allo stato di inizio livello', () => {
    for (const id of ['act1', 'foundry2', 'glacier', 'neon2'] as const) {
      const fresh = buildStage(id).objects.boss!;
      resetBoss(fresh);
      const boss = buildStage(id).objects.boss!;
      Object.assign(boss, {
        x: boss.x + 300,
        y: boss.y - 50,
        hp: 1,
        phase: 2,
        state: 'dying',
        enraged: true,
        facing: 1,
        hurtTimer: 9,
        attackTimer: 40,
        diveTimer: 12,
        defeatTimer: 30,
        hammerState: 'stuck',
      });
      if (isZoneBossKind(boss.kind)) Object.assign(boss, { zState: 'fake', zTimer: 77, zCount: 3, vx: 3, vy: -2 });
      resetBoss(boss);
      expect(boss, id).toEqual(fresh);
      expect(boss.state).toBe('sleeping');
      expect(boss.hp).toBe(boss.maxHp);
    }
  });

  it('Player.reset riporta ogni campo come un giocatore nuovo', () => {
    const fresh = new Player(100, 200, 'knuckles');
    const p = new Player(100, 200, 'knuckles');
    const rec = p as unknown as Record<string, unknown>;
    for (const key of Object.keys(rec)) {
      const v = rec[key];
      if (typeof v === 'number') rec[key] = v + 7;
      else if (typeof v === 'boolean') rec[key] = !v;
      else if (Array.isArray(v)) v.push({});
      else if (v === null) rec[key] = { vx: 1, vy: 1 };
    }
    p.reset(100, 200, true);
    const keep = new Set(['character', 'dropDashEnabled', 'peelOutEnabled']);
    for (const key of Object.keys(rec)) {
      if (keep.has(key)) continue;
      expect(rec[key], key).toEqual((fresh as unknown as Record<string, unknown>)[key]);
    }
  });
});

describe('Salto coyote uguale al salto da terra', () => {
  function runOffLedge(character: 'sonic' | 'knuckles'): { p: Player; t: TerrainMap } {
    const t = new TerrainMap(80, 40);
    for (let tx = 0; tx <= 20; tx++) {
      t.setTile(tx, 26, TILE.GRASS_FLAT, 'solid');
      for (let ty = 27; ty < 40; ty++) t.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
    }
    const p = new Player(19 * TILE_SIZE, 26 * TILE_SIZE - PHYS.STAND_HEIGHT_RADIUS, character);
    p.grounded = true;
    p.gsp = 5.0;
    for (let i = 0; i < 30 && p.grounded; i++) p.step({ ...NO_INPUT, right: true }, t);
    expect(p.grounded).toBe(false);
    expect(p.coyoteTimer).toBeGreaterThan(0);
    return { p, t };
  }

  it('Knuckles salta con la sua spinta anche nel salto coyote', () => {
    const { p, t } = runOffLedge('knuckles');
    p.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true }, t);
    expect(p.jumping).toBe(true);
    expect(p.ysp).toBeCloseTo(-PHYS.JMP_KNUCKLES, 5);
  });

  it('dalle sabbie mobili il salto coyote perde spinta come quello da terra', () => {
    const { p, t } = runOffLedge('sonic');
    p.quicksandTimer = 5;
    p.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true }, t);
    expect(p.jumping).toBe(true);
    expect(p.ysp).toBeCloseTo(-PHYS.JMP * PHYS.QUICKSAND_JMP_FACTOR, 5);
  });
});

type ObjectUpdateState = Parameters<LevelObjects['update']>[2];

describe('Spine accanto a un muro', () => {
  // Pavimento alla riga 26, muro pieno fino alla riga 20 sulle colonne 0–20, spina a 12 px dal muro
  // (la sua base tocca il muro, come nei fossi stretti).
  const WALL_RIGHT = 21 * TILE_SIZE;
  const FLOOR_Y = 26 * TILE_SIZE;
  function setup(): { t: TerrainMap; objs: LevelObjects; state: ObjectUpdateState } {
    const t = new TerrainMap(60, 40);
    for (let tx = 0; tx < 60; tx++) {
      for (let ty = 26; ty < 40; ty++) t.setTile(tx, ty, ty === 26 ? TILE.GRASS_FLAT : TILE.DIRT_FULL, 'solid');
    }
    for (let tx = 0; tx <= 20; tx++) for (let ty = 20; ty < 26; ty++) t.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
    const objs = new LevelObjects();
    objs.spikes.push({ x: WALL_RIGHT + 12, y: FLOOR_Y });
    const state: ObjectUpdateState = { score: 0, rings: 10, lives: 3, respawnX: 0, respawnY: 0, actClear: false };
    return { t, objs, state };
  }

  it('chi è già stato colpito atterra sulle punte (come nell\'originale) e non entra nel muro', () => {
    for (const xsp of [-2, -1, 0, 1, 2]) {
      const { t, objs, state } = setup();
      const p = new Player(WALL_RIGHT + 12, 0, 'sonic');
      // Piedi 8 px sopra le punte.
      p.y = FLOOR_Y - 32 - p.heightRadius - 8;
      p.hurt = true;
      p.xsp = xsp;
      p.ysp = 1;
      let landedOnTips = false;
      for (let f = 0; f < 90; f++) {
        p.step(NO_INPUT, t);
        objs.update(p, t, state);
        if (p.grounded && p.y + p.heightRadius === FLOOR_Y - 32) landedOnTips = true;
        expect(p.x, `xsp ${xsp}, frame ${f}`).toBeGreaterThanOrEqual(WALL_RIGHT);
        expect(p.y + p.heightRadius, `xsp ${xsp}, frame ${f}`).toBeLessThanOrEqual(FLOOR_Y);
      }
      expect(landedOnTips, `xsp ${xsp}`).toBe(true);
      expect(p.hurt).toBe(false);
      expect(p.invulnTimer).toBeGreaterThan(0);
    }
  });

  it('chi finisce dentro la spina dal lato del muro viene spinto dall\'altra parte, non nel terreno', () => {
    const { t, objs, state } = setup();
    // Eroe a terra fra il muro e la spina (per esempio dopo una caduta velocissima).
    const p = new Player(WALL_RIGHT + 9, FLOOR_Y - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    p.grounded = true;
    p.invulnTimer = 60;
    p.step(NO_INPUT, t);
    objs.update(p, t, state);
    expect(p.x).toBe(WALL_RIGHT + 12 + 14 + p.widthRadius);
    for (let f = 0; f < 60; f++) {
      p.step(NO_INPUT, t);
      objs.update(p, t, state);
    }
    expect(p.y + p.heightRadius).toBe(FLOOR_Y);
    expect(p.dead).toBe(false);
  });

  it('lontano dai muri la spinta laterale resta quella di sempre', () => {
    const { t, objs, state } = setup();
    const sx = WALL_RIGHT + 12;
    objs.spikes[0].x = sx + 200;
    const p = new Player(sx + 200 - 10, FLOOR_Y - PHYS.STAND_HEIGHT_RADIUS, 'sonic');
    p.grounded = true;
    p.invulnTimer = 60;
    p.step(NO_INPUT, t);
    objs.update(p, t, state);
    expect(p.x).toBe(sx + 200 - 14 - p.widthRadius);
  });
});
