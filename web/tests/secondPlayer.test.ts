import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAMERA_PARTNER_X, CAMERA_PARTNER_Y } from '../src/engine/camera';
import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { P2_DOWN_FRAMES, P2_IDLE_FRAMES, P2_OFFSCREEN_FRAMES, TailsSidekick } from '../src/engine/sidekick';
import { TILE } from '../src/engine/tiles';
import {
  DEFAULT_BINDINGS,
  DEFAULT_PLAYER2_KEYS,
  Player2Keys,
  cloneBindings,
  clonePlayer2Keys,
  heroActionWithoutKeys,
  loadPlayer2Keys,
  rebind,
  rebindPlayer2,
  sanitizePlayer2Keys,
  savePlayer2Keys,
} from '../src/game/accessibility';
import {
  CONTROLS_LAYOUT,
  CONTROLS_ROWS,
  PLAYER2_ROWS,
  activateControlsRow,
  activatePlayer2Row,
  capturePlayer2Key,
  controlsRows,
  controlsTabAt,
  createControlsState,
  showControlsPage,
} from '../src/game/controlsScreen';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { InputManager } from '../src/game/input';
import { createBlankCustomLevel } from '../src/game/levelSerializer';
import { type BossObj, VINE_HANG_OFFSET } from '../src/game/objectTypes';
import { LevelObjects, resetBoss } from '../src/game/objects';
import { registerBadnikPlugin } from '../src/game/plugins';
import { StageSim } from '../src/game/stageSim';
import { ZONE_BOSS_KINDS } from '../src/game/zoneBosses';
import { NO_INPUT, freshState } from './kit';

registerBuiltinPlugins();

const T = TILE_SIZE;
const FLOOR_Y = 26 * T;
const LEFT = { ...NO_INPUT, left: true };
const RIGHT = { ...NO_INPUT, right: true };
const UP = { ...NO_INPUT, up: true };
const JUMP = { ...NO_INPUT, jumpPressed: true, jumpHeld: true };

/** Eroe e Tails sul prato vuoto: Tails 28 px dietro l'eroe che guarda a destra, dove il computer lo tiene fermo. */
function duo(leaderX: number) {
  const level = createBlankCustomLevel();
  level.objects = new LevelObjects();
  const y = FLOOR_Y - 20;
  const player = new Player(leaderX, y, 'sonic');
  const sidekick = new TailsSidekick(leaderX - 28 + 24, y);
  const sim = new StageSim({ level, player, sidekick, state: freshState(10, leaderX, y) });
  for (let f = 0; f < 10; f++) sim.step(NO_INPUT);
  expect(sidekick.player.grounded).toBe(true);
  return { sim, tails: sidekick };
}

describe('Tails guidato dal secondo giocatore (Milestone 9, punto 2.3)', () => {
  it('un comando dal secondo gamepad gli dà Tails, che lo guida subito, senza il ritardo e la rincorsa del computer', () => {
    const { sim, tails } = duo(1000);
    const x0 = tails.player.x;
    sim.step(NO_INPUT, false, NO_INPUT);
    expect(tails.playerTwo).toBe(false);
    expect(tails.player.secondPlayer).toBe(false);
    // Il computer lo terrebbe dietro l'eroe; il secondo giocatore lo porta a sinistra dal primo fotogramma
    sim.step(NO_INPUT, false, LEFT);
    expect(tails.playerTwo).toBe(true);
    expect(tails.player.secondPlayer).toBe(true);
    expect(tails.player.xsp).toBeLessThan(0);
    for (let f = 0; f < 30; f++) sim.step(NO_INPUT, false, LEFT);
    expect(tails.player.x).toBeLessThan(x0 - 15);
    // L'eroe è rimasto fermo
    expect(sim.player.x).toBe(1000);
  });

  it('dopo 10 secondi senza comandi lo riprende il computer, che lo riporta dietro all\'eroe', () => {
    const { sim, tails } = duo(1000);
    const home = tails.player.x;
    for (let f = 0; f < 60; f++) sim.step(NO_INPUT, false, LEFT);
    const away = tails.player.x;
    expect(away).toBeLessThan(home - 40);
    for (let f = 1; f < P2_IDLE_FRAMES; f++) sim.step(NO_INPUT, false, NO_INPUT);
    expect(tails.playerTwo).toBe(true);
    // Fermo, il secondo giocatore lo lascia dove l'ha portato
    expect(tails.player.x).toBeLessThan(home - 40);
    sim.step(NO_INPUT, false, NO_INPUT);
    expect(tails.playerTwo).toBe(false);
    expect(tails.player.secondPlayer).toBe(false);
    for (let f = 0; f < 120; f++) sim.step(NO_INPUT, false, NO_INPUT);
    expect(Math.abs(tails.player.x - home)).toBeLessThan(24);
  });

  it('va lontano quanto vuole; fuori dall\'inquadratura per 5 secondi, torna in volo accanto a lui', () => {
    const { sim, tails } = duo(800);
    const t = tails.player;
    let firstOff = -1;
    let rescueAt = -1;
    let farthest = 0;
    for (let f = 0; f < 900; f++) {
      const dx = t.x - sim.player.x;
      if (sim.camera.outOfView(t) && firstOff < 0) firstOff = f;
      // Corre a destra fin oltre 320 px, poi si ferma; dopo il ritorno non tocca più nulla
      sim.step(NO_INPUT, false, dx < 320 && rescueAt < 0 ? RIGHT : NO_INPUT);
      if (rescueAt < 0) farthest = Math.max(farthest, t.x - sim.player.x);
      if (t.flying && rescueAt < 0) rescueAt = f;
    }
    // Il computer lo riporterebbe indietro già a 235 px; il secondo giocatore resta lontano finché non passano 5 secondi
    expect(farthest).toBeGreaterThan(320);
    expect(firstOff).toBeGreaterThan(0);
    expect(rescueAt).toBe(firstOff + P2_OFFSCREEN_FRAMES - 1);
    expect(t.grounded).toBe(true);
    expect(Math.abs(t.x - sim.player.x)).toBeLessThan(40);
  });

  it('se porta l\'eroe guida lui il volo; Su + Salto dell\'eroe non lo chiama', () => {
    // Su + Salto in aria: col computer Tails arriva a prenderlo, col secondo giocatore no
    for (const p2 of [false, true]) {
      const { sim, tails } = duo(1000);
      const pad = p2 ? UP : undefined;
      sim.step(NO_INPUT, false, pad);
      sim.step(JUMP, false, pad);
      for (let f = 0; f < 5; f++) sim.step({ ...NO_INPUT, jumpHeld: true }, false, pad);
      sim.step({ ...NO_INPUT, up: true, jumpPressed: true, jumpHeld: true }, false, pad);
      expect(tails.carryingLeader).toBe(!p2);
    }

    // Tails in volo e l'eroe che gli arriva sotto i piedi: preso; l'eroe tiene sinistra, il secondo giocatore destra
    const { sim, tails } = duo(1000);
    const t = tails.player;
    sim.step(NO_INPUT, false, UP);
    t.x = 1000;
    t.y = FLOOR_Y - 140;
    t.grounded = false;
    t.flying = true;
    t.flyTimer = 480;
    t.xsp = 0;
    t.ysp = 0;
    sim.player.y = t.y + 40;
    sim.player.grounded = false;
    sim.player.ysp = 0;
    sim.step(LEFT, false, RIGHT);
    expect(tails.carryingLeader).toBe(true);
    for (let f = 0; f < 30; f++) sim.step(LEFT, false, RIGHT);
    expect(tails.carryingLeader).toBe(true);
    expect(t.x).toBeGreaterThan(1010);
    expect(sim.player.x).toBe(t.x);
  });

  it('i comandi del secondo gamepad sono bloccati quando lo sono quelli dell\'eroe (cartello del titolo)', () => {
    const { sim, tails } = duo(1000);
    sim.step(NO_INPUT, true, LEFT);
    expect(tails.playerTwo).toBe(false);
    sim.step(NO_INPUT, false, LEFT);
    expect(tails.playerTwo).toBe(true);
  });
});

describe('Gli oggetti e il Tails del secondo giocatore', () => {
  /** Come `duo`, con Tails lontano dall'eroe (160 px a sinistra), a terra, già del secondo giocatore o del computer. */
  function apart(p2 = true) {
    const { sim, tails } = duo(1000);
    const t = tails.player;
    t.x = 840;
    sim.step(NO_INPUT, false, p2 ? { ...NO_INPUT, down: true } : undefined);
    t.gsp = t.xsp = 0;
    expect(t.grounded).toBe(true);
    expect(t.secondPlayer).toBe(p2);
    return { sim, t, tails, objects: sim.level.objects, feet: t.y + t.heightRadius };
  }
  const idle = (sim: StageSim, n = 1) => {
    for (let f = 0; f < n; f++) sim.step(NO_INPUT, false, NO_INPUT);
  };

  it('molla, pedana e bumper lo lanciano; il Tails del computer li attraversa come prima', () => {
    for (const p2 of [true, false]) {
      let c = apart(p2);
      c.objects.springs.push({ x: c.t.x, y: c.feet + 16, dir: 'up', color: 'red', animTimer: 0 });
      idle(c.sim);
      expect(c.t.ysp < -10, `molla ${p2}`).toBe(p2);
      c = apart(p2);
      c.objects.dashPads.push({ x: c.t.x, y: c.feet, dir: -1, cooldown: 0 });
      idle(c.sim);
      expect(c.t.gsp < -10, `pedana ${p2}`).toBe(p2);
      c = apart(p2);
      c.objects.addBumper(c.t.x - 14, c.t.y);
      idle(c.sim);
      expect(c.t.xsp > 5, `bumper ${p2}`).toBe(p2);
    }
  });

  it('le spine e i nemici lo sbalzano via e poi resta protetto: gli anelli e le vite dell\'eroe non si toccano', () => {
    for (const p2 of [true, false]) {
      for (const danger of ['spine', 'nemico', 'colpo', 'fiamma'] as const) {
        const { sim, t, objects, feet } = apart(p2);
        sim.state.rings = 7;
        if (danger === 'spine') {
          t.y -= 40;
          t.grounded = false;
          t.standingOnObject = false;
          objects.spikes.push({ x: t.x, y: feet });
        } else if (danger === 'nemico') {
          objects.enemies.push({ x: t.x + 6, y: t.y, startX: t.x, startY: t.y, vx: 0, patrolRange: 20, kind: 'motobug', alive: true, phase: 0 });
        } else if (danger === 'colpo') {
          objects.projectiles.push({ x: t.x + 4, y: t.y, vx: 0, vy: 0, life: 60 });
        } else {
          objects.addFlameJet(t.x, feet, 100000, 100000, 80, 99000);
        }
        let hurt = false;
        for (let f = 0; f < 40 && !hurt; f++) {
          idle(sim);
          hurt = t.hurt;
        }
        expect(hurt, `${danger} ${p2}`).toBe(p2);
        expect(sim.state.rings, danger).toBe(7);
        expect(sim.player.hurt || sim.player.dead).toBe(false);
        if (!p2) continue;
        expect(sim.cues.some((c) => c.kind === 'sfx' && c.name === 'hurt')).toBe(true);
        expect(objects.rings).toHaveLength(0);
        objects.flameJets.length = objects.spikes.length = 0;
        for (let f = 0; f < 90 && t.hurt; f++) idle(sim);
        expect(t.hurt).toBe(false);
        expect(t.invulnTimer).toBeGreaterThan(60);
        expect(t.dead).toBe(false);
      }
    }
  });

  it('in salto abbatte i nemici e rimbalza; i massi lo fermano; il monitor lo rompe lui ma il premio è dell\'eroe', () => {
    let c = apart();
    c.t.y -= 30;
    c.t.grounded = false;
    c.t.jumping = c.t.rolling = true;
    c.t.ysp = 3;
    c.objects.enemies.push({ x: c.t.x, y: c.t.y + 12, startX: c.t.x, startY: c.t.y, vx: 0, patrolRange: 20, kind: 'chopper', alive: true, phase: 0 });
    idle(c.sim);
    expect(c.objects.enemies[0].alive).toBe(false);
    expect(c.t.ysp).toBeLessThan(0);
    expect(c.sim.state.score).toBe(100);

    c = apart();
    c.objects.rocks.push({ x: c.t.x + 60, y: c.feet });
    for (let f = 0; f < 60; f++) c.sim.step(NO_INPUT, false, RIGHT);
    expect(c.t.x).toBeCloseTo(900 - 20 - c.t.widthRadius, 0);

    for (const kind of ['ring', 'flame'] as const) {
      c = apart();
      const rings = c.sim.state.rings;
      c.objects.monitors.push({ x: c.t.x, y: c.feet, kind, broken: false });
      c.t.y -= 50;
      c.t.grounded = false;
      c.t.jumping = c.t.rolling = true;
      for (let f = 0; f < 30 && !c.objects.monitors[0].broken; f++) idle(c.sim);
      expect(c.objects.monitors[0].broken).toBe(true);
      if (kind === 'ring') expect(c.sim.state.rings).toBe(rings + 10);
      else expect([c.sim.player.shield, c.t.shield]).toEqual(['flame', 'none']);
    }
  });

  it('spinge i blocchi come l\'eroe', () => {
    const { sim, t, objects, feet } = apart();
    objects.addPushBlock(t.x + 40, feet);
    const x0 = objects.pushBlocks[0].x;
    for (let f = 0; f < 60; f++) sim.step(NO_INPUT, false, RIGHT);
    expect(objects.pushBlocks[0].x).toBeGreaterThan(x0 + 15);
    expect(t.pushing).toBe(true);
  });

  it('sott\'acqua respira le bolle e, se resta senza aria, annega e torna in volo; quello del computer non annega', () => {
    for (const p2 of [true, false]) {
      const { sim, t, objects } = apart(p2);
      sim.level.waterLevelY = 0;
      sim.player.shield = 'bubble';
      const hold = p2 ? { ...NO_INPUT, down: true } : undefined;
      sim.step(NO_INPUT, false, hold);
      t.airTimer = 200;
      objects.waterBubbles.push({ x: t.x, y: t.y, baseX: t.x, vy: 0, phase: 0, big: true, life: 100 });
      sim.step(NO_INPUT, false, hold);
      expect(t.airTimer, String(p2)).toBe(1080);
      expect(objects.waterBubbles).toHaveLength(p2 ? 0 : 1);
      t.airTimer = 3;
      let drowned = -1;
      let back = -1;
      for (let f = 0; f < 400; f++) {
        sim.step(NO_INPUT, false, hold);
        if (t.dead && drowned < 0) drowned = f;
        if (drowned >= 0 && t.returning && back < 0) back = f;
      }
      expect(drowned >= 0, String(p2)).toBe(p2);
      if (!p2) continue;
      expect(back - drowned).toBe(P2_DOWN_FRAMES);
      expect(t.dead || t.drowned || t.returning).toBe(false);
      expect(Math.abs(t.x - sim.player.x)).toBeLessThan(60);
      expect([sim.player.dead, sim.state.rings]).toEqual([false, 10]);
    }
  });

  it('mentre torna in volo gli oggetti non lo toccano, e appena arrivato è protetto', () => {
    const { sim, t, objects } = apart();
    t.rescueRequested = true;
    idle(sim);
    expect(t.returning).toBe(true);
    let landed = false;
    for (let f = 0; f < 200 && !landed; f++) {
      objects.projectiles.push({ x: t.x, y: t.y, vx: 0, vy: 0, life: 2 });
      idle(sim);
      landed = !t.returning;
      if (!landed) expect(t.hurt).toBe(false);
    }
    expect(landed).toBe(true);
    expect(t.hurt).toBe(false);
    expect(t.invulnTimer).toBeGreaterThan(100);
  });

  it('una pedana spinge tutti e due anche a pochi fotogrammi l\'uno dall\'altro', () => {
    for (const ahead of [-14, 14]) {
      const { sim, tails } = duo(1000);
      const [p, t] = [sim.player, tails.player];
      sim.level.objects.dashPads.push({ x: 1100, y: FLOOR_Y, dir: 1, cooldown: 0 });
      t.x = p.x + ahead;
      p.gsp = t.gsp = 6;
      let [hero, second] = [0, 0];
      for (let f = 0; f < 40; f++) {
        sim.step(RIGHT, false, RIGHT);
        hero = Math.max(hero, p.gsp);
        second = Math.max(second, t.gsp);
      }
      expect([hero > 13, second > 13], `${ahead}`).toEqual([true, true]);
    }
  });

  it('tubo, aquilone e porta non lo trattengono mentre torna in volo; se lo tenevano, lo lasciano', () => {
    const gimmicks: Array<[string, Record<string, number>]> = [
      ['path-tube', { dx1: 0, dy1: -12, dx2: -20 }],
      ['sea-kite', {}],
      ['door', { height: 12, channel: 1 }],
    ];
    for (const [kind, config] of gimmicks) {
      const { sim, tails } = duo(1000);
      const t = tails.player;
      sim.level.objects.addPluginGimmick(kind, 880, FLOOR_Y - (kind === 'path-tube' ? 30 : 16), config);
      t.x = 760;
      t.rescueRequested = true;
      let frames = 0;
      do sim.step(NO_INPUT, false, UP);
      while (t.returning && ++frames < 200);
      expect(frames, kind).toBeGreaterThan(20);
      expect(frames, kind).toBeLessThan(120);
      expect(Math.abs(t.x - sim.player.x), kind).toBeLessThan(60);
    }
    // Preso dal tubo e poi richiamato: il tubo lo lascia, e tornato si comanda di nuovo
    const { sim, tails } = duo(1000);
    const t = tails.player;
    sim.level.objects.addPluginGimmick('path-tube', 900, FLOOR_Y - 20, { dx1: 0, dy1: -20, speed: 4 });
    t.x = 900;
    sim.step(NO_INPUT, false, UP);
    expect(t.objectControl).toBe(true);
    t.rescueRequested = true;
    for (let f = 0; f < 100; f++) sim.step(NO_INPUT, false, UP);
    expect([t.returning, t.objectControl]).toEqual([false, false]);
    const x = t.x;
    for (let f = 0; f < 30; f++) sim.step(NO_INPUT, false, RIGHT);
    expect(t.x).toBeGreaterThan(x + 10);
  });

  /** Una liana sopra Tails, e lui in aria con le mani alla maniglia. */
  function vineAt(c: ReturnType<typeof apart>, speed = 0.035) {
    c.objects.addVine(c.t.x, c.feet - 220, 96, 0.85, speed);
    const v = c.objects.vines[0];
    c.t.grounded = false;
    c.t.y = v.y + VINE_HANG_OFFSET;
    return v;
  }

  it('si appende alla liana, oscilla con lei e salta via; il Tails del computer la attraversa', () => {
    for (const p2 of [true, false]) {
      const c = apart(p2);
      const v = vineAt(c);
      idle(c.sim);
      expect(c.t.vineHold !== null, `liana ${p2}`).toBe(p2);
      expect(c.sim.player.vineHold).toBeNull();
      if (!p2) continue;
      let widest = 0;
      for (let f = 0; f < 90 || !(c.t.vineHold!.vx > 2.4); f++) {
        idle(c.sim);
        expect([c.t.x, c.t.y]).toEqual([v.x, v.y + VINE_HANG_OFFSET]);
        widest = Math.max(widest, Math.abs(v.x - v.pivotX));
      }
      expect(widest).toBeGreaterThan(50);
      // La posa di chi si tiene: Tails non ha «grab» e guarda in su, come da un aquilone
      expect(c.tails.currentAnim.sprite).toBe('spr_tails_bounce');
      c.sim.step(NO_INPUT, false, JUMP);
      expect(c.t.vineHold).toBeNull();
      expect(c.t.xsp).toBeGreaterThan(2.4);
      expect(c.t.ysp).toBeLessThan(-4);
      // Andando avanti non la riprende e atterra; restando fermo la ritroverebbe al ritorno, come l'eroe
      const x = c.t.x;
      for (let f = 0; f < 110; f++) {
        c.sim.step(NO_INPUT, false, RIGHT);
        expect(c.t.vineHold).toBeNull();
      }
      expect(c.t.grounded).toBe(true);
      expect(c.t.x).toBeGreaterThan(x + 150);
    }
  });

  it('alla stessa liana si tengono in due, e ognuno la lascia per conto suo', () => {
    const c = apart();
    const v = vineAt(c);
    const p = c.sim.player;
    p.x = v.x;
    p.y = v.y + VINE_HANG_OFFSET;
    p.grounded = false;
    idle(c.sim, 3);
    expect([p.vineHold !== null, c.t.vineHold !== null]).toEqual([true, true]);
    c.sim.step(JUMP, false, NO_INPUT);
    expect([p.vineHold !== null, c.t.vineHold !== null]).toEqual([false, true]);
    idle(c.sim, 5);
    expect([c.t.x, c.t.y]).toEqual([v.x, v.y + VINE_HANG_OFFSET]);
    c.sim.step(NO_INPUT, false, JUMP);
    expect(c.t.vineHold).toBeNull();
  });

  it('la liana lo lascia se lo colpiscono, se torna in volo o se lo riprende il computer', () => {
    for (const why of ['colpo', 'ritorno', 'computer'] as const) {
      const c = apart();
      vineAt(c, 0);
      idle(c.sim, 2);
      expect(c.t.vineHold, why).not.toBeNull();
      if (why === 'colpo') c.objects.projectiles.push({ x: c.t.x, y: c.t.y, vx: 0, vy: 0, life: 4 });
      else if (why === 'ritorno') c.t.rescueRequested = true;
      else idle(c.sim, P2_IDLE_FRAMES);
      idle(c.sim, 2);
      expect(c.t.vineHold, why).toBeNull();
      idle(c.sim, 240);
      expect([c.t.returning, c.t.hurt, c.t.grounded], why).toEqual([false, false, true]);
      // Tornato dall'eroe, non è rimasto legato alla liana
      if (why !== 'colpo') expect(Math.abs(c.t.x - c.sim.player.x), why).toBeLessThan(60);
    }
  });

  it('chi è portato da un altro oggetto non è della liana, e al bordo dell\'arena di un boss si perde la presa', () => {
    // Portato da un aquilone o da un tubo ci passa attraverso
    const c = apart();
    vineAt(c, 0);
    c.t.objectControl = true;
    idle(c.sim, 3);
    expect(c.t.vineHold).toBeNull();
    // Preso mentre era appeso, la liana lo lascia e non lo sposta più
    const d = apart();
    const w = vineAt(d);
    idle(d.sim, 2);
    expect(d.t.vineHold).not.toBeNull();
    d.t.objectControl = true;
    d.t.x = w.x + 40;
    const at = [d.t.x, d.t.y];
    for (let f = 0; f < 5; f++) {
      idle(d.sim);
      expect([d.t.vineHold, d.t.x, d.t.y]).toEqual([null, ...at]);
    }
    // Il bordo dell'arena: cade dritto invece di restare staccato dalla maniglia
    for (const who of ['tails', 'eroe'] as const) {
      const e = apart();
      const u = vineAt(e, 0);
      const a = who === 'tails' ? e.t : e.sim.player;
      a.x = u.x;
      a.y = u.y + VINE_HANG_OFFSET;
      a.grounded = false;
      idle(e.sim);
      expect(a.vineHold, who).not.toBeNull();
      const objects = e.objects as unknown as { keepInArena(b: unknown, actors: unknown[]): void };
      const actors = who === 'tails' ? [e.sim.player, a] : [a];
      objects.keepInArena({ arenaMinX: u.x - 212, arenaMaxX: u.x + 212 }, [a]);
      expect(a.vineHold, who).not.toBeNull();
      objects.keepInArena({ arenaMinX: u.x + 8 - 12, arenaMaxX: u.x + 400 }, actors);
      expect([a.vineHold, a.x], who).toEqual([null, u.x + 8]);
      const y = a.y;
      idle(e.sim, 10);
      expect(a.vineHold, who).toBeNull();
      expect(a.y, who).toBeGreaterThan(y);
    }
  });

  it('in volo non strappa l\'eroe da una liana, e portandolo non ci si appende', () => {
    const c = apart();
    const v = vineAt(c, 0);
    const p = c.sim.player;
    p.x = v.x;
    p.y = v.y + VINE_HANG_OFFSET;
    p.grounded = false;
    c.t.vineCooldown = 60;
    idle(c.sim);
    expect(p.vineHold).not.toBeNull();
    // Tails gli arriva sopra, dove di solito lo prenderebbe
    c.t.x = v.x;
    c.t.y = p.y - 40;
    c.t.ysp = 0;
    c.t.flying = true;
    c.t.flyTimer = 300;
    for (let f = 0; f < 30; f++) {
      idle(c.sim);
      expect([p.carriedByTails, c.tails.carryingLeader, p.x, p.y]).toEqual([false, false, v.x, v.y + VINE_HANG_OFFSET]);
    }
    // Mentre porta l'eroe la maniglia gli passa fra le mani
    const d = apart();
    vineAt(d, 0);
    d.t.carryingPartner = true;
    d.objects.update(d.sim.player, d.sim.level.terrain, d.sim.state, undefined, d.t);
    expect(d.t.vineHold).toBeNull();
  });

  it('un nemico dei plugin può ferire Tails con un\'arma sua, e senza bersaglio ferisce l\'eroe', () => {
    registerBadnikPlugin({
      kind: 'prova-frusta',
      label: 'Frusta',
      hitboxRadius: 4,
      create: (x, y) => ({ x, y, vx: 0, vy: 0, alive: true, data: {} }),
      step: (e, ctx) => {
        for (const a of ctx.players ?? [ctx.player]) if (Math.abs(a.x - e.x) < 60) ctx.damagePlayer(e.x, false, a);
      },
      draw: () => {},
    });
    for (const p2 of [true, false]) {
      const c = apart(p2);
      c.objects.addPluginBadnik('prova-frusta', c.t.x + 50, c.t.y - 60);
      idle(c.sim);
      expect([c.t.hurt, c.sim.player.hurt], `frusta ${p2}`).toEqual([p2, false]);
      const d = apart(p2);
      d.objects.addPluginBadnik('prova-frusta', d.sim.player.x + 50, d.sim.player.y - 60);
      idle(d.sim);
      expect([d.t.hurt, d.sim.player.hurt], `eroe ${p2}`).toEqual([false, true]);
    }
  });

  it('spingendo un blocco non schiaccia l\'eroe contro un muro; se ha posto, lo sposta', () => {
    for (const wall of [true, false]) {
      const { sim, tails } = duo(1000);
      const [p, t] = [sim.player, tails.player];
      if (wall) for (let ty = 20; ty < 26; ty++) sim.level.terrain.setTile(64, ty, TILE.DIRT_FULL, 'solid');
      const face = 64 * T;
      p.x = face - p.widthRadius - 1;
      sim.level.objects.addPushBlock(p.x - p.widthRadius - 17, FLOOR_Y);
      const block = sim.level.objects.pushBlocks[0];
      const from = block.x;
      t.x = block.x - 40;
      for (let f = 0; f < 120; f++) {
        sim.step(NO_INPUT, false, RIGHT);
        if (wall) expect(p.x + p.widthRadius, `f${f}`).toBeLessThanOrEqual(face + 1);
      }
      if (wall) expect(block.x - from).toBeLessThan(3);
      else expect(block.x - from).toBeGreaterThan(40);
    }
  });

  it('sott\'acqua un monitor di fuoco rotto da Tails non toglie la bolla all\'eroe', () => {
    for (const [kind, shield] of [['flame', 'bubble'], ['lightning', 'bubble'], ['bubble', 'bubble']] as const) {
      const { sim, tails } = duo(1000);
      sim.level.waterLevelY = 0;
      sim.player.shield = 'bubble';
      const t = tails.player;
      sim.level.objects.monitors.push({ x: 1200, y: FLOOR_Y, kind, broken: false });
      t.x = 1160;
      t.gsp = 6;
      t.rolling = true;
      for (let f = 0; f < 30; f++) sim.step(NO_INPUT, false, UP);
      expect(sim.level.objects.monitors.at(-1)!.broken, kind).toBe(true);
      expect(sim.player.shield, kind).toBe(shield);
    }
  });

  it('colpito mentre porta l\'eroe, lo lascia', () => {
    const { sim, tails } = duo(1000);
    const t = tails.player;
    sim.step(NO_INPUT, false, UP);
    t.x = 1000;
    t.y = FLOOR_Y - 160;
    t.grounded = false;
    t.flying = true;
    t.flyTimer = 480;
    sim.player.y = t.y + 40;
    sim.player.grounded = false;
    sim.step(NO_INPUT, false, UP);
    expect(tails.carryingLeader).toBe(true);
    sim.level.objects.projectiles.push({ x: t.x, y: t.y - 8, vx: 0, vy: 0, life: 9 });
    t.flying = true;
    // Un colpo da sotto o di lato: quello da sopra lo devia l'elica
    sim.level.objects.projectiles[0].x = t.x + 12;
    idle(sim);
    expect(t.hurt).toBe(true);
    idle(sim);
    expect(tails.carryingLeader).toBe(false);
    expect(sim.player.carriedByTails).toBe(false);
    expect(sim.player.hurt).toBe(false);
  });

  it('ogni boss: in attacco gli toglie un colpo, fermo viene colpito; l\'eroe non perde niente', () => {
    const kinds: BossObj['kind'][] = ['giganorbi', 'eggmobile', 'eggmobile_laser', 'eggmobile_flame', 'eggmobile_hammer', ...ZONE_BOSS_KINDS];
    for (const kind of kinds) {
      for (const attack of [true, false]) {
        const { sim, t, objects } = apart();
        const boss = {
          name: 'prova', kind, x: 900, y: 0, homeX: 900, homeY: FLOOR_Y - 112, arenaMinX: 700, arenaMaxX: 1100, triggerX: 700,
          hp: 8, maxHp: 8, spikeCount: 4, spikeOrbitAngle: 0,
        } as unknown as BossObj;
        resetBoss(boss);
        boss.state = 'active';
        boss.y = boss.homeY;
        objects.boss = boss;
        idle(sim);
        t.hurt = false;
        t.invulnTimer = 0;
        t.x = boss.x;
        t.y = boss.y - 10;
        t.grounded = false;
        t.xsp = t.ysp = 0;
        t.jumping = t.rolling = attack;
        const hp = boss.hp;
        idle(sim);
        expect(boss.hp, `${kind} ${attack}`).toBe(attack ? hp - 1 : hp);
        expect(t.hurt, `${kind} ${attack}`).toBe(!attack);
        expect([sim.state.rings, sim.player.hurt]).toEqual([10, false]);
      }
    }
  });

  it('nell\'arena del boss resta dentro come l\'eroe; rimasto molto più indietro non ci viene trascinato', () => {
    const { sim, t, objects } = apart();
    const boss = { name: 'prova', kind: 'eggmobile', homeX: 1000, homeY: FLOOR_Y - 112, arenaMinX: 830, arenaMaxX: 1200, triggerX: 830, hp: 8, maxHp: 8, spikeCount: 4 } as unknown as BossObj;
    resetBoss(boss);
    objects.boss = boss;
    for (let f = 0; f < 60; f++) sim.step(NO_INPUT, false, LEFT);
    expect(t.x).toBe(842);
    t.x = 700;
    for (let f = 0; f < 5; f++) sim.step(NO_INPUT, false, LEFT);
    expect(t.x).toBeLessThan(701);
  });

  it('il salto premuto durante il fermo di un colpo forte vale appena il gioco riparte', () => {
    const { sim, t } = apart();
    sim.hitstopFrames = 2;
    sim.step(NO_INPUT, false, JUMP);
    sim.step(NO_INPUT, false, { ...NO_INPUT, jumpHeld: true });
    expect(t.grounded).toBe(true);
    sim.step(NO_INPUT, false, { ...NO_INPUT, jumpHeld: true });
    expect(t.jumping).toBe(true);
    expect(sim.cues.some((c) => c.kind === 'sfx' && c.name === 'jump')).toBe(true);
  });
});

describe('La camera per due', () => {
  /** Eroe fermo a 1000, Tails del secondo giocatore spostato di (dx, dy) e tenuto lì, `n` fotogrammi. */
  function held(dx: number, dy: number, n = 200, p2 = true) {
    const { sim, tails } = duo(1000);
    const t = tails.player;
    const y = sim.player.y;
    for (let f = 0; f < n; f++) {
      sim.step(NO_INPUT, false, p2 ? { ...NO_INPUT, up: true } : undefined);
      t.x = sim.player.x + dx;
      t.y = y + dy;
      t.ysp = t.xsp = t.gsp = 0;
      t.rescueRequested = t.returning = false;
    }
    const on = (a: { x: number; y: number }) => a.x > sim.camera.x && a.x < sim.camera.x + SCREEN_WIDTH && a.y > sim.camera.y && a.y < sim.camera.y + SCREEN_HEIGHT;
    return { sim, t, both: on(t) && on(sim.player) };
  }

  it('si sposta verso Tails, metà della distanza e non oltre il limite, e li tiene dentro tutti e due', () => {
    const base = held(0, 0, 200, false).sim.camera.x;
    expect(held(80, 0).sim.camera.x - base).toBeCloseTo(40, 0);
    expect(held(-250, 0).sim.camera.partnerX).toBe(-CAMERA_PARTNER_X);
    expect(held(0, -140).sim.camera.partnerY).toBe(-CAMERA_PARTNER_Y);
    // A 250 px di lato con la camera solo sull'eroe sarebbe fuori (mezzo schermo è 212)
    for (const [dx, dy] of [[250, 0], [-250, 0], [200, -140], [0, -140]]) expect(held(dx, dy).both, `${dx} ${dy}`).toBe(true);
  });

  it('col computer, da soli, o con Tails troppo lontano segue solo l\'eroe', () => {
    const base = held(0, 0, 200, false).sim.camera;
    expect(held(80, 0, 200, false).sim.camera.x).toBe(base.x);
    const far = held(400, 0).sim.camera;
    expect([far.partnerX, far.x]).toEqual([0, base.x]);
  });

  it('se l\'eroe corre e Tails resta indietro guarda avanti; non fa mai uno scatto', () => {
    const { sim, tails } = duo(1000);
    const t = tails.player;
    // Tails fermo indietro: la camera va verso di lui; poi l'eroe parte di corsa
    t.x = 860;
    for (let f = 0; f < 120; f++) sim.step(NO_INPUT, false, UP);
    expect(sim.camera.partnerX).toBeLessThan(-50);
    let x = sim.camera.x;
    let v = 0;
    for (let f = 0; f < 200; f++) {
      sim.step(RIGHT, false, UP);
      const step = sim.camera.x - x;
      expect(Math.abs(step - v)).toBeLessThan(4);
      v = step;
      x = sim.camera.x;
    }
    expect(sim.player.gsp).toBeGreaterThan(5.2);
    expect(sim.camera.partnerX).toBe(0);
    expect(sim.camera.lookAhead).toBe(44);
  });
});

describe('Il secondo gamepad (InputManager)', () => {
  type Pad = { axes: number[]; buttons: Array<{ pressed: boolean }> };
  const pad = (axX: number, jump: boolean): Pad => ({
    axes: [axX, 0],
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 0 && jump })),
  });
  const g = globalThis as unknown as { window?: unknown };
  const hadWindow = 'window' in g;
  const oldWindow = g.window;
  afterEach(() => {
    if (hadWindow) g.window = oldWindow;
    else delete g.window;
    vi.unstubAllGlobals();
  });

  it('il primo gamepad collegato guida l\'eroe, il secondo Tails; con un solo gamepad il secondo giocatore non c\'è', () => {
    g.window = { addEventListener: () => {} };
    let pads: Array<Pad | null> = [null, pad(1, false), null, pad(-1, true)];
    vi.stubGlobal('navigator', { getGamepads: () => pads });
    const input = new InputManager();
    const p1 = input.poll();
    expect(p1.right).toBe(true);
    expect(p1.left).toBe(false);
    expect(p1.jumpHeld).toBe(false);
    const p2 = input.pollPlayer2();
    expect(input.secondGamepadConnected).toBe(true);
    expect(p2.left).toBe(true);
    expect(p2.right).toBe(false);
    expect(p2.jumpPressed).toBe(true);
    // Il salto tenuto non è una nuova pressione
    expect(input.pollPlayer2().jumpPressed).toBe(false);
    expect(input.pollPlayer2().jumpHeld).toBe(true);
    pads = [pad(0, true), null];
    expect(input.poll().jumpHeld).toBe(true);
    const none = input.pollPlayer2();
    expect(input.secondGamepadConnected).toBe(false);
    expect(none.left || none.right || none.up || none.down || none.jumpHeld || none.jumpPressed).toBe(false);
  });
});

describe('Il secondo giocatore sulla stessa tastiera', () => {
  type KeyListener = (e: unknown) => void;
  const listeners = new Map<string, KeyListener>();
  const press = (code: string, down = true) =>
    listeners.get(down ? 'keydown' : 'keyup')?.({ code, repeat: false, target: null, preventDefault: () => {} });
  const g = globalThis as { window?: unknown };
  const hadWindow = 'window' in g;
  const oldWindow = g.window;
  afterEach(() => {
    if (hadWindow) g.window = oldWindow;
    else delete g.window;
    vi.unstubAllGlobals();
    listeners.clear();
  });
  function keyboard(p2: Player2Keys): InputManager {
    g.window = { addEventListener: (type: string, cb: KeyListener) => listeners.set(type, cb) };
    vi.stubGlobal('navigator', { getGamepads: () => [] });
    const input = new InputManager();
    input.setPlayer2Keys(p2);
    return input;
  }
  const ON: Player2Keys = { ...clonePlayer2Keys(DEFAULT_PLAYER2_KEYS), enabled: true };

  it('di serie è spento: WASD muove l\'eroe anche in due e Tails non ha tasti', () => {
    const input = keyboard(DEFAULT_PLAYER2_KEYS);
    input.playingDuo = true;
    press('KeyD');
    press('KeyG');
    expect(input.poll().right).toBe(true);
    const p2 = input.pollPlayer2();
    expect(p2.right || p2.jumpHeld).toBe(false);
  });

  it('acceso, giocando in due: WASD e G sono di Tails, frecce e Spazio dell\'eroe, tutti insieme', () => {
    const input = keyboard(ON);
    input.playingDuo = true;
    press('KeyA');
    press('KeyG');
    press('ArrowRight');
    let p1 = input.poll();
    let p2 = input.pollPlayer2();
    expect([p1.left, p1.right, p1.jumpHeld]).toEqual([false, true, false]);
    expect([p2.left, p2.right, p2.jumpPressed]).toEqual([true, false, true]);
    // Il salto tenuto non è una nuova pressione; l'eroe salta per conto suo
    press('Space');
    p1 = input.poll();
    p2 = input.pollPlayer2();
    expect(p1.jumpPressed).toBe(true);
    expect([p2.jumpHeld, p2.jumpPressed]).toEqual([true, false]);
    press('KeyG', false);
    expect(input.pollPlayer2().jumpHeld).toBe(false);
  });

  it('nei menu, in pausa e da soli (`playingDuo` falso) WASD torna all\'eroe e Tails non riceve niente', () => {
    const input = keyboard(ON);
    press('KeyS');
    expect(input.poll().down).toBe(true);
    expect(input.pollPlayer2().down).toBe(false);
  });

  it('aperta la pausa, i tasti che Tails teneva giù non scelgono nel menu finché non si alzano', () => {
    const input = keyboard(ON);
    input.playingDuo = true;
    press('KeyS');
    press('KeyG');
    press('ArrowUp');
    input.poll();
    input.playingDuo = false; // pausa
    for (let f = 0; f < 60; f++) {
      const p = input.poll();
      expect([p.down, p.downRepeat, p.startPressed]).toEqual([false, false, false]);
      expect(p.up).toBe(true); // i tasti dell'eroe continuano a valere
      press('KeyS'); // ripetizione automatica del tasto
    }
    press('KeyS', false);
    press('KeyS');
    expect(input.poll().downPressed).toBe(true);
    // Tornati a giocare, Tails li ha di nuovo
    input.playingDuo = true;
    input.poll();
    expect(input.pollPlayer2().down).toBe(true);
  });

  it('ripristinando i tasti dell\'eroe tornano di serie anche quelli di Tails, se li urtano', () => {
    const state = createControlsState();
    state.selectedIndex = CONTROLS_ROWS.indexOf('reset');
    const clash: Player2Keys = { enabled: true, keys: { left: 'ArrowLeft', right: 'KeyA', up: 'KeyW', down: 'KeyS', jump: 'KeyG' } };
    expect(heroActionWithoutKeys(DEFAULT_BINDINGS, clash)).toBe('left');
    expect(activateControlsRow(state, clash).player2).toEqual(ON);
    // Se non si urtano, o a tastiera in due spenta, quelli di Tails restano i suoi
    expect(activateControlsRow(state, ON).player2).toBeUndefined();
    expect(activateControlsRow(state, { ...clash, enabled: false }).player2).toBeUndefined();
  });

  it('con l\'eroe solo su A e D i tasti di Tails si cambiano uno per volta', () => {
    const hero = { ...cloneBindings(DEFAULT_BINDINGS), left: ['KeyA'], right: ['KeyD'] };
    const first = rebindPlayer2(DEFAULT_PLAYER2_KEYS, hero, 'left', 'KeyJ');
    expect(first.ok).toBe(true);
    const second = rebindPlayer2((first as { player2: Player2Keys }).player2, hero, 'right', 'KeyL');
    expect(second.ok || (second as { reason: string }).reason === 'reserved').toBe(true);
    // Ma non se ne tolgono altri
    expect(rebindPlayer2((first as { player2: Player2Keys }).player2, { ...hero, up: ['ArrowUp'] }, 'jump', 'ArrowUp')).toMatchObject({ ok: false, reason: 'hero-last-key', action: 'up' });
  });

  it('i tasti di Tails si cambiano, si scambiano fra loro e non tolgono all\'eroe l\'ultimo tasto di un\'azione', () => {
    const c = rebindPlayer2(ON, DEFAULT_BINDINGS, 'jump', 'KeyV');
    expect(c.ok && c.player2.keys.jump).toBe('KeyV');
    const swap = rebindPlayer2(ON, DEFAULT_BINDINGS, 'jump', 'KeyA');
    expect(swap.ok && [swap.player2.keys.jump, swap.player2.keys.left, swap.swappedWith]).toEqual(['KeyA', 'KeyG', 'left']);
    expect(rebindPlayer2(ON, DEFAULT_BINDINGS, 'jump', 'KeyP')).toEqual({ ok: false, reason: 'hero-last-key', action: 'pause' });
    expect(rebindPlayer2(ON, DEFAULT_BINDINGS, 'jump', 'KeyR')).toEqual({ ok: false, reason: 'reserved' });
    // Anche dall'altra parte: l'eroe con SU solo su W lascerebbe SU a Tails
    const hero = { ...DEFAULT_BINDINGS, up: ['KeyW'] };
    expect(heroActionWithoutKeys(hero, ON)).toBe('up');
    expect(rebind({ ...DEFAULT_BINDINGS, up: ['ArrowUp'] }, 'jump', 'ArrowUp').ok).toBe(false);
    expect(rebind({ ...DEFAULT_BINDINGS, up: ['ArrowUp', 'KeyW'] }, 'jump', 'ArrowUp', ON)).toEqual({ ok: false, reason: 'player2-keys', action: 'up' });
    expect(rebind({ ...DEFAULT_BINDINGS, up: ['ArrowUp', 'KeyW'] }, 'jump', 'ArrowUp', DEFAULT_PLAYER2_KEYS).ok).toBe(true);
  });

  it('si salva; dati guasti o doppi tornano ai tasti di serie, e senza tasti per l\'eroe si spegne', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    const custom = { enabled: true, keys: { ...ON.keys, jump: 'KeyV' } };
    savePlayer2Keys(custom, storage);
    expect(loadPlayer2Keys(DEFAULT_BINDINGS, storage)).toEqual(custom);
    expect(loadPlayer2Keys({ ...DEFAULT_BINDINGS, up: ['KeyW'] }, storage).enabled).toBe(false);
    savePlayer2Keys(DEFAULT_PLAYER2_KEYS, storage);
    expect(data.size).toBe(0);
    for (const bad of [null, 3, { enabled: 'sì' }, { enabled: true, keys: { ...ON.keys, up: 'KeyA' } }, { enabled: true, keys: { left: 'F1' } }]) {
      expect(sanitizePlayer2Keys(bad).keys).toEqual(DEFAULT_PLAYER2_KEYS.keys);
    }
    data.set('sonic-spg-keys2-v1', '{rotto');
    expect(loadPlayer2Keys(DEFAULT_BINDINGS, storage)).toEqual(DEFAULT_PLAYER2_KEYS);
  });

  it('la pagina di Tails nella schermata TASTI: si apre, accende, cambia un tasto e ripristina', () => {
    const st = createControlsState();
    expect(controlsTabAt(CONTROLS_LAYOUT.right - 20, CONTROLS_LAYOUT.tabTop + 4)).toBe('tails');
    expect(controlsTabAt(CONTROLS_LAYOUT.left + 20, CONTROLS_LAYOUT.tabTop + 4)).toBe('hero');
    expect(controlsTabAt(CONTROLS_LAYOUT.left + 20, CONTROLS_LAYOUT.top)).toBeNull();
    expect(showControlsPage(st, 'tails')).toBe(true);
    expect(showControlsPage(st, 'tails')).toBe(false);
    expect(controlsRows('tails')).toHaveLength(controlsRows('hero').length);
    const on = activatePlayer2Row(st, DEFAULT_PLAYER2_KEYS, DEFAULT_BINDINGS);
    expect(on.kind === 'toggle' && on.player2?.enabled).toBe(true);
    // Eroe con SU solo su W: accenderla lo lascerebbe senza SU
    expect(activatePlayer2Row(st, DEFAULT_PLAYER2_KEYS, { ...DEFAULT_BINDINGS, up: ['KeyW'] })).toEqual({ kind: 'toggle', player2: undefined });
    expect(st.messageTone).toBe('warn');
    st.selectedIndex = PLAYER2_ROWS.indexOf('jump');
    expect(activatePlayer2Row(st, ON, DEFAULT_BINDINGS).kind).toBe('capture');
    expect(showControlsPage(st, 'hero')).toBe(false);
    expect(capturePlayer2Key(st, ON, DEFAULT_BINDINGS, 'KeyV')?.keys.jump).toBe('KeyV');
    expect(st.capturing).toBeNull();
    st.selectedIndex = PLAYER2_ROWS.indexOf('reset');
    expect(activatePlayer2Row(st, { enabled: true, keys: { ...ON.keys, jump: 'KeyV' } }, DEFAULT_BINDINGS).player2).toEqual(ON);
    st.selectedIndex = PLAYER2_ROWS.indexOf('back');
    expect(activatePlayer2Row(st, ON, DEFAULT_BINDINGS).kind).toBe('back');
  });
});
