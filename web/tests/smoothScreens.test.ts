import { describe, expect, it } from 'vitest';
import {
  FrameInterpolator,
  type Positioned,
  bonusHero,
  bonusStageTargets,
  counterView,
  lerpPoint,
  pointView,
  specialStageTargets,
} from '../src/engine/frameInterp';
import { BonusStage } from '../src/game/bonusStage';
import { SpecialStage } from '../src/game/specialStage';
import { SpriteAtlas } from '../src/gfx/pixelAtlas';
import { PixelRenderer } from '../src/gfx/renderer';
import { NO_INPUT } from './kit';

/**
 * Menu e stage speciali sugli schermi oltre 60 Hz: fra un passo e l'altro si disegna a metà strada, senza toccare il
 * gioco e senza finire su mezzi pixel.
 */
interface Drawn {
  op: string;
  name: string;
  n: number[];
}

/** Una tela che scrive che cosa le si disegna, e sprite finti tutti uguali. */
function recorder() {
  const drawn: Drawn[] = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(
    {},
    {
      get: (_t, k: string) => {
        if (k in state) return state[k];
        if (k.startsWith('create')) return () => ({ addColorStop: () => {} });
        return (...a: unknown[]) => {
          if (!['fillRect', 'drawImage', 'translate', 'strokeRect'].includes(k)) return;
          drawn.push({ op: k, name: String((a[0] as { name?: string })?.name ?? ''), n: a.filter((v): v is number => typeof v === 'number') });
        };
      },
      set: (_t, k: string, v) => {
        state[k] = v;
        return true;
      },
    }
  ) as CanvasRenderingContext2D;
  const atlas = Object.create(SpriteAtlas.prototype) as SpriteAtlas;
  Object.assign(atlas, {
    get: (name: string) => ({ img: { name }, width: 64, height: 64, xorigin: 32, yorigin: 31, frameCount: 6, loaded: true }),
    drawSuper: () => true,
    drawSuperPartner: () => true,
    drawEggmobileTinted: () => true,
    getOrBuildTintedFont: () => ({ name: 'font' }),
  });
  return { ctx, atlas, drawn };
}

/** Un passo di gioco e poi il disegno a metà strada: `draw` vede i valori spostati, dopo tornano com'erano. */
function between<T>(interp: FrameInterpolator, targets: () => Positioned[], step: () => void, alpha: number, draw: () => T): T {
  interp.capture(targets());
  step();
  const restore = interp.apply(targets(), alpha);
  try {
    return draw();
  } finally {
    restore();
  }
}

describe('Menu e stage speciali lisci oltre i 60 Hz (Milestone 9)', () => {
  it('un campo visto come un punto si sposta, torna com\'era, e se riparte non si interpola', () => {
    const o = { timer: 10, a: 0, b: 0 };
    const v = counterView(o, 'timer');
    expect(counterView(o, 'timer')).toBe(v);
    expect(pointView(o, 'a', 'b')).not.toBe(v);
    const interp = new FrameInterpolator();
    expect(between(interp, () => [v], () => o.timer++, 0.25, () => o.timer)).toBe(10.25);
    expect(o.timer).toBe(11);
    // Un orologio ripartito o saltato avanti vale subito il numero nuovo
    for (const next of [0, 54]) expect(between(interp, () => [v], () => (o.timer = next), 0.25, () => o.timer)).toBe(next);
    expect(lerpPoint(0, 2, 0.5)).toBe(1);
    expect(lerpPoint(0, 2, 0.5, 1.5)).toBe(2);
  });

  it('Special Stage: strada, eroe, oggetti e scritte a metà fra due passi; il gioco non cambia', () => {
    const play = (smooth: boolean) => {
      const s = new SpecialStage();
      s.start('sonic', 0);
      const interp = new FrameInterpolator();
      const targets = () => specialStageTargets(s);
      const log: string[] = [];
      let seen = 0;
      for (let f = 0; f < 900; f++) {
        const input = { ...NO_INPUT, left: f % 90 < 30, right: f % 90 > 60, jumpPressed: f % 70 === 0 };
        const old = { scroll: s.scroll, lane: s.playerLane, jump: s.playerJumpY, z: new Map(s.entities.map((e) => [e, e.z])), y: new Map(s.popups.map((p) => [p, p.y])) };
        if (!smooth) s.step(input);
        else {
          interp.capture(targets());
          s.step(input);
          const now = { scroll: s.scroll, lane: s.playerLane, jump: s.playerJumpY, z: s.entities.map((e) => e.z), y: s.popups.map((p) => p.y) };
          const restore = interp.apply(targets(), 0.5);
          expect(s.scroll).toBeCloseTo((old.scroll + now.scroll) / 2, 9);
          expect(s.playerLane).toBeCloseTo((old.lane + now.lane) / 2, 9);
          expect(s.playerJumpY).toBeCloseTo((old.jump + now.jump) / 2, 9);
          s.entities.forEach((e, i) => {
            const was = old.z.get(e);
            expect(e.z).toBeCloseTo(was === undefined ? now.z[i] : (was + now.z[i]) / 2, 9);
            if (was !== undefined) seen++;
          });
          s.popups.forEach((p, i) => expect(p.y).toBeCloseTo(((old.y.get(p) ?? now.y[i]) + now.y[i]) / 2, 9));
          restore();
        }
        log.push(JSON.stringify([s.scroll, s.playerLane, s.playerJumpY, s.rings, s.entities, s.popups, s.finishTimer]));
      }
      if (smooth) expect(seen).toBeGreaterThan(1000);
      return log;
    };
    expect(play(true)).toEqual(play(false));
  });

  it('Bonus Stage: eroe e scia a metà strada, con la scia nuova sotto di lui; il gioco non cambia', () => {
    const play = (smooth: boolean) => {
      const s = new BonusStage();
      s.start('sonic');
      const interp = new FrameInterpolator();
      const log: string[] = [];
      let births = 0;
      for (let f = 0; f < 600 && !s.done; f++) {
        const input = { ...NO_INPUT, left: f % 80 < 40, right: f % 80 >= 40, jumpPressed: f % 33 === 0 };
        const old = { x: s.px, y: s.py, tick: s.tick, last: s.trail.at(-1) };
        interp.capture(bonusStageTargets(s));
        s.step(input);
        if (smooth) {
          for (const t of s.trail) interp.bornAt(t, bonusHero(s));
          const end = { x: s.px, y: s.py };
          const restore = interp.apply(bonusStageTargets(s), 0.5);
          expect(s.px).toBeCloseTo((old.x + end.x) / 2, 9);
          expect(s.py).toBeCloseTo((old.y + end.y) / 2, 9);
          expect(s.tick).toBe(old.tick + 0.5);
          const newest = s.trail.at(-1);
          // Nata prima di un rimbalzo la scia sta sulla rotta di prima: lì l'eroe è stato spostato dall'urto
          if (newest && newest !== old.last && s.events.length === 0) {
            births++;
            expect(Math.hypot(newest.x - s.px, newest.y - s.py), `f${f}`).toBeLessThan(0.01);
          }
          restore();
        }
        log.push(JSON.stringify([s.px, s.py, s.vx, s.vy, s.tick, s.trail, s.ringsEarned, s.sparks, s.popups]));
      }
      if (smooth) expect(births).toBeGreaterThan(100);
      return log;
    };
    expect(play(true)).toEqual(play(false));
  });

  it('con gli orologi a metà passo i disegni restano su pixel interi', () => {
    const { ctx, atlas, drawn } = recorder();
    const r = new PixelRenderer(atlas);
    const bonus = new BonusStage();
    bonus.start('sonic');
    const screens: Record<string, (t: number) => void> = {
      titolo: (t) => r.menus.renderTitleScreen(ctx, t, t, 'sonic_tails', true),
      'finale buono': (t) => r.menus.renderEndingScreen(ctx, t, 'sonic', 100, 7),
      finale: (t) => r.menus.renderEndingScreen(ctx, t, 'tails', 100, 3),
      bonus: (t) => {
        bonus.tick = t;
        bonus.render(ctx, atlas);
      },
    };
    const halves = (draw: (t: number) => void, off: number) => {
      drawn.length = 0;
      for (let t = 0; t < 240; t++) draw(t + off);
      expect(drawn.length).toBeGreaterThan(500);
      return drawn.filter((d) => d.op !== 'strokeRect' && d.n.some((v) => !Number.isInteger(v))).length;
    };
    for (const [name, draw] of Object.entries(screens)) expect(halves(draw, 0.37), name).toBeLessThanOrEqual(halves(draw, 0));
  });

  it('lo sfondo del titolo scorre a passi più corti e regolari', () => {
    const { ctx, atlas, drawn } = recorder();
    const r = new PixelRenderer(atlas);
    /** Dove comincia la striscia d'erba in basso (128 px, 1,4 px a passo). */
    const grass = (t: number) => {
      drawn.length = 0;
      r.menus.renderTitleScreen(ctx, t, 200, 'sonic');
      return -drawn.find((d) => d.name === 'ehz_grass_128')!.n[4];
    };
    const steps = (every: number) => {
      const out: number[] = [];
      for (let t = 10; t < 60; t += every) out.push((grass(t + every) - grass(t) + 128) % 128);
      return out;
    };
    expect(Math.max(...steps(1))).toBe(2);
    // A 144 Hz mai più di un pixel alla volta, e la strada totale è la stessa
    expect(Math.max(...steps(0.4167))).toBe(1);
  });
});
