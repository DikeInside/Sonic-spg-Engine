import { afterEach, describe, expect, it, vi } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { TILE } from '../src/engine/tiles';
import { BIOME_IDS } from '../src/game/biome';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { createBlankCustomLevel } from '../src/game/levelSerializer';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { PLUGIN_PROJECTILE_SKINS, clearCustomPlugins, getBadnikPlugin, pluginConfigDefaults } from '../src/game/plugins';
import type { BadnikInstance, BadnikPlugin, BadnikPluginContext, PluginProjectile } from '../src/game/plugins';
import {
  ICICLE_HALF,
  ISLAND_ART_DEPTH,
  ICICLE_WARN,
  LURKER_WARN,
  SENTRY_CHARGE,
  SENTRY_WAKE,
  SHARD_LIFE,
  SKIMMER_WARN,
  SPIDER_ALERT,
  SPIDER_DAZE,
  STROBE_CHARGE,
  ZONE_BADNIK_PLUGINS,
  duneLurkerPlugin,
  glyphSentryPlugin,
  gravMinePlugin,
  hangPointAbove,
  icicleDropPlugin,
  mineSafeEnd,
  skimmerPlugin,
  slagRollerPlugin,
  strobeDronePlugin,
  threadSpiderPlugin,
} from '../src/game/zoneBadniks';
import type {
  DuneLurkerData,
  GlyphSentryData,
  GravMineData,
  IcicleDropData,
  SkimmerData,
  SlagRollerData,
  StrobeDroneData,
  ThreadSpiderData,
} from '../src/game/zoneBadniks';
import { ZONE_BADNIK_SPRITES } from '../src/gfx/zoneBadnikArt';
import { spriteProblems } from '../src/gfx/pixelSprite';

/** Pavimento del livello vuoto: riga di tile 26. */
const FLOOR_Y = 26 * TILE_SIZE;

interface Harness {
  level: LevelData;
  player: Player;
  shots: PluginProjectile[];
  ctx: BadnikPluginContext;
}

function harness(px = 5000, py = FLOOR_Y - 20): Harness {
  const level = createBlankCustomLevel();
  const player = new Player(px, py, 'sonic');
  const shots: PluginProjectile[] = [];
  const ctx: BadnikPluginContext = {
    player,
    terrain: level.terrain,
    tick: 0,
    damagePlayer: vi.fn(),
    awardScore: vi.fn(),
    spawnProjectile: (p) => shots.push(p),
  };
  return { level, player, shots, ctx };
}

function make(plugin: BadnikPlugin, x: number, y: number, config: Record<string, number> = {}): BadnikInstance {
  return plugin.create(x, y, { ...pluginConfigDefaults(plugin.config), ...config });
}

function run(plugin: BadnikPlugin, e: BadnikInstance, h: Harness, frames: number, each?: () => void): void {
  for (let i = 0; i < frames; i++) {
    h.ctx.tick++;
    plugin.step(e, h.ctx);
    each?.();
  }
}

/** Isola attraversabile dal basso (spessa 8 px) sulla riga `ty`, dalle colonne tx0 a tx1. */
function island(level: LevelData, ty: number, tx0: number, tx1: number): void {
  for (let tx = tx0; tx <= tx1; tx++) level.terrain.setTile(tx, ty, TILE.PLATFORM_GRASS, 'solid');
}

/** Soffitto di tile pieni sulla riga `ty`, dalle colonne tx0 a tx1. */
function ceiling(level: LevelData, ty: number, tx0: number, tx1: number): void {
  for (let tx = tx0; tx <= tx1; tx++) level.terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
}

describe('Nemici di zona: dati e registrazione', () => {
  afterEach(() => clearCustomPlugins());

  it('gli sprite hanno righe uguali e ogni carattere ha un colore', () => {
    for (const s of ZONE_BADNIK_SPRITES) {
      expect(spriteProblems(s.rows, s.palette), s.name).toEqual([]);
      expect(s.rows.length, s.name).toBeLessThanOrEqual(24);
      expect(s.rows[0].length, s.name).toBeLessThanOrEqual(28);
    }
  });

  it('sono otto, uno per bioma, con parametri validi', () => {
    expect(ZONE_BADNIK_PLUGINS.length).toBe(8);
    expect(ZONE_BADNIK_PLUGINS.map((p) => p.biome).sort()).toEqual([...BIOME_IDS].sort());
    for (const p of ZONE_BADNIK_PLUGINS) {
      expect(p.kind).toMatch(/^[a-z0-9_-]{2,40}$/);
      expect(p.label.length, p.kind).toBeLessThanOrEqual(14);
      expect(p.draw, p.kind).toBeTypeOf('function');
      expect(p.description?.length ?? 0, p.kind).toBeGreaterThan(40);
      expect(p.config?.length, p.kind).toBe(3);
      for (const f of p.config ?? []) {
        expect(f.default, `${p.kind}.${f.key}`).toBeGreaterThanOrEqual(f.min);
        expect(f.default, `${p.kind}.${f.key}`).toBeLessThanOrEqual(f.max);
      }
      const e = make(p, 400, 300);
      expect(Number.isFinite(e.x) && Number.isFinite(e.y) && e.alive, p.kind).toBe(true);
    }
  });

  it('i valori fuori dai limiti nella config vengono riportati nei limiti', () => {
    const e = make(skimmerPlugin, 400, 300, { patrol: 9999, dive: -5, speed: Number.NaN });
    const d = e.data as unknown as SkimmerData;
    expect(d.patrol).toBe(192);
    expect(d.dive).toBe(32);
    expect(d.speed).toBe(1);
  });

  it('si registrano con i plugin del gioco e usano solo colpi con aspetto noto', () => {
    clearCustomPlugins();
    registerBuiltinPlugins();
    for (const p of ZONE_BADNIK_PLUGINS) expect(getBadnikPlugin(p.kind), p.kind).toBe(p);
    expect(PLUGIN_PROJECTILE_SKINS).toEqual(expect.arrayContaining(['glyph', 'laser', 'shard']));
  });
});

describe('Gabbiadrone (Emerald)', () => {
  it('avvisa e poi picchia sull\'eroe che passa sotto, quindi torna su', () => {
    const h = harness(800, FLOOR_Y - 20);
    const e = make(skimmerPlugin, 800, FLOOR_Y - 120);
    const d = e.data as unknown as SkimmerData;
    let frames = 0;
    while (d.state !== 'warn' && frames < 120) {
      run(skimmerPlugin, e, h, 1);
      frames++;
    }
    expect(d.state).toBe('warn');
    const y0 = e.y;
    run(skimmerPlugin, e, h, SKIMMER_WARN - 1);
    expect(d.state).toBe('warn');
    expect(e.y).toBe(y0);
    let maxY = e.y;
    run(skimmerPlugin, e, h, 70, () => (maxY = Math.max(maxY, e.y)));
    expect(maxY - y0).toBeGreaterThan(70);
    expect(maxY - y0).toBeLessThanOrEqual(80.5);
    expect(d.state).toBe('patrol');
    expect(d.cooldown).toBeGreaterThan(0);
  });

  it('non picchia se l\'eroe è lontano o sopra di lui', () => {
    const far = harness(2000, FLOOR_Y - 20);
    const e = make(skimmerPlugin, 800, FLOOR_Y - 120);
    run(skimmerPlugin, e, far, 300);
    expect((e.data as unknown as SkimmerData).state).toBe('patrol');
    const above = harness(800, FLOOR_Y - 200);
    const e2 = make(skimmerPlugin, 800, FLOOR_Y - 120);
    run(skimmerPlugin, e2, above, 300);
    expect((e2.data as unknown as SkimmerData).state).toBe('patrol');
  });

  it('in picchiata non entra nel terreno', () => {
    const h = harness(800, FLOOR_Y - 20);
    const e = make(skimmerPlugin, 800, FLOOR_Y - 60, { dive: 160 });
    let maxY = e.y;
    run(skimmerPlugin, e, h, 200, () => (maxY = Math.max(maxY, e.y)));
    expect(maxY).toBeLessThanOrEqual(FLOOR_Y - 7);
  });
});

describe('Sentinella runica (Ruins)', () => {
  it('dorme finché l\'eroe è lontano, poi si sveglia e spara verso di lui', () => {
    const h = harness(1200, FLOOR_Y - 20);
    const e = make(glyphSentryPlugin, 800, FLOOR_Y - 11);
    const d = e.data as unknown as GlyphSentryData;
    run(glyphSentryPlugin, e, h, 120);
    expect(d.state).toBe('sleep');
    expect(h.shots).toEqual([]);
    h.player.x = 900;
    run(glyphSentryPlugin, e, h, 1);
    expect(d.state).toBe('wake');
    run(glyphSentryPlugin, e, h, SENTRY_WAKE + 20 + SENTRY_CHARGE + 2);
    expect(h.shots.length).toBe(1);
    expect(h.shots[0]).toMatchObject({ skin: 'glyph' });
    expect(h.shots[0].vx).toBeGreaterThan(0);
    expect(h.shots[0].gravity).toBeUndefined();
  });

  it('con lo schema ad arco tira colpi che salgono e ricadono; si riaddormenta se l\'eroe se ne va', () => {
    const h = harness(700, FLOOR_Y - 20);
    const e = make(glyphSentryPlugin, 800, FLOOR_Y - 11, { mode: 1 });
    run(glyphSentryPlugin, e, h, 120);
    expect(h.shots.length).toBeGreaterThan(0);
    expect(h.shots[0].vy).toBeLessThan(0);
    expect(h.shots[0].gravity).toBeGreaterThan(0);
    expect(h.shots[0].vx).toBeLessThan(0);
    h.player.x = 3000;
    run(glyphSentryPlugin, e, h, 140);
    expect((e.data as unknown as GlyphSentryData).state).toBe('sleep');
  });

  it('lo schema misto alterna colpi dritti e ad arco', () => {
    const h = harness(900, FLOOR_Y - 20);
    const e = make(glyphSentryPlugin, 800, FLOOR_Y - 11, { mode: 2, every: 60 });
    run(glyphSentryPlugin, e, h, 260);
    expect(h.shots.length).toBeGreaterThanOrEqual(3);
    expect(h.shots[0].gravity).toBeUndefined();
    expect(h.shots[1].gravity).toBeGreaterThan(0);
    expect(h.shots[2].gravity).toBeUndefined();
  });
});

describe('Rotolascorie (Foundry)', () => {
  it('rotola sul pavimento e si alterna fra rovente (corazzato) e freddo', () => {
    const h = harness();
    const e = make(slagRollerPlugin, 800, FLOOR_Y - 9);
    expect(e.armored).toBe(true);
    run(slagRollerPlugin, e, h, 60);
    expect(e.y).toBe(FLOOR_Y - 9);
    expect(e.x).toBeLessThan(800 - 50);
    run(slagRollerPlugin, e, h, 70);
    expect(e.armored).toBe(false);
    run(slagRollerPlugin, e, h, 110);
    expect(e.armored).toBe(true);
  });

  it('gira contro un muro', () => {
    const h = harness();
    for (let ty = 22; ty <= 25; ty++) h.level.terrain.setTile(45, ty, TILE.DIRT_FULL, 'solid');
    const e = make(slagRollerPlugin, 800, FLOOR_Y - 9, { patrol: 640 });
    let minX = e.x;
    run(slagRollerPlugin, e, h, 200, () => (minX = Math.min(minX, e.x)));
    expect(minX).toBeGreaterThanOrEqual(46 * TILE_SIZE + 9 - 2);
    expect((e.data as unknown as SlagRollerData).facing).toBe(1);
  });

  it('ai bordi gira sempre e non cade', () => {
    const h = harness();
    for (let tx = 40; tx <= 44; tx++) for (let ty = 26; ty < h.level.terrain.height; ty++) h.level.terrain.setTile(tx, ty, TILE.EMPTY, 'solid');
    const e = make(slagRollerPlugin, 800, FLOOR_Y - 9, { patrol: 640 });
    let minX = e.x;
    run(slagRollerPlugin, e, h, 300, () => (minX = Math.min(minX, e.x)));
    expect(e.y).toBe(FLOOR_Y - 9);
    expect(minX).toBeGreaterThan(44 * TILE_SIZE);
  });

  it('resta nella sua zona di pattuglia anche su un pavimento senza fine', () => {
    const h = harness();
    const e = make(slagRollerPlugin, 800, FLOOR_Y - 9, { patrol: 128, speed: 200 });
    let minX = e.x;
    let maxX = e.x;
    run(slagRollerPlugin, e, h, 2000, () => {
      minX = Math.min(minX, e.x);
      maxX = Math.max(maxX, e.x);
    });
    expect(minX).toBeGreaterThanOrEqual(800 - 64 - 4);
    expect(maxX).toBeLessThanOrEqual(800 + 64 + 4);
    expect(maxX - minX).toBeGreaterThan(100);
  });
});

describe('Stalattibot (Ice)', () => {
  it('messo subito sotto il soffitto ci si aggancia, avvisa, cade, si frantuma e ricresce', () => {
    const h = harness(800, FLOOR_Y - 20);
    ceiling(h.level, 15, 46, 54);
    // Centro della tile subito sotto il soffitto: dove l'editor mette un nemico «in aria».
    const e = make(icicleDropPlugin, 800, 16 * TILE_SIZE + 8);
    const d = e.data as unknown as IcicleDropData;
    run(icicleDropPlugin, e, h, 1);
    expect(d.anchorY).toBe(16 * TILE_SIZE + 8);
    expect(e.y).toBe(d.anchorY);
    run(icicleDropPlugin, e, h, 1);
    expect(d.state).toBe('warn');
    run(icicleDropPlugin, e, h, ICICLE_WARN);
    expect(d.state).toBe('fall');
    run(icicleDropPlugin, e, h, 60);
    expect(d.state).toBe('regrow');
    expect(e.intangible).toBe(true);
    expect(h.shots.length).toBe(4);
    expect(h.shots.every((s) => s.skin === 'shard')).toBe(true);
    expect(h.shots.filter((s) => s.vx < 0).length).toBe(2);
    // Schegge corte: si rompono a terra e non vanno oltre pochi passi.
    for (const s of h.shots) {
      expect(s.breakOnFloor).toBe(true);
      expect(s.life).toBe(SHARD_LIFE);
      expect(Math.abs(s.vx) * SHARD_LIFE).toBeLessThanOrEqual(26);
    }
    run(icicleDropPlugin, e, h, 200);
    expect(d.state).not.toBe('regrow');
    expect(e.intangible).toBe(false);
  });

  it('messo subito sotto un\'isola attraversabile si aggancia al suo fondo e cade quando gli passi sotto', () => {
    const h = harness(800, FLOOR_Y - 20);
    island(h.level, 15, 46, 54);
    // Il fondo disegnato dell'isola è 27 px sotto la cima della sua riga (la collisione solo 8)
    const bottom = 15 * TILE_SIZE + ISLAND_ART_DEPTH;
    const e = make(icicleDropPlugin, 800, 16 * TILE_SIZE + 8);
    const d = e.data as unknown as IcicleDropData;
    run(icicleDropPlugin, e, h, 1);
    expect(d.anchorY).toBe(bottom + ICICLE_HALF);
    expect(e.y).toBe(d.anchorY);
    run(icicleDropPlugin, e, h, 1 + ICICLE_WARN);
    expect(d.state).toBe('fall');
  });

  it('lontano dal soffitto resta dove l\'editor lo mostra', () => {
    const h = harness(5000, FLOOR_Y - 20);
    ceiling(h.level, 15, 46, 54);
    const e = make(icicleDropPlugin, 800, 300);
    run(icicleDropPlugin, e, h, 5);
    expect(e.y).toBe(300);
    expect((e.data as unknown as IcicleDropData).anchorY).toBe(300);
  });

  it('senza schegge non spara; con ricrescita 0 non torna più', () => {
    const h = harness(800, FLOOR_Y - 20);
    ceiling(h.level, 15, 46, 54);
    const e = make(icicleDropPlugin, 800, 16 * TILE_SIZE + 8, { shards: 0, regrow: 0 });
    run(icicleDropPlugin, e, h, 1000);
    expect(h.shots).toEqual([]);
    expect((e.data as unknown as IcicleDropData).state).toBe('regrow');
    expect(e.intangible).toBe(true);
  });

  it('non cade se l\'eroe passa lontano dalla sua verticale', () => {
    const h = harness(800 + 80, FLOOR_Y - 20);
    ceiling(h.level, 15, 46, 54);
    const e = make(icicleDropPlugin, 800, 300);
    run(icicleDropPlugin, e, h, 200);
    expect((e.data as unknown as IcicleDropData).state).toBe('hang');
  });
});

describe('Ragnobot (Jungle)', () => {
  it('il punto in cui è messo è il più alto; il filo arriva al soffitto e non attraversa il pavimento', () => {
    const h = harness();
    ceiling(h.level, 15, 46, 54);
    const e = make(threadSpiderPlugin, 800, 300, { length: 400 });
    const d = e.data as unknown as ThreadSpiderData;
    let minY = Infinity;
    let maxY = -Infinity;
    run(threadSpiderPlugin, e, h, 600, () => {
      minY = Math.min(minY, e.y);
      maxY = Math.max(maxY, e.y);
    });
    expect(d.anchorY).toBe(16 * TILE_SIZE);
    expect(minY).toBe(300);
    expect(maxY).toBe(FLOOR_Y - 10);
  });

  it('sotto un\'isola attraversabile il filo arriva al fondo dell\'isola', () => {
    const h = harness();
    island(h.level, 15, 46, 54);
    const e = make(threadSpiderPlugin, 800, 300, { length: 400 });
    const d = e.data as unknown as ThreadSpiderData;
    let minY = Infinity;
    run(threadSpiderPlugin, e, h, 600, () => (minY = Math.min(minY, e.y)));
    expect(d.anchorY).toBe(15 * TILE_SIZE + ISLAND_ART_DEPTH);
    expect(minY).toBe(300);
  });

  it('fra un soffitto e un\'isola si appende al più vicino', () => {
    const h = harness();
    const t = h.level.terrain;
    island(h.level, 15, 46, 54);
    ceiling(h.level, 10, 46, 54);
    expect(hangPointAbove(t, 800, 300)).toBe(15 * TILE_SIZE + ISLAND_ART_DEPTH);
    const g = harness();
    ceiling(g.level, 15, 46, 54);
    island(g.level, 10, 46, 54);
    expect(hangPointAbove(g.level.terrain, 800, 300)).toBe(16 * TILE_SIZE);
    // Un'isola oltre la portata non conta
    const far = harness();
    island(far.level, 5, 46, 54);
    expect(hangPointAbove(far.level.terrain, 800, 300, 160)).toBeNull();
  });

  it('senza soffitto e con il filo corto sale e scende dal punto in cui è messo', () => {
    const h = harness();
    const e = make(threadSpiderPlugin, 800, 300, { length: 96 });
    let minY = Infinity;
    let maxY = -Infinity;
    run(threadSpiderPlugin, e, h, 600, () => {
      minY = Math.min(minY, e.y);
      maxY = Math.max(maxY, e.y);
    });
    expect(minY).toBe(300);
    expect(maxY).toBe(396);
  });

  it('si lascia cadere se l\'eroe gli passa sotto mentre scende, poi resta stordito', () => {
    const h = harness(800, FLOOR_Y - 20);
    ceiling(h.level, 15, 46, 54);
    const e = make(threadSpiderPlugin, 800, 300);
    const d = e.data as unknown as ThreadSpiderData;
    run(threadSpiderPlugin, e, h, 2);
    expect(d.state).toBe('alert');
    run(threadSpiderPlugin, e, h, SPIDER_ALERT - 1);
    expect(d.state).toBe('alert');
    run(threadSpiderPlugin, e, h, 1);
    expect(d.state).toBe('drop');
    const y0 = e.y;
    run(threadSpiderPlugin, e, h, 1);
    expect(e.y - y0).toBeGreaterThan(2.5);
    run(threadSpiderPlugin, e, h, 80);
    expect(['dazed', 'pauseBottom']).toContain(d.state);
    let dazed = 0;
    const e2 = make(threadSpiderPlugin, 800, 300);
    const h2 = harness(800, FLOOR_Y - 20);
    const d2 = e2.data as unknown as ThreadSpiderData;
    run(threadSpiderPlugin, e2, h2, 200, () => {
      if (d2.state === 'dazed') dazed++;
    });
    expect(dazed).toBe(SPIDER_DAZE);
  });

  it('mentre risale non attacca: è il momento di passare', () => {
    const h = harness(5000, FLOOR_Y - 20);
    const e = make(threadSpiderPlugin, 800, 300, { length: 160, pause: 0 });
    const d = e.data as unknown as ThreadSpiderData;
    // Lo porta in fondo e lo fa ripartire verso l'alto.
    let frames = 0;
    while (d.state !== 'up' && frames < 400) {
      run(threadSpiderPlugin, e, h, 1);
      frames++;
    }
    expect(d.state).toBe('up');
    h.player.x = 800;
    let sawAlert = false;
    while (d.state === 'up' && frames < 800) {
      run(threadSpiderPlugin, e, h, 1, () => {
        if (d.state === 'alert') sawAlert = true;
      });
      frames++;
    }
    expect(sawAlert).toBe(false);
    expect(d.state).toBe('pauseTop');
  });
});

describe('Squalo delle dune (Desert)', () => {
  it('sottoterra non si tocca, segue l\'eroe e salta fuori quando è vicino', () => {
    const h = harness(900, FLOOR_Y - 20);
    const e = make(duneLurkerPlugin, 800, FLOOR_Y - 12);
    const d = e.data as unknown as DuneLurkerData;
    expect(e.intangible).toBe(true);
    let frames = 0;
    while (d.state === 'buried' && frames < 200) {
      run(duneLurkerPlugin, e, h, 1);
      frames++;
    }
    expect(d.state).toBe('warn');
    expect(e.intangible).toBe(true);
    expect(Math.abs(h.player.x - e.x)).toBeLessThan(28);
    run(duneLurkerPlugin, e, h, LURKER_WARN);
    expect(d.state).toBe('leap');
    expect(e.intangible).toBe(false);
    let top = e.y;
    run(duneLurkerPlugin, e, h, 30, () => (top = Math.min(top, e.y)));
    expect(FLOOR_Y - 7 - top).toBeGreaterThan(55);
    run(duneLurkerPlugin, e, h, 60);
    expect(d.state).toBe('buried');
    expect(e.intangible).toBe(true);
    expect(d.groundY).toBe(FLOOR_Y);
  });

  it('non esce dalla sua zona di pattuglia', () => {
    const h = harness(1400, FLOOR_Y - 20);
    const e = make(duneLurkerPlugin, 800, FLOOR_Y - 12, { sniff: 320, patrol: 160 });
    let maxX = e.x;
    run(duneLurkerPlugin, e, h, 400, () => (maxX = Math.max(maxX, e.x)));
    expect(maxX).toBeLessThanOrEqual(880);
  });
});

describe('Strobodrone (Neon)', () => {
  it('carica e spara un laser dritto verso l\'eroe allineato', () => {
    const h = harness(700, 300);
    const e = make(strobeDronePlugin, 800, 300);
    const d = e.data as unknown as StrobeDroneData;
    let charged = 0;
    run(strobeDronePlugin, e, h, 120, () => {
      if (d.state === 'charge') charged++;
    });
    expect(h.shots.length).toBe(1);
    expect(h.shots[0]).toMatchObject({ skin: 'laser', vy: 0, vx: -5 });
    expect(charged).toBeGreaterThanOrEqual(STROBE_CHARGE - 1);
  });

  it('se l\'eroe è alle spalle prima si gira, e non spara a chi sta più in alto', () => {
    const h = harness(950, 300);
    const e = make(strobeDronePlugin, 800, 300);
    const d = e.data as unknown as StrobeDroneData;
    d.facing = -1;
    d.cooldown = 0;
    d.patrol = 0;
    run(strobeDronePlugin, e, h, 1);
    expect(d.state).toBe('turn');
    const high = harness(700, 200);
    const e2 = make(strobeDronePlugin, 800, 300);
    run(strobeDronePlugin, e2, high, 300);
    expect(high.shots).toEqual([]);
  });
});

describe('Gravimina (Fortress)', () => {
  it('va verso l\'eroe senza superare il guinzaglio e tira fuori le punte a tempo', () => {
    const h = harness(1000, 300);
    const e = make(gravMinePlugin, 800, 300);
    const d = e.data as unknown as GravMineData;
    expect(e.armored ?? false).toBe(false);
    let maxDist = 0;
    let sawWarn = false;
    run(gravMinePlugin, e, h, mineSafeEnd(d) + 10, () => {
      maxDist = Math.max(maxDist, Math.hypot(e.x - 800, e.y - 300));
      if (d.warn) sawWarn = true;
    });
    expect(e.x).toBeGreaterThan(820);
    expect(sawWarn).toBe(true);
    expect(e.armored).toBe(true);
    run(gravMinePlugin, e, h, 400, () => (maxDist = Math.max(maxDist, Math.hypot(e.x - 800, e.y - 300))));
    expect(maxDist).toBeLessThanOrEqual(128 + 0.001);
  });

  it('se l\'eroe si allontana torna alla base', () => {
    const h = harness(1000, 300);
    const e = make(gravMinePlugin, 800, 300);
    run(gravMinePlugin, e, h, 200);
    h.player.x = 2500;
    run(gravMinePlugin, e, h, 900);
    expect(Math.hypot(e.x - 800, e.y - 300)).toBeLessThan(24);
  });
});

describe('Nemici di zona dentro il gioco', () => {
  afterEach(() => clearCustomPlugins());

  const state = () => ({ score: 0, rings: 5, lives: 3, respawnX: 0, respawnY: 0, actClear: false });

  it('rovente ferisce anche chi salta; freddo si abbatte saltandoci sopra', () => {
    registerBuiltinPlugins();
    const level = createBlankCustomLevel();
    const obj = level.objects.addPluginBadnik('slag-roller', 800, FLOOR_Y - 9);
    const player = new Player(800, FLOOR_Y - 12, 'sonic');
    player.jumping = true;
    const st = state();
    level.objects.update(player, level.terrain, st);
    expect(obj.inst?.armored).toBe(true);
    expect(obj.inst?.alive).toBe(true);
    expect(player.hurt).toBe(true);

    const level2 = createBlankCustomLevel();
    const obj2 = level2.objects.addPluginBadnik('slag-roller', 800, FLOOR_Y - 9);
    const p2 = new Player(800, FLOOR_Y - 12, 'sonic');
    p2.jumping = true;
    level2.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level2.terrain, state());
    (obj2.inst!.data as unknown as SlagRollerData).heat = 150;
    obj2.inst!.x = 800;
    const st2 = state();
    level2.objects.update(p2, level2.terrain, st2);
    expect(obj2.inst?.armored).toBe(false);
    expect(obj2.inst?.alive).toBe(false);
    expect(st2.score).toBeGreaterThan(0);
  });

  it('sepolto lo squalo non ferisce e non si abbatte, nemmeno da chi gli salta sopra in attacco', () => {
    registerBuiltinPlugins();
    const level = createBlankCustomLevel();
    const obj = level.objects.addPluginBadnik('dune-lurker', 800, FLOOR_Y - 12);
    const player = new Player(800, FLOOR_Y - 14, 'sonic');
    level.objects.update(player, level.terrain, state());
    expect(obj.inst?.alive).toBe(true);
    expect(player.hurt).toBe(false);
    const jumper = new Player(800, FLOOR_Y - 20, 'sonic');
    jumper.jumping = true;
    jumper.grounded = false;
    jumper.ysp = 3;
    const st = state();
    level.objects.update(jumper, level.terrain, st);
    expect(obj.inst?.alive).toBe(true);
    expect(jumper.hurt).toBe(false);
    expect(st.score).toBe(0);
  });

  it('l\'insta-shield allunga l\'attacco ma un corazzato ferisce solo a contatto', () => {
    registerBuiltinPlugins();
    const level = createBlankCustomLevel();
    const obj = level.objects.addPluginBadnik('slag-roller', 800, FLOOR_Y - 9);
    level.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level.terrain, state());
    const roller = obj.inst!;
    expect(roller.armored).toBe(true);
    // Fuori dal contatto (raggi 10 + 9) ma dentro i 12 px in più dell'insta-shield.
    const p = new Player(roller.x + 25, roller.y, 'sonic');
    p.jumping = true;
    p.grounded = false;
    p.instaShieldTimer = 10;
    roller.x = p.x - 25;
    (roller.data as unknown as SlagRollerData).heat = 0;
    level.objects.update(p, level.terrain, state());
    expect(p.hurt).toBe(false);
    expect(roller.alive).toBe(true);
  });

  it('con l\'invincibilità anche un corazzato si abbatte', () => {
    registerBuiltinPlugins();
    const level = createBlankCustomLevel();
    const obj = level.objects.addPluginBadnik('slag-roller', 800, FLOOR_Y - 9);
    level.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level.terrain, state());
    const roller = obj.inst!;
    (roller.data as unknown as SlagRollerData).heat = 0;
    const p = new Player(roller.x, roller.y - 4, 'sonic');
    p.invincibilityTimer = 300;
    const st = state();
    level.objects.update(p, level.terrain, st);
    expect(roller.armored).toBe(true);
    expect(roller.alive).toBe(false);
    expect(p.hurt).toBe(false);
    expect(st.score).toBeGreaterThan(0);
  });

  it('le sfere e le schegge che toccano terra si rompono invece di attraversarla', () => {
    registerBuiltinPlugins();
    const level = createBlankCustomLevel();
    const obj = level.objects.addPluginBadnik('icicle-drop', 800, 300);
    const player = new Player(5000, FLOOR_Y - 20, 'sonic');
    level.objects.update(player, level.terrain, state());
    // Una scheggia che cade sul pavimento sparisce appena lo tocca.
    const plugin = getBadnikPlugin('icicle-drop')!;
    const real = plugin.step;
    try {
      plugin.step = (_e, c) => c.spawnProjectile?.({ x: 700, y: FLOOR_Y - 10, vx: 0, vy: 3, gravity: 0.2, life: 60, skin: 'shard', breakOnFloor: true });
      level.objects.update(player, level.terrain, state());
    } finally {
      plugin.step = real;
    }
    expect(obj.inst?.alive).toBe(true);
    let left = level.objects.projectiles.length;
    for (let i = 0; i < 10 && left > 0; i++) {
      level.objects.update(player, level.terrain, state());
      left = level.objects.projectiles.length;
    }
    expect(left).toBe(0);
  });
});

describe('Disegno dei nemici di zona', () => {
  /** Contesto finto che registra i ritagli (gli sprite in Node non si disegnano). */
  function fakeCtx(): { ctx: CanvasRenderingContext2D; clips: number } {
    const rec = { clips: 0 };
    const noop = () => undefined;
    const ctx = new Proxy(
      {},
      {
        get: (_t, key) => (key === 'clip' ? () => rec.clips++ : noop),
        set: () => true,
      }
    ) as unknown as CanvasRenderingContext2D;
    return {
      ctx,
      get clips() {
        return rec.clips;
      },
    };
  }

  it('lo squalo in volo si vede tutto (nessun ritaglio al suolo), sepolto invece sì', () => {
    const e = make(duneLurkerPlugin, 800, FLOOR_Y - 12);
    const d = e.data as unknown as DuneLurkerData;
    d.started = true;
    d.state = 'leap';
    e.y = FLOOR_Y - 90;
    const a = fakeCtx();
    duneLurkerPlugin.draw!(a.ctx, e, 200, 60, 0);
    expect(a.clips).toBe(0);
    d.state = 'buried';
    e.y = FLOOR_Y + 1;
    const b = fakeCtx();
    duneLurkerPlugin.draw!(b.ctx, e, 200, 150, 0);
    expect(b.clips).toBe(1);
  });

  it('ogni nemico si disegna anche appena creato (anteprima dell\'editor) senza errori', () => {
    for (const p of ZONE_BADNIK_PLUGINS) {
      const e = make(p, 400, 300);
      expect(() => p.draw!(fakeCtx().ctx, e, 200, 120, 0), p.kind).not.toThrow();
    }
  });
});

describe("Nemici messi sospesi in aria (trascinati nell'editor)", () => {
  it('il Rotolascorie cade fino al pavimento e poi rotola', () => {
    const h = harness();
    const e = make(slagRollerPlugin, 800, FLOOR_Y - 120);
    run(slagRollerPlugin, e, h, 60);
    expect(e.y).toBe(FLOOR_Y - 9);
    const x0 = e.x;
    run(slagRollerPlugin, e, h, 20);
    expect(e.x).not.toBe(x0);
  });

  it('lo Squalo scende sotto la sabbia del primo pavimento sotto di lui', () => {
    const h = harness(5000, FLOOR_Y - 20);
    const e = make(duneLurkerPlugin, 800, FLOOR_Y - 150);
    run(duneLurkerPlugin, e, h, 1);
    const d = e.data as unknown as DuneLurkerData;
    expect(d.groundY).toBe(FLOOR_Y);
    expect(e.y).toBe(FLOOR_Y + 1);
  });

  it('il Ragnobot con il soffitto troppo vicino aggancia il filo al soffitto e scende di poco', () => {
    const h = harness(5000, FLOOR_Y - 20);
    ceiling(h.level, 15, 46, 54);
    const e = make(threadSpiderPlugin, 800, 16 * TILE_SIZE + 4);
    run(threadSpiderPlugin, e, h, 1);
    const d = e.data as unknown as ThreadSpiderData;
    expect(d.anchorY).toBe(16 * TILE_SIZE);
    expect(d.topY).toBe(16 * TILE_SIZE + 10);
  });
});
