import { beforeEach, describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { TailsSidekick } from '../src/engine/sidekick';
import { TILE } from '../src/engine/tiles';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { editorTool } from '../src/game/editorTools';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { LevelObjects, ensurePluginGimmick } from '../src/game/objects';
import { getGimmickPlugin, listGimmickPlugins } from '../src/game/plugins';
import { StageSim } from '../src/game/stageSim';
import { pathLength, pointAlong } from '../src/game/stockGimmicks';
import {
  KITE_HANDLE_LIFT,
  KITE_HANG,
  KITE_JUMP_BOOST,
  KITE_RETURN_FRAMES,
  type SeaKiteData,
  kiteEndVelocity,
  kiteRoute,
  kiteRouteConfig,
} from '../src/game/zoneGimmicks';
import { NO_INPUT, freshState } from './kit';

const T = TILE_SIZE;
const FLOOR_Y = 26 * T;
const RIGHT = { ...NO_INPUT, right: true };
const JUMP = { ...NO_INPUT, jumpPressed: true, jumpHeld: true };

beforeEach(() => registerBuiltinPlugins());

/** Un aquilone a terra in `poleTx` (il punto dell'oggetto è 16 px sopra il pavimento, come lo posa l'editor). */
function simWithKite(poleTx: number, route: Array<[number, number]>, heroX: number, speed = 4, setup?: (l: ReturnType<typeof createBlankCustomLevel>) => void) {
  const level = createBlankCustomLevel();
  level.objects = new LevelObjects();
  level.objects.addPluginGimmick('sea-kite', poleTx * T, FLOOR_Y - 16, kiteRouteConfig(route, speed));
  setup?.(level);
  const player = new Player(heroX, FLOOR_Y - 20);
  const sim = new StageSim({ level, player, state: freshState(10, heroX, FLOOR_Y - 20) });
  const kite = () => sim.level.objects.pluginGimmicks[0].inst!.data as unknown as SeaKiteData;
  return { sim, kite };
}

/** Corre a destra finché non prende la maniglia; restituisce i frame che ci sono voluti. */
function runToGrab(sim: StageSim, max = 240): number {
  for (let f = 0; f < max; f++) {
    sim.step(RIGHT);
    if (sim.player.objectHang) return f;
  }
  return -1;
}

describe('Aquilone di Emerald Coast (Milestone 7)', () => {
  it('è un gimmick della Zona 1, nell\'editor fra i gimmick, con rotta in mezze tile e velocità da 4 a 8', () => {
    const p = getGimmickPlugin('sea-kite')!;
    expect(p.biome).toBe('emerald');
    expect(p.placement).toBe('ground');
    // nell'editor il plugin registrato ha il suo strumento, posato a terra
    expect(listGimmickPlugins().map((g) => g.kind)).toContain('sea-kite');
    expect(editorTool('gimmick:sea-kite')?.anchor).toBe('ground');
    const speed = p.config!.find((f) => f.key === 'speed')!;
    expect([speed.default, speed.min, speed.max]).toEqual([4, 4, 8]);
    expect(p.config!.find((f) => f.key === 'dx1')!.step).toBe(0.5);
    // la maniglia sta 36 px sopra il pavimento; i tratti si arrotondano alla mezza tile
    expect(kiteRoute(100, FLOOR_Y - 36, kiteRouteConfig([[2.3, -1.74], [1, 0]]))).toEqual([
      { x: 100, y: FLOOR_Y - 36 },
      { x: 100 + 2.5 * T, y: FLOOR_Y - 36 - 1.5 * T },
      { x: 100 + 3.5 * T, y: FLOOR_Y - 36 - 1.5 * T },
    ]);
  });

  it('si prende di corsa: l\'eroe resta appeso sotto la maniglia, con la posa di chi si tiene, e segue la rotta a 4 px per frame', () => {
    const { sim, kite } = simWithKite(60, [[8, -6], [10, 0]], 50 * T);
    expect(runToGrab(sim)).toBeGreaterThan(0);
    const p = sim.player;
    expect(p.objectControl).toBe(true);
    expect(sim.level.objects.pluginGimmicks[0].inst!.data.state).toBe('fly');
    const d = kite();
    const len = pathLength(d.points);
    for (let f = 0; f < 20; f++) {
      const before = d.s;
      sim.step(RIGHT);
      expect(d.s - before).toBeCloseTo(4, 6);
      const at = pointAlong(d.points, d.s);
      expect([p.x, p.y]).toEqual([at.x, at.y + KITE_HANG]);
      expect(Math.hypot(p.xsp, p.ysp)).toBeCloseTo(4, 6);
    }
    expect(len).toBeGreaterThan(20 * 4);
    // a 8 px per frame va il doppio
    const fast = simWithKite(60, [[8, -6], [10, 0]], 50 * T, 8);
    runToGrab(fast.sim);
    const s0 = fast.kite().s;
    fast.sim.step(NO_INPUT);
    expect(fast.kite().s - s0).toBeCloseTo(8, 6);
  });

  it('con Salto ci si lascia: la velocità dell\'aquilone più una spinta in su, in palla; in fondo alla rotta lascia lui, senza spinta', () => {
    const { sim, kite } = simWithKite(60, [[8, -6], [10, 0]], 50 * T);
    runToGrab(sim);
    for (let f = 0; f < 10; f++) sim.step(NO_INPUT);
    const { vx, vy } = kite();
    sim.step(JUMP);
    const p = sim.player;
    expect(p.objectControl).toBe(false);
    expect(p.objectHang).toBe(false);
    expect(p.jumping && p.rolling).toBe(true);
    expect(kite().state).toBe('back');
    // il passo di fisica del frame dopo aggiunge la gravità
    expect(p.xsp).toBeCloseTo(vx, 6);
    expect(p.ysp).toBeLessThan(vy - KITE_JUMP_BOOST + 0.5);

    const end = simWithKite(60, [[6, -6], [4, 0]], 50 * T);
    runToGrab(end.sim);
    const len = pathLength(end.kite().points);
    let f = 0;
    while (end.sim.player.objectHang && f++ < 200) end.sim.step(NO_INPUT);
    expect(Math.round(end.kite().s)).toBe(Math.round(len));
    expect(end.sim.player.jumping).toBe(false);
    expect(end.sim.player.rolling).toBe(false);
    // ultimo tratto in orizzontale: esce a 4 px per frame in avanti, senza spinta in su
    expect(end.sim.player.xsp).toBeGreaterThan(3.5);
    expect(end.sim.player.ysp).toBeGreaterThanOrEqual(0);
  });

  it('in fondo lascia alla velocità della rotta anche se l\'ultimo passo è corto, nella direzione dell\'ultimo tratto', () => {
    // 64 px a 7 px per frame: l'ultimo passo è di 1 px
    const flat = simWithKite(60, [[4, 0]], 50 * T, 7);
    runToGrab(flat.sim);
    let f = 0;
    while (flat.sim.player.objectHang && f++ < 200) flat.sim.step(NO_INPUT);
    expect(flat.kite().state).toBe('back');
    expect(flat.sim.player.xsp).toBeCloseTo(7, 6);
    expect(flat.sim.player.ysp).toBeCloseTo(0, 6);
    // Ultimo tratto in discesa a 45°, con un tratto nullo dopo: conta l'ultimo che si muove
    const down = simWithKite(60, [[4, -4], [3, 3], [0, 0]], 50 * T, 6);
    runToGrab(down.sim);
    f = 0;
    while (down.sim.player.objectHang && f++ < 200) down.sim.step(NO_INPUT);
    expect(down.sim.player.xsp).toBeCloseTo(6 / Math.SQRT2, 6);
    expect(down.sim.player.ysp).toBeCloseTo(6 / Math.SQRT2, 6);
    expect(kiteEndVelocity([{ x: 0, y: 0 }], 6)).toEqual([0, 0]);
  });

  it('torna al palo in due secondi, e solo allora si riprende', () => {
    const { sim, kite } = simWithKite(60, [[6, -6], [4, 0]], 50 * T);
    runToGrab(sim);
    for (let f = 0; f < 8; f++) sim.step(NO_INPUT);
    sim.step(JUMP);
    const g = sim.level.objects.pluginGimmicks[0].inst!;
    for (let f = 1; f < KITE_RETURN_FRAMES; f++) {
      sim.step(NO_INPUT);
      expect(kite().state, `frame ${f}`).toBe('back');
    }
    sim.step(NO_INPUT);
    expect(kite().state).toBe('home');
    expect([kite().hx, kite().hy]).toEqual([g.x, g.y - KITE_HANDLE_LIFT]);
  });

  it('mentre torna non si prende: l\'eroe che ci passa davanti resta libero', () => {
    const { sim, kite } = simWithKite(60, [[2, -2]], 50 * T);
    runToGrab(sim);
    while (sim.player.objectHang) sim.step(NO_INPUT);
    expect(kite().state).toBe('back');
    // l'eroe atterra e torna indietro verso il palo mentre l'aquilone rientra
    let grabbed = false;
    for (let f = 0; f < 60; f++) {
      sim.step({ ...NO_INPUT, left: true });
      if (sim.player.objectHang && kite().state !== 'fly') grabbed = true;
    }
    expect(grabbed).toBe(false);
  });

  it('se Tails portava l\'eroe, lo lascia', () => {
    const level = createBlankCustomLevel();
    level.objects = new LevelObjects();
    level.objects.addPluginGimmick('sea-kite', 64 * T, FLOOR_Y - 16, kiteRouteConfig([[8, -4]]));
    level.spawnX = 64 * T;
    level.spawnY = FLOOR_Y - 36 + KITE_HANG;
    const sim = StageSim.start(level, { character: 'sonic', sidekick: true });
    const tails = sim.sidekick!;
    tails.player.x = sim.player.x;
    tails.player.y = sim.player.y - 31;
    tails.carryingLeader = true;
    tails.player.carryingPartner = true;
    tails.player.flying = true;
    sim.player.attachToTailsCarry();
    let hung = 0;
    for (let f = 0; f < 30; f++) {
      sim.step({ ...NO_INPUT, jumpHeld: true });
      if (sim.player.objectHang) {
        hung++;
        expect(sim.player.carriedByTails).toBe(false);
        if (hung > 1) expect(tails.carryingLeader).toBe(false);
      }
    }
    expect(hung).toBeGreaterThan(5);
  });

  it('Tails guidato dal secondo giocatore prende la maniglia e si lascia con il suo Salto; quello che segue da solo no', () => {
    // L'eroe fermo a destra del palo: Tails, partito a sinistra, lo raggiunge passando sotto la maniglia
    const make = () => {
      const level = createBlankCustomLevel();
      level.objects = new LevelObjects();
      level.objects.addPluginGimmick('sea-kite', 64 * T, FLOOR_Y - 16, kiteRouteConfig([[8, -4]]));
      const y = FLOOR_Y - 20;
      const player = new Player(72 * T, y, 'sonic');
      const sidekick = new TailsSidekick(58 * T + 24, y);
      const sim = new StageSim({ level, player, sidekick, state: freshState(10, 72 * T, y) });
      const kite = () => sim.level.objects.pluginGimmicks[0].inst!.data as unknown as SeaKiteData;
      return { sim, tails: sidekick.player, kite };
    };
    const ai = make();
    for (let f = 0; f < 240; f++) {
      ai.sim.step(NO_INPUT);
      expect(ai.tails.objectHang).toBe(false);
    }
    expect(ai.tails.x).toBeGreaterThan(66 * T);
    expect(ai.kite().state).toBe('home');

    const p2 = make();
    let grabbed = -1;
    for (let f = 0; f < 240 && grabbed < 0; f++) {
      p2.sim.step(NO_INPUT, false, RIGHT);
      if (p2.tails.objectHang) grabbed = f;
    }
    expect(grabbed).toBeGreaterThan(0);
    expect(p2.kite().state).toBe('fly');
    expect(p2.kite().rider).toBe('sidekick');
    expect(p2.sim.player.objectHang).toBe(false);
    const y0 = p2.tails.y;
    for (let f = 0; f < 10; f++) p2.sim.step(NO_INPUT, false, NO_INPUT);
    expect(p2.tails.objectHang).toBe(true);
    expect(p2.tails.y).toBeLessThan(y0 - 10);
    expect(p2.tails.x).toBe(p2.kite().hx);
    expect(p2.tails.y).toBe(p2.kite().hy + KITE_HANG);
    // L'eroe sotto non la prende mentre vola
    expect(p2.sim.player.objectHang).toBe(false);
    p2.sim.step(NO_INPUT, false, JUMP);
    expect(p2.tails.objectHang).toBe(false);
    expect(p2.tails.ysp).toBeLessThan(0);
    expect(p2.kite().state).toBe('back');
  });

  it('se la rotta entrerebbe nella roccia, lascia prima; se l\'eroe è colpito o spostato dal gioco, lo lascia', () => {
    const wall = simWithKite(60, [[12, 0]], 50 * T, 4, (l) => {
      for (let ty = 18; ty < 26; ty++) l.terrain.setTile(68, ty, TILE.DIRT_FULL, 'solid');
    });
    runToGrab(wall.sim);
    let f = 0;
    while (wall.sim.player.objectHang && f++ < 200) wall.sim.step(NO_INPUT);
    expect(wall.sim.player.x + wall.sim.player.widthRadius).toBeLessThanOrEqual(68 * T);
    expect(wall.kite().state).toBe('back');

    const hit = simWithKite(60, [[8, -6], [10, 0]], 50 * T);
    runToGrab(hit.sim);
    hit.sim.step(NO_INPUT);
    hit.sim.player.applyHurt(hit.sim.player.x + 10);
    hit.sim.step(NO_INPUT);
    expect(hit.sim.player.objectControl).toBe(false);
    expect(hit.kite().state).toBe('back');

    const moved = simWithKite(60, [[8, -6], [10, 0]], 50 * T);
    runToGrab(moved.sim);
    moved.sim.player.x = 30 * T;
    moved.sim.player.y = FLOOR_Y - 20;
    moved.sim.step(NO_INPUT);
    expect(moved.sim.player.objectControl).toBe(false);
  });

  it('se il plugin va in errore mentre l\'eroe è appeso, il motore lo lascia e il gioco continua', () => {
    const { sim, kite } = simWithKite(60, [[8, -6], [10, 0]], 50 * T);
    runToGrab(sim);
    sim.step(NO_INPUT);
    expect(sim.player.objectHolder).toBe(sim.level.objects.pluginGimmicks[0].inst);
    // dati rovinati: il passo dell'aquilone lancia un errore
    (kite() as unknown as { points: unknown }).points = null;
    sim.step(NO_INPUT);
    expect(sim.player.objectControl).toBe(false);
    expect(sim.player.objectHang).toBe(false);
    expect(sim.player.objectHolder).toBeNull();
    for (let f = 0; f < 120; f++) sim.step(NO_INPUT);
    expect(sim.player.grounded).toBe(true);
  });

  it('non prende chi sale su un bordo o si trasforma; prendendo azzera i tempi fermi, lasciando ridà la mossa dello scudo', () => {
    const p = new Player(0, 0);
    p.climbLedgeTimer = 5;
    expect(p.hangFromObject()).toBe(false);
    expect(p.objectControl).toBe(false);
    p.climbLedgeTimer = 0;
    p.superTransformTimer = 10;
    expect(p.hangFromObject()).toBe(false);
    p.superTransformTimer = 0;
    p.coyoteTimer = 6;
    p.jumpBufferTimer = 4;
    p.breatheTimer = 20;
    p.shieldUsed = true;
    expect(p.hangFromObject()).toBe(true);
    expect([p.coyoteTimer, p.jumpBufferTimer, p.breatheTimer]).toEqual([0, 0, 0]);
    p.releaseFromObject(4, -6, true);
    expect(p.shieldUsed).toBe(false);
  });

  it('i muri (lrb_only) fermano l\'aquilone come la roccia, e la rotta non esce dalla mappa', () => {
    const wall = simWithKite(60, [[12, 0]], 50 * T, 8, (l) => {
      const id = l.terrain.registry.registerCustomTile(new Uint8Array(256).fill(1), 0, 'checkered_wall', false, true, 'lrb_only');
      for (let ty = 18; ty < 26; ty++) l.terrain.setTile(68, ty, id, 'solid');
    });
    runToGrab(wall.sim);
    let f = 0;
    while (wall.sim.player.objectHang && f++ < 200) wall.sim.step(NO_INPUT);
    expect(wall.sim.player.x + wall.sim.player.widthRadius).toBeLessThanOrEqual(68 * T);

    const edge = simWithKite(195, [[20, 0]], 190 * T);
    runToGrab(edge.sim);
    f = 0;
    while (edge.sim.player.objectHang && f++ < 200) edge.sim.step(NO_INPUT);
    expect(edge.sim.player.x + edge.sim.player.widthRadius).toBeLessThanOrEqual(edge.sim.level.terrain.width * T);
  });

  it('il disegno copre anche la rotta: nell\'editor la si vede col palo fuori schermo', () => {
    const level = createBlankCustomLevel();
    level.objects = new LevelObjects();
    const obj = level.objects.addPluginGimmick('sea-kite', 60 * T, FLOOR_Y - 16, kiteRouteConfig([[-6, -2], [20, -2]]));
    const g = ensurePluginGimmick(obj)!;
    expect(g.drawSpan!.minX).toBeLessThanOrEqual(54 * T - 24);
    expect(g.drawSpan!.maxX).toBeGreaterThanOrEqual(74 * T + 24);
  });

  it('alla rinascita torna al palo; la rotta si salva e si ricarica uguale', () => {
    const { sim, kite } = simWithKite(60, [[8, -6], [10, 0]], 50 * T);
    runToGrab(sim);
    for (let f = 0; f < 10; f++) sim.step(NO_INPUT);
    sim.respawn();
    expect(kite().state).toBe('home');
    expect(sim.player.objectControl).toBe(false);

    const json = serializeLevel(sim.level);
    expect(json.pluginGimmicks![0].config).toEqual(kiteRouteConfig([[8, -6], [10, 0]]));
    const back = deserializeLevel(json);
    expect(back.objects.pluginGimmicks[0].config).toEqual(sim.level.objects.pluginGimmicks[0].config);
  });

  it('è deterministico: due partite con gli stessi tasti fanno lo stesso volo', () => {
    const trace = () => {
      const { sim } = simWithKite(60, [[6, -6], [8, -2], [6, 3]], 48 * T, 5);
      const out: number[] = [];
      for (let f = 0; f < 150; f++) {
        sim.step(f === 70 ? JUMP : RIGHT);
        out.push(sim.player.x, sim.player.y);
      }
      return out;
    };
    expect(trace()).toEqual(trace());
  });
});
