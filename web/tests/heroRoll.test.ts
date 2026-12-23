import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SonicAnimator } from '../src/engine/animator';
import type { CharacterId } from '../src/engine/player';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { StageSim } from '../src/game/stageSim';
import { buildStage } from '../src/game/stages';
import { ROLL_FRAME, ROLL_LEGS, ROLL_STEPS, rollFramePixels, rollView } from '../src/gfx/heroRollArt';
import type { SpriteAtlas } from '../src/gfx/pixelAtlas';
import { PixelRenderer } from '../src/gfx/renderer';
import { NO_INPUT } from './kit';

/** Gli eroi visti da ogni lato sul cavatappi (Milestone 9, punto 2.6): i disegni e quando il gioco li usa. */
const HEROES: readonly CharacterId[] = ['sonic', 'tails', 'knuckles'];
const { w: W, h: H, ox, oy } = ROLL_FRAME;

/** I colori degli sprite di corsa degli asset, più il giallo del ciuffo di Tails e la punta delle scarpe. */
const SPRITE_COLORS = new Set(
  '#920000 #2424b6 #2449db #ff0000 #000000 #ffffff #4949ff #6d6dff #ffb692 #b66d49 #929292 #b6b6b6 #494949 #ff9200 #ffb600 #db0024 #6d0024 #ff496d #009200'.split(' ')
);

const count = (px: (string | null)[][], ...colors: string[]) => px.flat().filter((c) => c && colors.includes(c)).length;
const rowsOf = (px: (string | null)[][]) => px.flatMap((r, y) => (r.some(Boolean) ? [y] : []));

describe('Eroi sul cavatappi: i disegni', () => {
  it('ogni passo sta nel fotogramma, con i colori degli sprite, e non cambia da una volta all\'altra', () => {
    for (const hero of HEROES) {
      for (let step = 0; step < ROLL_STEPS; step++) {
        for (let leg = 0; leg < ROLL_LEGS; leg++) {
          const px = rollFramePixels(hero, step, leg);
          expect(px.length).toBe(H);
          for (const c of px.flat()) if (c) expect(SPRITE_COLORS.has(c), `${hero} ${step} ${c}`).toBe(true);
          const border = [...px[0], ...px[H - 1], ...px.map((r) => r[0]), ...px.map((r) => r[W - 1])];
          expect(border.every((c) => c === null), `${hero} ${step}/${leg} tagliato`).toBe(true);
        }
      }
      expect(rollFramePixels(hero, 5, 2)).toEqual(rollFramePixels(hero, 5, 2));
      // Le gambe corrono e il giro si vede: disegni vicini sono diversi
      for (let step = 0; step < ROLL_STEPS; step++) {
        expect(rollFramePixels(hero, step, 0)).not.toEqual(rollFramePixels(hero, step, 1));
        expect(rollFramePixels(hero, step, 0)).not.toEqual(rollFramePixels(hero, (step + 1) % ROLL_STEPS, 0));
      }
    }
  });

  it('i piedi arrivano alla rotaia: sotto quando è dritto, sopra quando è capovolto', () => {
    for (const [hero, radius] of [['sonic', 19], ['knuckles', 19], ['tails', 15]] as const) {
      for (let leg = 0; leg < ROLL_LEGS; leg++) {
        const up = rowsOf(rollFramePixels(hero, 0, leg)).at(-1)! + 1 - oy;
        const down = oy - rowsOf(rollFramePixels(hero, ROLL_STEPS / 2, leg))[0];
        expect(Math.abs(up - radius), `${hero} dritto ${up}`).toBeLessThanOrEqual(2);
        expect(Math.abs(down - radius), `${hero} capovolto ${down}`).toBeLessThanOrEqual(2);
      }
    }
  });

  it('a un quarto di giro si vede da sopra (testa, niente scarpe), a tre quarti da sotto (scarpe)', () => {
    const fur = { sonic: ['#2449db', '#4949ff', '#6d6dff'], tails: ['#b66d49', '#ff9200', '#ffb600'], knuckles: ['#db0024', '#ff496d'] };
    for (const hero of HEROES) {
      for (let leg = 0; leg < ROLL_LEGS; leg++) {
        const above = rollFramePixels(hero, ROLL_STEPS / 4, leg);
        const below = rollFramePixels(hero, (ROLL_STEPS * 3) / 4, leg);
        expect(count(above, '#ff0000'), `${hero} da sopra`).toBeLessThan(12);
        expect(count(below, '#ff0000'), `${hero} da sotto`).toBeGreaterThan(30);
        expect(count(above, ...fur[hero])).toBeGreaterThan(count(below, ...fur[hero]) * 1.3);
        // Visto di taglio è basso: molto meno alto che di profilo, ma con le sue spalle (lo schiacciamento lo faceva di 9 px)
        const rows = rowsOf(above).length;
        expect(rows).toBeGreaterThan(14);
        expect(rows).toBeLessThan(rowsOf(rollFramePixels(hero, 0, leg)).length - 6);
      }
    }
  });

  it('solo le pose di corsa usano i disegni del giro; le gambe seguono i fotogrammi dello sprite', () => {
    expect(rollView(0, 'spr_sonic_run', 0, 4)).toBeNull();
    expect(rollView(1, 'spr_sonic_skid', 0, 4)).toBeNull();
    expect(rollView(1, 'spr_sonic_idle', 0, 4)).toBeNull();
    expect(rollView(Math.PI, 'spr_tails_walk', 0, 8)).toEqual({ step: ROLL_STEPS / 2, leg: 0 });
    expect(rollView(Math.PI * 2.5, 'spr_sonic_dash_super', 1, 2)).toEqual({ step: ROLL_STEPS / 4, leg: 2 });
    expect(rollView(Math.PI * 2 - 0.01, 'spr_knuckles_run', 3, 4)).toEqual({ step: 0, leg: 3 });
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((f) => rollView(1, 'spr_sonic_walk', f, 8)!.leg)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
});

/** Una tela che accetta tutto e tiene solo l'ingrandimento verticale in corso. */
function canvasSink() {
  const scales = [1];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k: string) => {
      if (k === 'save') return () => scales.push(scales.at(-1)!);
      if (k === 'restore') return () => scales.pop();
      if (k === 'scale') return (_x: number, y: number) => (scales[scales.length - 1] *= y);
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      return k in t ? t[k] : () => ctx;
    },
    set: (t, k: string, v) => ((t[k] = v), true),
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, scale: () => scales.at(-1)!, depth: () => scales.length };
}

describe('Eroi sul cavatappi: nel gioco', () => {
  const doc = globalThis as { document?: unknown };
  let keep: unknown;
  beforeAll(() => {
    registerBuiltinPlugins();
    keep = doc.document;
    doc.document = { createElement: () => ({ width: 0, height: 0, getContext: () => canvasSink().ctx }) };
  });
  afterAll(() => {
    doc.document = keep;
  });

  interface Shot {
    name: string;
    frame: number;
    scale: number;
    how: string;
  }

  /** L'eroe corre sul cavatappi dell'Act 1; `tweak` cambia l'eroe prima di ogni disegno. Rende i disegni di ogni passo sul giro. */
  function ride(hero: CharacterId, tweak: (sim: StageSim) => void = () => {}, pose?: string) {
    const T = 16;
    const level = buildStage('act1');
    const sim = StageSim.start(level, { character: hero });
    const p = sim.player;
    const canvas = canvasSink();
    const known = new Set<string>();
    let shots: Shot[] = [];
    const log = (how: string) => (_c: unknown, name: string, frame: number) => shots.push({ name, frame, scale: canvas.scale(), how }) > 0;
    const atlas = {
      get: (n: string) => (n.includes('_roll_') ? (known.has(n) ? { frameCount: ROLL_LEGS } : null) : { frameCount: 4 }),
      registerCanvas: (n: string, _c: unknown, x: number, y: number, frames: number) => {
        expect([x, y, frames]).toEqual([ox, oy, ROLL_LEGS]);
        expect(known.has(n), `${n} preparato due volte`).toBe(false);
        known.add(n);
      },
      draw: log('draw'),
      drawSuper: log('super'),
    } as unknown as SpriteAtlas;
    const renderer = new PixelRenderer(atlas) as unknown as { renderPlayerSprite(...a: unknown[]): void };
    const anim = new SonicAnimator();
    p.x = 640 * T;
    p.y = 28 * T - p.heightRadius;
    p.grounded = true;
    // Due passi per posarsi sul suolo, poi veloce
    for (let f = 0; f < 2; f++) sim.step({ ...NO_INPUT, right: true });
    p.gsp = 8;
    const out: { roll: number; shots: Shot[] }[] = [];
    for (let f = 0; f < 200 && p.x < 700 * T; f++) {
      sim.step({ ...NO_INPUT, right: true });
      tweak(sim);
      const a = anim.update(p, false);
      shots = [];
      renderer.renderPlayerSprite(canvas.ctx, p, pose ? { sprite: pose, frame: 0 } : a, 0, 0, f);
      expect(canvas.depth()).toBe(1);
      if (p.rollAngle !== 0) out.push({ roll: p.rollAngle, shots });
    }
    expect(out.length).toBeGreaterThan(40);
    return { out, known };
  }

  it('chi corre si disegna con i passi del giro, tutti, senza schiacciarlo e senza le code di Tails a parte', () => {
    for (const hero of HEROES) {
      const { out, known } = ride(hero);
      const steps = new Set<number>();
      for (const { roll, shots } of out) {
        const body = shots.filter((s) => s.name.startsWith(`spr_${hero}`));
        expect(body.length, JSON.stringify(shots)).toBe(1);
        expect(body[0].scale).toBe(1);
        const step = Math.round(((roll / (2 * Math.PI)) % 1) * ROLL_STEPS) % ROLL_STEPS;
        expect(body[0].name).toBe(`spr_${hero}_roll_${step}`);
        expect(body[0].frame).toBeLessThan(ROLL_LEGS);
        steps.add(step);
      }
      expect(steps.size).toBe(ROLL_STEPS);
      expect(known.size).toBe(ROLL_STEPS);
    }
  });

  it('Super Sonic ha i suoi ori, e le scie delle scarpe veloci girano con l\'eroe', () => {
    const { out } = ride('sonic', ({ player: p }) => {
      p.isSuper = true;
      p.afterimages = [{ x: p.x - 9, y: p.y, facing: 1, sprite: 'spr_sonic_dash_super', frame: 1, angle: 0, roll: p.rollAngle }];
    });
    for (const { shots } of out) {
      const heroShots = shots.filter((s) => s.name.startsWith('spr_sonic'));
      expect(heroShots.length).toBe(2);
      for (const s of heroShots) expect([s.how, s.name.includes('_roll_'), s.scale]).toEqual(['super', true, 1]);
      expect(heroShots[0].name).toBe(heroShots[1].name);
    }
  });

  it('una posa senza disegni suoi si schiaccia e si capovolge come prima; la palla resta com\'è', () => {
    const skid = ride('sonic', undefined, 'spr_sonic_skid');
    const scales = skid.out.map((o) => o.shots.find((s) => s.name === 'spr_sonic_skid')!.scale);
    expect(Math.min(...scales)).toBeLessThan(-0.95);
    expect(Math.max(...scales)).toBeGreaterThan(0.95);
    const ball = ride('sonic', ({ player: p }) => (p.rolling = true), 'spr_sonic_spin');
    for (const { shots } of ball.out) expect(shots.find((s) => s.name === 'spr_sonic_spin')!.scale).toBe(1);
  });
});
