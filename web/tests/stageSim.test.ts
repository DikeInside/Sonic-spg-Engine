import { beforeAll, describe, expect, it } from 'vitest';
import { PHYS } from '../src/engine/constants';
import { Player, type InputState } from '../src/engine/player';
import { SeededRandom } from '../src/engine/rng';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { freshStageState, runStart, StageSim } from '../src/game/stageSim';
import { buildStage, moveSpawnToBoss } from '../src/game/stages';
import { NO_INPUT } from './kit';

const SOURCES = import.meta.glob(['../src/**/*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

// Il primo bivio della campagna usa un aquilone anche in modalità coppia.
beforeAll(registerBuiltinPlugins);
const NO = NO_INPUT;

/** Corre a destra e salta ogni 40 fotogrammi (tenendo il salto per 20). */
function script(f: number): InputState {
  return { ...NO, right: true, jumpPressed: f % 40 === 0, jumpHeld: f % 40 < 20 };
}

/** Quello che deve tornare identico fra due partite con lo stesso seme. */
function snapshot(sim: StageSim) {
  const p = sim.player;
  const o = sim.level.objects;
  return {
    hero: [p.x, p.y, p.xsp, p.ysp, p.gsp, p.angle, p.grounded, p.dead, p.airTimer],
    tails: sim.sidekick ? [sim.sidekick.player.x, sim.sidekick.player.y] : null,
    state: { ...sim.state },
    particles: o.particles.map((q) => [q.x, q.y, q.vx, q.vy]),
    bubbles: o.waterBubbles.map((b) => [b.x, b.y, b.phase]),
    camera: [sim.camera.x, sim.camera.y, sim.camera.shakeX, sim.camera.shakeY],
  };
}

function play(stage: 'act1' | 'act2' | 'ruins', seed: number, frames: number) {
  const sim = StageSim.start(buildStage(stage), { character: 'sonic', sidekick: true, seed });
  let particlesSeen = 0;
  let shakes = 0;
  for (let f = 0; f < frames; f++) {
    // Ogni tanto lo schermo trema, come sui colpi forti: anche il caso della camera va provato
    if (f % 300 === 150) sim.camera.triggerShake(20);
    sim.step(script(f));
    particlesSeen = Math.max(particlesSeen, sim.level.objects.particles.length);
    if (sim.camera.shakeX !== 0) shakes++;
    if (sim.player.dead) break;
  }
  return { sim, particlesSeen, shakes };
}

describe('StageSim — il passo di gioco senza grafica', () => {
  it('numeri casuali con seme: stessa sequenza con lo stesso seme, diversa con un altro', () => {
    const a = new SeededRandom(7);
    const b = new SeededRandom(7);
    const c = new SeededRandom(8);
    const sa = Array.from({ length: 50 }, () => a.next());
    expect(Array.from({ length: 50 }, () => b.next())).toEqual(sa);
    expect(Array.from({ length: 50 }, () => c.next())).not.toEqual(sa);
    for (const v of sa) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    a.reseed(7);
    expect(a.next()).toBe(sa[0]);
  });

  it('due partite con lo stesso seme e gli stessi tasti finiscono identiche (eroe, Tails, particelle, bolle, camera)', () => {
    for (const stage of ['act1', 'act2', 'ruins'] as const) {
      const one = play(stage, 1, 1500);
      const two = play(stage, 1, 1500);
      expect(one.particlesSeen, stage).toBeGreaterThan(0);
      expect(one.shakes, stage).toBeGreaterThan(0);
      expect(two.shakes, stage).toBe(one.shakes);
      expect(snapshot(two.sim), stage).toEqual(snapshot(one.sim));
    }
  });

  it('il seme cambia il caso delle particelle; in un tratto senz\'acqua l\'eroe fa la stessa strada', () => {
    const one = play('act1', 1, 400);
    const two = play('act1', 99, 400);
    expect(two.sim.player.x).toBe(one.sim.player.x);
    expect(two.sim.player.y).toBe(one.sim.player.y);
    // I pezzi di un muro rotto volano a caso: con semi diversi in modo diverso
    const dust = (seed: number) => {
      const sim = StageSim.start(buildStage('act1'), { character: 'sonic', seed });
      sim.level.objects.spawnWallDebris(500, 600, 1);
      return sim.level.objects.particles.map((q) => [q.vx, q.vy]);
    };
    expect(dust(1).length).toBeGreaterThan(0);
    expect(dust(1)).toEqual(dust(1));
    expect(dust(99)).not.toEqual(dust(1));
  });

  it('il gioco non usa Math.random (solo grafica, audio e i nomi degli slot dell\'editor possono)', () => {
    const offenders = Object.entries(SOURCES)
      .filter(([path]) => !path.startsWith('../src/gfx/') && !/\/(audio|levelSlots)\.ts$/.test(path))
      .filter(([, src]) => src.split('\n').some((line) => line.includes('Math.random(') && !/^(\/\/|\/?\*)/.test(line.trim())))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });

  it('il gioco usa lo stesso passo: main.ts non muove da sé eroe, Tails e oggetti', () => {
    const main = SOURCES['../src/main.ts'];
    expect(main).toContain('sim.step(');
    expect(main).not.toMatch(/player\.step\(|sidekick\.step\(|objects\.update\(/);
  });

  it('chi cade sotto il livello muore, e la rinascita lo riporta all\'ultimo segnapunti', () => {
    const sim = StageSim.start(buildStage('act1'), { character: 'sonic' });
    const { player, state } = sim;
    state.respawnX = 900;
    state.respawnY = sim.level.spawnY;
    player.y = sim.level.terrain.pixelHeight + 40;
    player.grounded = false;
    expect(sim.step(NO)).toBe('dead');
    expect(player.dead).toBe(true);
    expect(sim.cues).toContainEqual({ kind: 'death', name: 'death' });
    state.rings = 40;
    sim.respawn();
    expect(player.dead).toBe(false);
    expect(player.x).toBe(900);
    expect(state.rings).toBe(0);
    expect(sim.camera.arenaLocked).toBe(false);
    // Nel Super test e nella Boss Rush si rinasce con qualche anello
    sim.respawn(50);
    expect(state.rings).toBe(50);
    expect(player.invulnTimer).toBe(0);
    // Nel playtest da un punto anche con la protezione, che la rinascita dopo non eredita
    sim.respawn(10, 120);
    expect([state.rings, player.invulnTimer]).toEqual([10, 120]);
    sim.respawn();
    expect([state.rings, player.invulnTimer]).toEqual([0, 0]);
  });

  it('anelli e protezione di partenza: solo il playtest da un punto cambia rispetto a una partita vera', () => {
    expect(runStart({})).toEqual({ rings: 0, invulnFrames: 0 });
    expect(runStart({ superTest: true })).toEqual({ rings: 50, invulnFrames: 0 });
    expect(runStart({ bossRush: true })).toEqual({ rings: 10, invulnFrames: 0 });
    expect(runStart({ fromPoint: true })).toEqual({ rings: 10, invulnFrames: PHYS.HURT_INVULN_FRAMES });
  });

  it('da morti gli eventi dell\'ultimo aggiornamento degli oggetti non si ripetono', () => {
    const sim = StageSim.start(buildStage('act1'), { character: 'sonic' });
    for (let f = 0; f < 30; f++) sim.step(NO);
    sim.player.die();
    // Come se l'ultimo aggiornamento avesse preso un anello e fatto esplodere un nemico
    sim.level.objects.events.push('ring', 'explosion');
    const results = Array.from({ length: 30 }, () => sim.step(NO));
    expect(results.every((r) => r === 'dead')).toBe(true);
    expect(sim.cues).toEqual([]);
    expect(sim.hitstopFrames).toBe(0);
    expect(sim.player.deathTimer).toBe(30);
  });

  it('una simulazione nuova centra la camera sull\'eroe', () => {
    const level = buildStage('act1');
    const sim = new StageSim({ level, player: new Player(3000, level.spawnY, 'sonic') });
    expect(Math.abs(sim.camera.x + 212 - 3000)).toBeLessThan(1);
  });

  it('a comandi bloccati (cartello del titolo) l\'eroe non parte', () => {
    const sim = StageSim.start(buildStage('act1'), { character: 'sonic' });
    for (let f = 0; f < 30; f++) sim.step(NO);
    const x = sim.player.x;
    for (let f = 0; f < 30; f++) sim.step({ ...NO, right: true }, true);
    expect(sim.player.x).toBe(x);
    for (let f = 0; f < 30; f++) sim.step({ ...NO, right: true });
    expect(sim.player.x).toBeGreaterThan(x);
  });

  it('durante il fermo sui colpi forti nulla si muove, e il salto premuto intanto vale subito dopo', () => {
    const sim = StageSim.start(buildStage('act1'), { character: 'sonic' });
    for (let f = 0; f < 30; f++) sim.step(NO);
    expect(sim.player.grounded).toBe(true);
    const y = sim.player.y;
    sim.hitstopFrames = 2;
    expect(sim.step({ ...NO, jumpPressed: true, jumpHeld: true })).toBe('hitstop');
    expect(sim.step({ ...NO, jumpHeld: true })).toBe('hitstop');
    expect(sim.player.y).toBe(y);
    expect(sim.step({ ...NO, jumpHeld: true })).toBe('ok');
    expect(sim.player.grounded).toBe(false);
    expect(sim.player.ysp).toBeLessThan(0);
  });

  it('il risveglio del boss chiude l\'arena e lo segnala alla presentazione', () => {
    const level = buildStage('act1');
    expect(moveSpawnToBoss(level)).toBe(true);
    const sim = StageSim.start(level, { character: 'sonic' });
    let started = false;
    for (let f = 0; f < 400 && !started; f++) {
      sim.step({ ...NO, right: f > 30 });
      started = sim.cues.some((c) => c.kind === 'boss_start');
    }
    expect(started).toBe(true);
    expect(sim.bossActive).toBe(true);
    expect(sim.camera.arenaLocked).toBe(true);
  });

  it('Tails guidato dal computer segue l\'eroe', () => {
    const sim = StageSim.start(buildStage('act1'), { character: 'sonic', sidekick: true });
    let kite = false;
    for (let f = 0; f < 240; f++) {
      sim.step({ ...NO, right: true });
      if (sim.player.objectHang) kite = true;
    }
    expect(kite).toBe(true);
    const tails = sim.sidekick!.player;
    expect(sim.player.x - sim.level.spawnX).toBeGreaterThan(300);
    expect(Math.abs(tails.x - sim.player.x)).toBeLessThan(160);
    expect(tails.x).toBeGreaterThan(sim.level.spawnX + 100);
  });

  it.each([-12, -6, 6, 12])('il compagno recupera la spalla di chi corre a %i px per frame', speed => {
    const sim = StageSim.start(buildStage('act1'), { character: 'sonic', sidekick: true });
    const leader = sim.player, sk = sim.sidekick!, t = sk.player;
    leader.facing = speed > 0 ? 1 : -1;
    leader.x = 2000;
    leader.y = 300;
    leader.xsp = speed;
    t.x = leader.x - 250 * leader.facing;
    t.y = leader.y - 100;
    for (let i = 0; i < 100; i++) {
      leader.x += speed;
      sk.step(leader, NO, sim.level.terrain, false);
      if (i === 0) expect(t.returning).toBe(true);
      if (!t.returning) break;
    }
    expect(t.returning || sk.carryingLeader).toBe(false);
    expect(Math.abs(leader.x - leader.facing * 26 - t.x)).toBeLessThan(22);
  });

  it('inversione in aria durante il richiamo automatico senza presa involontaria', () => {
    const sim = StageSim.start(buildStage('act1'), { character: 'sonic', sidekick: true });
    const leader = sim.player, sk = sim.sidekick!, t = sk.player;
    leader.grounded = false;
    leader.x = 1000;
    leader.y = 300;
    leader.facing = -1;
    leader.xsp = -12;
    t.x = 1004;
    t.y = 260;
    t.grounded = false;
    t.flying = t.returning = true;
    sk.step(leader, NO, sim.level.terrain, false);
    expect(sk.carryingLeader || leader.carriedByTails).toBe(false);
    expect(leader.x).toBe(1000);
    expect(t.x).toBeCloseTo(1006.2);
  });

  it('il rientro del secondo giocatore conserva la propria velocità', () => {
    const sim = StageSim.start(buildStage('act1'), { character: 'sonic', sidekick: true });
    const leader = sim.player, sk = sim.sidekick!, t = sk.player;
    leader.x = 1000;
    leader.xsp = 12;
    t.x = 760;
    t.rescueRequested = true;
    sk.step(leader, NO, sim.level.terrain, false, { ...NO, right: true });
    expect(sk.playerTwo && t.returning).toBe(true);
    expect(t.x).toBe(765.5);
  });

  describe('un Act dopo l\'altro (nextAct): il gioco non tiene copie di livello, eroe, Tails, camera e punteggio', () => {
    const played = (sidekick = true) => {
      const sim = StageSim.start(buildStage('act1'), { character: 'sonic', sidekick, emeralds: 7 });
      for (let i = 0; i < 120; i++) sim.step({ ...NO_INPUT, right: true });
      Object.assign(sim.state, { score: 4200, lives: 5, rings: 37, nextLifeRings: 200, timeFrames: 900, actClear: true });
      sim.player.shield = 'flame';
      sim.player.speedShoesTimer = 300;
      sim.camera.lockArena(10, 20, 30);
      sim.bossActive = true;
      return sim;
    };

    it('partita nuova: punteggio, vite, anelli e potenziamenti da capo, stesso eroe e stessa camera sul livello nuovo', () => {
      const old = played();
      const level = buildStage('ruins');
      const next = old.nextAct(level, { character: 'tails', sidekick: false, start: { rings: 10, invulnFrames: 120 } });
      expect(next.level).toBe(level);
      expect(next.player).toBe(old.player);
      expect(next.camera).toBe(old.camera);
      expect(next.sidekick).toBeNull();
      expect(next.state).toEqual({ ...freshStageState(level, 10) });
      expect(next.player.character).toBe('tails');
      expect(next.player).toMatchObject({ x: level.spawnX, y: level.spawnY, shield: 'none', speedShoesTimer: 0, invulnTimer: 120, gsp: 0 });
      expect(next.camera.arenaLocked).toBe(false);
      expect(next.camera.zones).toBe(level.objects.cameraZones);
      expect(next.bossActive).toBe(false);
    });

    it('la partita continua: restano punteggio, vite e potenziamenti; anelli, tempo e punto di rinascita no', () => {
      const old = played();
      const level = buildStage('ruins');
      const next = old.nextAct(level, { character: 'sonic', sidekick: true, progress: old.state, keepPowers: true });
      expect(next.state).toEqual({ ...freshStageState(level), score: 4200, lives: 5 });
      expect(next.player).toMatchObject({ shield: 'flame', speedShoesTimer: 300, gsp: 0, invulnTimer: 0 });
      expect(next.sidekick?.player.x).toBe(level.spawnX - 24);
    });

    it('da una partita salvata: punteggio e vite del salvataggio, senza i potenziamenti della partita di prima', () => {
      const next = played().nextAct(buildStage('ruins'), { character: 'sonic', sidekick: false, progress: { score: 900, lives: 2 } });
      expect(next.state).toMatchObject({ score: 900, lives: 2, rings: 0 });
      expect(next.player).toMatchObject({ shield: 'none', speedShoesTimer: 0 });
    });

    it('dall\'Act 1 all\'Act 2 di corsa: restano anche gli anelli e si entra a 6 px per frame, con Tails dietro', () => {
      const old = played();
      const level = buildStage('act2');
      const next = old.nextAct(level, { character: 'sonic', sidekick: true, progress: old.state, keepPowers: true, running: true });
      expect(next.state).toEqual({ ...freshStageState(level, 37), nextLifeRings: 200, score: 4200, lives: 5 });
      expect(next.player).toMatchObject({ gsp: 6, xsp: 6, facing: 1, shield: 'flame' });
      // Tails parte 24 px dietro l'eroe; di corsa, altri 24
      expect(next.sidekick?.player.x).toBe(level.spawnX - 48);
    });

    it('gli smeraldi della partita valgono anche nell\'Act dopo; lo stesso Act rifatto è identico', () => {
      const run = () => {
        const sim = played().nextAct(buildStage('act1'), { character: 'sonic', sidekick: true, start: { rings: 50, invulnFrames: 0 } });
        sim.step({ ...NO_INPUT });
        for (let i = 0; i < 40; i++) sim.step({ ...NO_INPUT });
        sim.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true });
        for (let i = 0; i < 10; i++) sim.step({ ...NO_INPUT, jumpHeld: true });
        sim.step({ ...NO_INPUT, jumpPressed: true, jumpHeld: true });
        const isSuper = sim.player.isSuper;
        for (let i = 0; i < 300; i++) sim.step({ ...NO_INPUT, right: true });
        return { isSuper, x: sim.player.x, y: sim.player.y, camX: sim.camera.x, rings: sim.state.rings, tails: sim.sidekick?.player.x };
      };
      const a = run();
      expect(a.isSuper).toBe(true);
      expect(run()).toEqual(a);
    });
  });
});
