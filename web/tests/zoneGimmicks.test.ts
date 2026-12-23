import { afterEach, describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { TILE } from '../src/engine/tiles';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { createBlankCustomLevel } from '../src/game/levelSerializer';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import type { PluginGimmickObj } from '../src/game/objects';
import { PLUGIN_SOUNDS, clearCustomPlugins, getGimmickPlugin, pluginConfigDefaults } from '../src/game/plugins';
import type { GimmickInstance, GimmickPlugin, GimmickPluginContext } from '../src/game/plugins';
import {
  HAMMOCK_BOUNCE,
  HOOP_COOLDOWN,
  HOOP_TURN,
  PISTON_CLEARANCE,
  PISTON_HISS,
  SKIFF_RETURN_DELAY,
  SKIFF_WOBBLE,
  ZONE_GIMMICK_PLUGINS,
  boostHoopPlugin,
  hoopAim,
  hoopTurningSoon,
  hoopLaunch,
  pistonTopY,
  steamPistonPlugin,
  sandSkiffPlugin,
  skiffTopY,
  vineHammockPlugin,
} from '../src/game/zoneGimmicks';
import type { BoostHoopData, SandSkiffData, SteamPistonData, VineHammockData } from '../src/game/zoneGimmicks';
import { spriteProblems } from '../src/gfx/pixelSprite';
import { ZONE_GIMMICK_SPRITES } from '../src/gfx/zoneGimmickArt';
import { selectionBounds as objectBox } from '../src/game/editorOps';

/** Pavimento del livello vuoto: riga di tile 26. */
const FLOOR_Y = 26 * TILE_SIZE;

const freshState = () => ({ score: 0, rings: 0, lives: 3, respawnX: 0, respawnY: 0, actClear: false });

/** Livello vuoto con un gimmick dei plugin del gioco. */
function levelWith(kind: string, x: number, y: number, config: Record<string, number> = {}): { level: LevelData; g: PluginGimmickObj } {
  registerBuiltinPlugins();
  const level = createBlankCustomLevel();
  const g = level.objects.addPluginGimmick(kind, x, y, config);
  return { level, g };
}

/** Eroe fermo con i piedi su `topY` (il test non simula la fisica dell'eroe). */
function standOn(player: Player, x: number, topY: number): void {
  player.x = x;
  player.landOnSolidObject(topY);
}

function ctxFor(player: Player, level: LevelData, sidekick?: Player): GimmickPluginContext {
  return { player, terrain: level.terrain, tick: 0, sidekick };
}

function make(plugin: GimmickPlugin, x: number, y: number, config: Record<string, number> = {}): GimmickInstance {
  return plugin.create(x, y, { ...pluginConfigDefaults(plugin.config), ...config });
}

afterEach(() => clearCustomPlugins());

describe('Gimmick di zona: dati e registrazione', () => {
  it('gli sprite hanno righe uguali e ogni carattere ha un colore', () => {
    for (const s of ZONE_GIMMICK_SPRITES) expect(spriteProblems(s.rows, s.palette), s.name).toEqual([]);
  });

  it('sono cinque, con biomi diversi, descrizioni e parametri validi', () => {
    expect(ZONE_GIMMICK_PLUGINS.length).toBe(5);
    expect(new Set(ZONE_GIMMICK_PLUGINS.map((p) => p.biome)).size).toBe(5);
    for (const p of ZONE_GIMMICK_PLUGINS) {
      expect(p.kind).toMatch(/^[a-z0-9_-]{2,40}$/);
      expect(p.label.length, p.kind).toBeLessThanOrEqual(14);
      expect(p.draw, p.kind).toBeTypeOf('function');
      expect(p.description?.length ?? 0, p.kind).toBeGreaterThan(40);
      // L'aquilone ha la rotta (6 tratti, come il tubo) e la velocità; gli altri da 3 a 4 parametri
      const knobs = (p.config ?? []).filter((f) => !/^d[xy][0-9]$/.test(f.key));
      expect(knobs.length, p.kind).toBeGreaterThanOrEqual(p.kind === 'sea-kite' ? 1 : 3);
      expect(knobs.length, p.kind).toBeLessThanOrEqual(4);
      for (const f of p.config ?? []) {
        expect(f.default, `${p.kind}.${f.key}`).toBeGreaterThanOrEqual(f.min);
        expect(f.default, `${p.kind}.${f.key}`).toBeLessThanOrEqual(f.max);
      }
    }
  });

  it('si registrano con i plugin del gioco e i valori fuori limite tornano nei limiti', () => {
    registerBuiltinPlugins();
    for (const p of ZONE_GIMMICK_PLUGINS) expect(getGimmickPlugin(p.kind), p.kind).toBe(p);
    const g = make(boostHoopPlugin, 0, 0, { angle: 999, speed: Number.NaN });
    expect((g.data as unknown as BoostHoopData).angle).toBe(315);
    expect((g.data as unknown as BoostHoopData).speed).toBe(10);
  });

  it('i suoni dei plugin sono effetti che il gioco conosce', () => {
    expect(PLUGIN_SOUNDS).toEqual(expect.arrayContaining(['spring', 'dash_pad', 'push']));
  });
});

describe('Pistone a vapore (Foundry)', () => {
  it('sbuffa, sale portando l\'eroe, resta su finché c\'è qualcuno e poi riscende', () => {
    const { level, g } = levelWith('steam-piston', 800, FLOOR_Y - 16, { rise: 96 });
    const player = new Player(800, FLOOR_Y - 60, 'sonic');
    level.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level.terrain, freshState());
    const rest = pistonTopY(g.inst!);
    // A riposo è una botola a filo del pavimento.
    expect(rest).toBe(FLOOR_Y);
    standOn(player, 805, rest);
    const d = g.inst!.data as unknown as SteamPistonData;
    let sounds = 0;
    for (let i = 0; i < PISTON_HISS + 2; i++) {
      level.objects.update(player, level.terrain, freshState());
      if (level.objects.events.includes('push')) sounds++;
    }
    expect(sounds).toBe(1);
    expect(d.state).toBe('up');
    for (let i = 0; i < 120; i++) level.objects.update(player, level.terrain, freshState());
    expect(d.state).toBe('top');
    expect(d.lift).toBe(96);
    expect(player.y + player.heightRadius).toBeCloseTo(rest - 96, 5);
    expect(player.x).toBe(805);
    // Finché l'eroe è sopra resta su.
    for (let i = 0; i < 200; i++) level.objects.update(player, level.terrain, freshState());
    expect(d.state).toBe('top');
    // L'eroe scende: dopo la sosta il pistone torna giù.
    player.x = 2000;
    for (let i = 0; i < 400; i++) level.objects.update(player, level.terrain, freshState());
    expect(d.state).toBe('rest');
    expect(d.lift).toBe(0);
  });

  it('lo fa partire anche Tails guidato dal secondo giocatore, non il Tails che segue da solo', () => {
    for (const p2 of [false, true]) {
      const g = make(steamPistonPlugin, 800, FLOOR_Y - 16, { rise: 96 });
      const level = createBlankCustomLevel();
      const hero = new Player(3000, FLOOR_Y - 19, 'sonic');
      const tails = new Player(800, 0, 'tails');
      tails.secondPlayer = p2;
      steamPistonPlugin.step(g, ctxFor(hero, level, tails));
      standOn(tails, 800, pistonTopY(g));
      for (let f = 0; f < PISTON_HISS + 5; f++) {
        steamPistonPlugin.step(g, ctxFor(hero, level, tails));
        standOn(tails, 800, pistonTopY(g));
      }
      expect((g.data as unknown as SteamPistonData).lift > 0, `secondo giocatore: ${p2}`).toBe(p2);
    }
  });

  it('si ferma sotto un soffitto lasciando spazio all\'eroe', () => {
    const { level, g } = levelWith('steam-piston', 800, FLOOR_Y - 16, { rise: 256 });
    // Soffitto 7 tile sopra il pavimento (112 px).
    for (let tx = 47; tx <= 53; tx++) level.terrain.setTile(tx, 19, TILE.DIRT_FULL, 'solid');
    const player = new Player(800, FLOOR_Y - 60, 'sonic');
    level.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level.terrain, freshState());
    standOn(player, 800, pistonTopY(g.inst!));
    for (let i = 0; i < 300; i++) level.objects.update(player, level.terrain, freshState());
    const d = g.inst!.data as unknown as SteamPistonData;
    expect(d.state).toBe('top');
    const ceilingBottom = 20 * TILE_SIZE;
    expect(pistonTopY(g.inst!) - ceilingBottom).toBeGreaterThanOrEqual(44);
    expect(d.lift).toBeLessThan(256);
  });

  it('chi salta via non viene trascinato', () => {
    const { level, g } = levelWith('steam-piston', 800, FLOOR_Y - 16);
    const player = new Player(800, FLOOR_Y - 60, 'sonic');
    level.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level.terrain, freshState());
    standOn(player, 800, pistonTopY(g.inst!));
    for (let i = 0; i < PISTON_HISS + 10; i++) level.objects.update(player, level.terrain, freshState());
    player.ysp = -6;
    player.grounded = false;
    player.y -= 20;
    const y0 = player.y;
    level.objects.update(player, level.terrain, freshState());
    expect(player.y).toBe(y0);
    expect(g.inst!.carrying).toBe(0);
  });

  it('con una sporgenza solo sopra il bordo si ferma prima di schiacciare chi sta sul bordo', () => {
    const { level, g } = levelWith('steam-piston', 800, FLOOR_Y - 16, { rise: 256 });
    // Sporgenza di un tile sopra il bordo destro (x 816–832), 7 tile sopra il pavimento.
    level.terrain.setTile(51, 19, TILE.DIRT_FULL, 'solid');
    const player = new Player(800, FLOOR_Y - 60, 'sonic');
    level.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level.terrain, freshState());
    standOn(player, 826, pistonTopY(g.inst!));
    for (let i = 0; i < 300; i++) level.objects.update(player, level.terrain, freshState());
    const d = g.inst!.data as unknown as SteamPistonData;
    expect(d.state).toBe('top');
    expect(player.x).toBe(826);
    // La testa dell'eroe resta sotto la sporgenza.
    expect(pistonTopY(g.inst!) - 20 * TILE_SIZE).toBeGreaterThanOrEqual(PISTON_CLEARANCE);
    expect(player.y - player.heightRadius).toBeGreaterThanOrEqual(20 * TILE_SIZE);
  });

  it('Tails da solo non lo fa partire; con l\'eroe viene portato su anche lui', () => {
    const { level, g } = levelWith('steam-piston', 800, FLOOR_Y - 16, { rise: 64 });
    const hero = new Player(5000, FLOOR_Y - 20, 'sonic');
    hero.grounded = true;
    const tails = new Player(800, FLOOR_Y - 60, 'tails');
    level.objects.update(hero, level.terrain, freshState(), undefined, tails);
    standOn(tails, 790, pistonTopY(g.inst!));
    for (let i = 0; i < 60; i++) level.objects.update(hero, level.terrain, freshState(), undefined, tails);
    const d = g.inst!.data as unknown as SteamPistonData;
    expect(d.state).toBe('rest');
    expect(g.inst!.carrying).toBe(1);
    standOn(hero, 810, pistonTopY(g.inst!));
    for (let i = 0; i < 120; i++) level.objects.update(hero, level.terrain, freshState(), undefined, tails);
    expect(d.lift).toBe(64);
    expect(tails.y + tails.heightRadius).toBeCloseTo(FLOOR_Y - 64, 5);
    expect(hero.y + hero.heightRadius).toBeCloseTo(FLOOR_Y - 64, 5);
    expect(tails.x).toBe(790);
  });

  it('con il piatto in alto chi corre a terra si ferma contro lo stelo, che è pieno (Milestone 8, punto 11)', () => {
    const { level, g } = levelWith('steam-piston', 800, FLOOR_Y - 16, { rise: 96 });
    level.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level.terrain, freshState());
    const d = g.inst!.data as unknown as SteamPistonData;
    d.state = 'top';
    d.lift = 96;
    d.t = 999;
    const p = new Player(760, FLOOR_Y - 19, 'sonic');
    p.grounded = true;
    p.gsp = 4;
    const run = { left: false, right: true, up: false, down: false, jumpHeld: false, jumpPressed: false };
    for (let f = 0; f < 40; f++) {
      p.step(run, level.terrain);
      level.objects.update(p, level.terrain, freshState());
    }
    expect(p.x).toBeLessThanOrEqual(800 - 6 - p.widthRadius + 0.01);
    expect(p.y + p.heightRadius).toBe(FLOOR_Y);
    expect(d.lift).toBe(96);
  });

  it('a riposo chi cammina sul piatto non viene riagganciato (resta a terra com\'era)', () => {
    const { level, g } = levelWith('steam-piston', 800, FLOOR_Y - 16);
    const player = new Player(800, FLOOR_Y - 60, 'sonic');
    level.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level.terrain, freshState());
    player.x = 800;
    player.y = FLOOR_Y - player.heightRadius;
    player.grounded = true;
    player.standingOnObject = false;
    player.peelOutCharging = true;
    level.objects.update(player, level.terrain, freshState());
    expect(g.inst!.carrying).toBe(1);
    expect(player.peelOutCharging).toBe(true);
  });
});

describe('Amaca di liane (Jungle)', () => {
  function fallOnto(p: Player, g: GimmickInstance): void {
    p.x = g.x + 3;
    p.y = g.y - 6 - p.heightRadius + 2;
    p.ysp = 3;
    p.grounded = false;
  }

  it('ogni rimbalzo di fila va più in alto, fino al numero di livelli', () => {
    const level = createBlankCustomLevel();
    const p = new Player(0, 0, 'sonic');
    const g = make(vineHammockPlugin, 800, FLOOR_Y - 16);
    const sounds: string[] = [];
    const ctx = { ...ctxFor(p, level), playSound: (s: string) => sounds.push(s) } as GimmickPluginContext;
    const got: number[] = [];
    for (let i = 0; i < 4; i++) {
      fallOnto(p, g);
      vineHammockPlugin.step(g, ctx);
      got.push(p.ysp);
      for (let k = 0; k < 10; k++) vineHammockPlugin.step(g, ctx);
    }
    expect(got).toEqual([-HAMMOCK_BOUNCE[0], -HAMMOCK_BOUNCE[1], -HAMMOCK_BOUNCE[2], -HAMMOCK_BOUNCE[2]]);
    expect(sounds).toEqual(['spring', 'spring', 'spring', 'spring']);
  });

  it('toccando terra altrove si riparte dal primo; con un livello solo è sempre uguale', () => {
    const level = createBlankCustomLevel();
    const p = new Player(0, 0, 'sonic');
    const g = make(vineHammockPlugin, 800, FLOOR_Y - 16, { power: 120 });
    const ctx = ctxFor(p, level);
    fallOnto(p, g);
    vineHammockPlugin.step(g, ctx);
    expect((g.data as unknown as VineHammockData).chain).toBe(1);
    p.x = 1200;
    p.grounded = true;
    p.ysp = 0;
    vineHammockPlugin.step(g, ctx);
    expect((g.data as unknown as VineHammockData).chain).toBe(0);
    fallOnto(p, g);
    vineHammockPlugin.step(g, ctx);
    expect(p.ysp).toBeCloseTo(-HAMMOCK_BOUNCE[0] * 1.2, 5);

    const one = make(vineHammockPlugin, 800, FLOOR_Y - 16, { levels: 1 });
    for (let i = 0; i < 3; i++) {
      fallOnto(p, one);
      vineHammockPlugin.step(one, ctx);
      expect(p.ysp).toBe(-HAMMOCK_BOUNCE[0]);
      for (let k = 0; k < 10; k++) vineHammockPlugin.step(one, ctx);
    }
  });

  it('non fa niente a chi sale o passa di lato; fa rimbalzare anche Tails', () => {
    const level = createBlankCustomLevel();
    const p = new Player(0, 0, 'sonic');
    const tails = new Player(0, 0, 'tails');
    const g = make(vineHammockPlugin, 800, FLOOR_Y - 16);
    fallOnto(p, g);
    p.ysp = -4;
    vineHammockPlugin.step(g, ctxFor(p, level));
    expect(p.ysp).toBe(-4);
    fallOnto(p, g);
    p.x = 800 + 40;
    vineHammockPlugin.step(g, ctxFor(p, level));
    expect(p.ysp).toBe(3);
    p.x = 3000;
    fallOnto(tails, g);
    vineHammockPlugin.step(g, ctxFor(p, level, tails));
    expect(tails.ysp).toBe(-HAMMOCK_BOUNCE[0]);
  });

  it('chi cade veloce non la attraversa', () => {
    const level = createBlankCustomLevel();
    const p = new Player(0, 0, 'sonic');
    const g = make(vineHammockPlugin, 800, FLOOR_Y - 16);
    const top = g.y - 6;
    for (const before of [top - 3, top - 10, top - 15]) {
      // Nel frame prima i piedi erano sopra l'amaca; ora (16 px dopo) sono oltre la finestra del contatto.
      p.x = 800;
      p.ysp = 16;
      p.grounded = false;
      p.y = before + 16 - p.heightRadius;
      vineHammockPlugin.step(g, ctxFor(p, level));
      expect(p.ysp, `da ${before - top}`).toBeLessThan(0);
      for (let k = 0; k < 10; k++) vineHammockPlugin.step(g, ctxFor(p, level));
    }
  });

  it('la serie continua da un\'amaca all\'altra e si azzera toccando terra', () => {
    const level = createBlankCustomLevel();
    const p = new Player(0, 0, 'sonic');
    const a = make(vineHammockPlugin, 800, FLOOR_Y - 16);
    const b = make(vineHammockPlugin, 1000, FLOOR_Y - 16);
    const ctx = ctxFor(p, level);
    fallOnto(p, a);
    vineHammockPlugin.step(a, ctx);
    expect(p.ysp).toBe(-HAMMOCK_BOUNCE[0]);
    fallOnto(p, b);
    vineHammockPlugin.step(b, ctx);
    expect(p.ysp).toBe(-HAMMOCK_BOUNCE[1]);
    expect((b.data as unknown as VineHammockData).chain).toBe(2);
    // Le bacche dell'altra amaca mostrano la stessa serie appena l'amaca viene aggiornata.
    vineHammockPlugin.step(a, ctx);
    expect((a.data as unknown as VineHammockData).chain).toBe(2);
    p.grounded = true;
    p.ysp = 0;
    vineHammockPlugin.step(a, ctx);
    expect((a.data as unknown as VineHammockData).chain).toBe(0);
  });

  it('chi atterra fermo vicino al bordo ricade sulla rete, vicino al centro (fisica vera)', () => {
    registerBuiltinPlugins();
    for (const [offset, power] of [[20, 100], [-20, 100], [10, 100], [20, 160]] as const) {
      const level = createBlankCustomLevel();
      const g = level.objects.addPluginGimmick('vine-hammock', 800, FLOOR_Y - 16, { power });
      const p = new Player(800 + offset, FLOOR_Y - 70, 'sonic');
      const idle = { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false };
      const xs: number[] = [];
      let wasUp = false;
      for (let f = 0; f < 600 && xs.length < 3; f++) {
        p.step(idle, level.terrain);
        level.objects.update(p, level.terrain, freshState());
        const up = p.ysp < 0;
        if (up && !wasUp) xs.push(p.x);
        wasUp = up;
      }
      expect(xs.length, `${offset} ${power}`).toBe(3);
      // Ogni rimbalzo successivo avviene sulla rete e più vicino al centro.
      const half = Number((g.inst!.data as { width: number }).width) / 2;
      for (const x of xs.slice(1)) expect(Math.abs(x - 800), `${offset} ${power}`).toBeLessThanOrEqual(half - 4);
      expect(Math.abs(xs[2] - 800)).toBeLessThan(Math.abs(offset));
    }
  });

  it('chi arriva veloce non viene frenato dall\'amaca', () => {
    const level = createBlankCustomLevel();
    const p = new Player(0, 0, 'sonic');
    const g = make(vineHammockPlugin, 800, FLOOR_Y - 16);
    fallOnto(p, g);
    p.xsp = 12;
    vineHammockPlugin.step(g, ctxFor(p, level));
    expect(p.xsp).toBeGreaterThan(11.9);
  });

  it('chi atterra sul bordo viene spinto verso il centro', () => {
    const level = createBlankCustomLevel();
    const p = new Player(0, 0, 'sonic');
    const g = make(vineHammockPlugin, 800, FLOOR_Y - 16);
    fallOnto(p, g);
    p.x = 818;
    p.xsp = 0;
    vineHammockPlugin.step(g, ctxFor(p, level));
    expect(p.xsp).toBeLessThan(0);
    fallOnto(p, g);
    p.x = 782;
    p.xsp = 0;
    for (let k = 0; k < 10; k++) vineHammockPlugin.step(g, ctxFor(p, level));
    fallOnto(p, g);
    p.x = 782;
    p.xsp = 0;
    vineHammockPlugin.step(g, ctxFor(p, level));
    expect(p.xsp).toBeGreaterThan(0);
  });
});

describe('Zattera a vela (Desert)', () => {
  it('parte quando ci sali, porta l\'eroe per il tragitto e si ferma', () => {
    const { level, g } = levelWith('sand-skiff', 800, 300, { distance: 160 });
    const player = new Player(800, 200, 'sonic');
    level.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level.terrain, freshState());
    const top = skiffTopY(g.inst!);
    standOn(player, 790, top);
    const d = g.inst!.data as unknown as SandSkiffData;
    for (let i = 0; i < SKIFF_WOBBLE + 2; i++) level.objects.update(player, level.terrain, freshState());
    expect(d.state).toBe('sail');
    for (let i = 0; i < 200; i++) level.objects.update(player, level.terrain, freshState());
    expect(d.state).toBe('stop');
    expect(g.inst!.x).toBe(960);
    expect(player.x).toBeCloseTo(950, 5);
    expect(player.y + player.heightRadius).toBe(top);
  });

  it('quando resta vuota torna a casa; con verso 1 va a sinistra', () => {
    const { level, g } = levelWith('sand-skiff', 800, 300, { distance: 96, dir: 1 });
    const player = new Player(800, 200, 'sonic');
    level.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level.terrain, freshState());
    standOn(player, 800, skiffTopY(g.inst!));
    for (let i = 0; i < 120; i++) level.objects.update(player, level.terrain, freshState());
    expect(g.inst!.x).toBe(704);
    player.x = 3000;
    for (let i = 0; i < SKIFF_RETURN_DELAY + 200; i++) level.objects.update(player, level.terrain, freshState());
    expect(g.inst!.x).toBe(800);
    expect((g.inst!.data as unknown as SandSkiffData).state).toBe('dock');
  });

  it('si ferma contro un muro senza schiacciarci l\'eroe', () => {
    const { level, g } = levelWith('sand-skiff', 800, 304, { distance: 640 });
    for (let ty = 14; ty <= 22; ty++) level.terrain.setTile(60, ty, TILE.DIRT_FULL, 'solid');
    const player = new Player(800, 200, 'sonic');
    level.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level.terrain, freshState());
    standOn(player, 800, skiffTopY(g.inst!));
    for (let i = 0; i < 400; i++) level.objects.update(player, level.terrain, freshState());
    expect((g.inst!.data as unknown as SandSkiffData).state).toBe('stop');
    expect(g.inst!.x + 24).toBeLessThanOrEqual(60 * TILE_SIZE);
    // Resta lo spazio per un eroe sulla prua (31 px dal centro, più il corpo).
    expect(g.inst!.x).toBeGreaterThan(60 * TILE_SIZE - 48);
  });

  it('con l\'eroe sulla prua si ferma prima che una sporgenza all\'altezza della testa lo schiacci', () => {
    const { level, g } = levelWith('sand-skiff', 800, 304, { distance: 640 });
    // Sporgenza solo all'altezza della testa (righe 16–17, y 256–288): lo scafo ci passerebbe sotto.
    for (let ty = 16; ty <= 17; ty++) for (let tx = 60; tx <= 62; tx++) level.terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
    const player = new Player(800, 200, 'sonic');
    level.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level.terrain, freshState());
    standOn(player, 831, skiffTopY(g.inst!));
    for (let i = 0; i < 400; i++) level.objects.update(player, level.terrain, freshState());
    expect((g.inst!.data as unknown as SandSkiffData).state).toBe('stop');
    expect(player.x + player.widthRadius).toBeLessThanOrEqual(60 * TILE_SIZE + 1);
  });
});

describe('Anello bussola (Neon)', () => {
  const fixed = { sweep: 0 };

  it('lancia nella direzione delle frecce e poi si riposa', () => {
    const level = createBlankCustomLevel();
    const p = new Player(800, 300, 'sonic');
    p.grounded = false;
    const g = make(boostHoopPlugin, 800, 300, { ...fixed, angle: 90, speed: 12 });
    const ctx = ctxFor(p, level);
    boostHoopPlugin.step(g, ctx);
    expect(p.ysp).toBe(-12);
    expect(p.xsp).toBe(0);
    expect((g.data as unknown as BoostHoopData).cooldown).toBe(HOOP_COOLDOWN);
    p.ysp = 0;
    boostHoopPlugin.step(g, ctx);
    expect(p.ysp).toBe(0);
  });

  it('in verticale chi entra correndo esce dritto in su', () => {
    const level = createBlankCustomLevel();
    const p = new Player(800, FLOOR_Y - 19, 'sonic');
    p.grounded = true;
    p.gsp = 6;
    p.xsp = 6;
    const g = make(boostHoopPlugin, 800, FLOOR_Y - 24, { ...fixed, angle: 90, speed: 12 });
    boostHoopPlugin.step(g, ctxFor(p, level));
    expect(p.xsp).toBe(0);
    expect(p.gsp).toBe(0);
    expect(p.ysp).toBe(-12);
    // Messo al centro dell'anello, ma non dentro il pavimento.
    expect(p.y + p.heightRadius).toBeLessThanOrEqual(FLOOR_Y);
  });

  it('un anello basso non infila nel pavimento chi è in aria', () => {
    const level = createBlankCustomLevel();
    const p = new Player(800, FLOOR_Y - 20, 'sonic');
    p.grounded = false;
    p.ysp = 2;
    const g = make(boostHoopPlugin, 800, FLOOR_Y - 6, { ...fixed, angle: 0, speed: 10 });
    boostHoopPlugin.step(g, ctxFor(p, level));
    expect(p.y + p.heightRadius).toBeLessThanOrEqual(FLOOR_Y);
    expect(p.xsp).toBe(10);
  });

  it('in diagonale dà spinta su entrambi gli assi; orizzontale a terra resta a terra', () => {
    expect(hoopLaunch(45, 10)).toEqual({ vx: 7.071, vy: -7.071 });
    expect(hoopLaunch(180, 8)).toEqual({ vx: -8, vy: 0 });
    const level = createBlankCustomLevel();
    const p = new Player(800, FLOOR_Y - 20, 'sonic');
    p.grounded = true;
    const g = make(boostHoopPlugin, 806, FLOOR_Y - 20, { ...fixed, angle: 0, speed: 14 });
    boostHoopPlugin.step(g, ctxFor(p, level));
    expect(p.grounded).toBe(true);
    expect(p.gsp).toBe(14);
    expect(p.x).toBe(806);
  });

  it('la freccia gira a scatti avanti e indietro fra le due direzioni', () => {
    expect(hoopAim(0, 0, 999)).toBe(0);
    const seq = [0, 1, 2, 3, 4, 5].map((k) => hoopAim(0, 90, k * HOOP_TURN));
    expect(seq).toEqual([0, 45, 90, 45, 0, 45]);
    expect(hoopAim(270, 180, 2 * HOOP_TURN)).toBe(0);
    // Con un giro negativo va in senso orario, come allo specchio
    expect([0, 1, 2, 3, 4].map((k) => hoopAim(180, -90, k * HOOP_TURN))).toEqual([180, 135, 90, 135, 180]);
    expect(hoopAim(0, -45, HOOP_TURN)).toBe(315);
    expect([90, -90, 0].map((s) => hoopTurningSoon(s, HOOP_TURN - 1))).toEqual([true, true, false]);
    const level = createBlankCustomLevel();
    const p = new Player(800, 300, 'sonic');
    p.grounded = false;
    const g = make(boostHoopPlugin, 800, 300, { angle: 0, sweep: 90, speed: 10 });
    const d = g.data as unknown as BoostHoopData;
    // Appena piazzato punta a destra; al secondo scatto punta in su (prima le frecce lampeggiano).
    p.x = 3000;
    for (let i = 0; i < 2 * HOOP_TURN - 1; i++) boostHoopPlugin.step(g, ctxFor(p, level));
    expect(d.aim).toBe(45);
    expect(d.turning).toBe(true);
    expect(hoopTurningSoon(90, 2 * HOOP_TURN - 1)).toBe(true);
    expect(hoopTurningSoon(0, 2 * HOOP_TURN - 1)).toBe(false);
    p.x = 800;
    boostHoopPlugin.step(g, ctxFor(p, level));
    expect(p.ysp).toBe(-10);
    expect(p.xsp).toBe(0);
  });

  it('Tails che passa subito dopo l\'eroe viene lanciato anche lui', () => {
    const level = createBlankCustomLevel();
    const p = new Player(800, 300, 'sonic');
    const tails = new Player(3000, 300, 'tails');
    p.grounded = false;
    tails.grounded = false;
    const g = make(boostHoopPlugin, 800, 300, { ...fixed, angle: 90, speed: 12 });
    boostHoopPlugin.step(g, ctxFor(p, level, tails));
    expect(p.ysp).toBe(-12);
    p.x = 3000;
    tails.x = 800;
    for (let i = 0; i < 5; i++) boostHoopPlugin.step(g, ctxFor(p, level, tails));
    expect(tails.ysp).toBe(-12);
  });

  it('lontano dall\'anello non succede niente', () => {
    const level = createBlankCustomLevel();
    const p = new Player(900, 300, 'sonic');
    const g = make(boostHoopPlugin, 800, 300);
    boostHoopPlugin.step(g, ctxFor(p, level));
    expect(p.xsp).toBe(0);
    expect((g.data as unknown as BoostHoopData).cooldown).toBe(0);
  });
});

describe('Riquadri di selezione nell\'editor', () => {
  it('coprono tutto il disegno, anche quando i parametri lo allargano', () => {
    registerBuiltinPlugins();
    const level = createBlankCustomLevel();
    level.objects.addPluginGimmick('sand-skiff', 800, 300);
    level.objects.addPluginGimmick('vine-hammock', 1000, FLOOR_Y - 16, { width: 64 });
    level.objects.addPluginGimmick('boost-hoop', 1200, 300, { size: 24 });
    const skiff = objectBox(level, { type: 'pluginGimmick', index: 0 })!;
    expect(skiff.w).toBeGreaterThanOrEqual(50);
    expect(skiff.y).toBeLessThanOrEqual(300 - 27);
    const hammock = objectBox(level, { type: 'pluginGimmick', index: 1 })!;
    expect(hammock.w).toBeGreaterThanOrEqual(64);
    const hoop = objectBox(level, { type: 'pluginGimmick', index: 2 })!;
    expect(hoop.w).toBeGreaterThanOrEqual(48);
    expect(hoop.h).toBeGreaterThanOrEqual(48);
  });

  it('un riquadro non valido o enorme torna nei limiti', () => {
    registerBuiltinPlugins();
    const level = createBlankCustomLevel();
    const g = level.objects.addPluginGimmick('sand-skiff', 800, 300);
    const real = sandSkiffPlugin.editorBox;
    try {
      sandSkiffPlugin.editorBox = () => ({ left: Number.NaN, top: 0, right: 10, bottom: 10 });
      const a = objectBox(level, { type: 'pluginGimmick', index: 0 })!;
      expect(a.w).toBe(32);
      sandSkiffPlugin.editorBox = () => ({ left: -1e9, top: -1e9, right: 1e9, bottom: 1e9 });
      const b = objectBox(level, { type: 'pluginGimmick', index: 0 })!;
      expect(b.w).toBe(512);
      expect(b.x).toBe(g.startX - 256);
    } finally {
      sandSkiffPlugin.editorBox = real;
    }
  });
});

describe('Zattera e plugin difettosi', () => {
  it('un piano con numeri non validi viene ignorato', () => {
    const { level, g } = levelWith('sand-skiff', 800, 300);
    level.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level.terrain, freshState());
    const player = new Player(800, 200, 'sonic');
    standOn(player, 800, skiffTopY(g.inst!));
    const real = sandSkiffPlugin.step;
    try {
      sandSkiffPlugin.step = (inst) => {
        inst.solid = { halfW: Number.NaN, topY: 280 };
      };
      level.objects.update(player, level.terrain, freshState());
      expect(g.inst!.carrying).toBe(0);
    } finally {
      sandSkiffPlugin.step = real;
    }
  });

  it('uno spostamento enorme viene limitato e vale per un frame solo', () => {
    const { level, g } = levelWith('sand-skiff', 800, 300);
    level.objects.update(new Player(5000, FLOOR_Y - 20, 'sonic'), level.terrain, freshState());
    const player = new Player(800, 200, 'sonic');
    standOn(player, 800, skiffTopY(g.inst!));
    const real = sandSkiffPlugin.step;
    let calls = 0;
    try {
      sandSkiffPlugin.step = (inst) => {
        // Il primo frame scrive un dx assurdo; poi non lo riscrive più.
        if (calls++ === 0) {
          inst.x += 32;
          inst.solid = { halfW: 99999, topY: skiffTopY(inst), dx: 5000 };
        }
      };
      level.objects.update(player, level.terrain, freshState());
      expect(player.x).toBe(832);
      level.objects.update(player, level.terrain, freshState());
      level.objects.update(player, level.terrain, freshState());
      expect(player.x).toBe(832);
    } finally {
      sandSkiffPlugin.step = real;
    }
  });
});
