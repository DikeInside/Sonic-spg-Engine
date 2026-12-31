import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { SonicAnimator } from '../src/engine/animator';
import type { CharacterId } from '../src/engine/player';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { GhostRecorder } from '../src/game/ghost';
import { StageSim } from '../src/game/stageSim';
import { buildStage } from '../src/game/stages';
import { ROLL_FRAME, ROLL_LEGS, ROLL_SPRITE_STEPS, ROLL_STEPS, type RollHero, heroRoll, heroTilt, rollFramePixels, rollScale, rollStep, rollView } from '../src/gfx/heroRollArt';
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
    for (const hero of [...HEROES, 'sonic_super'] as RollHero[]) {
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

  it('poco inclinato, da una parte e dall\'altra, resta lo sprite, che si appiattisce man mano; poi tocca al modello', () => {
    const half = Math.PI / ROLL_STEPS;
    const last = half * (2 * ROLL_SPRITE_STEPS + 1);
    for (const at of [0, Math.PI * 2, Math.PI * 4]) {
      for (const side of [-1, 1]) {
        let before = 1;
        for (let k = 0; k < 20; k++) {
          const roll = at + side * last * (k / 20.01);
          expect(rollView(roll, 'spr_sonic_run', 1, 4)).toBeNull();
          // Quasi dritto è intero, poi scende senza scatti
          if (k / 20.01 < 0.3) expect(rollScale(roll)).toBe(1);
          expect(rollScale(roll)).toBeLessThanOrEqual(before);
          expect(rollScale(roll)).toBeGreaterThan(before - 0.05);
          before = rollScale(roll);
        }
        expect(before).toBeGreaterThan(0.8);
        expect(rollView(at + side * last * 1.05, 'spr_sonic_run', 1, 4)!.step).toBe(side > 0 ? ROLL_SPRITE_STEPS + 1 : ROLL_STEPS - ROLL_SPRITE_STEPS - 1);
      }
    }
    expect(rollScale(Math.PI)).toBe(-1);
  });

  it('Super Sonic ha gli aculei alzati e vola con le gambe tese all\'indietro, senza la scia delle scarpe', () => {
    const top = (hero: RollHero, step: number) => rowsOf(rollFramePixels(hero, step, 0))[0];
    expect(top('sonic_super', 0)).toBeLessThan(top('sonic', 0) - 3);
    // capovolto, la cresta punta in basso
    const low = (hero: RollHero) => rowsOf(rollFramePixels(hero, ROLL_STEPS / 2, 0)).at(-1)!;
    expect(low('sonic_super')).toBeGreaterThan(low('sonic') + 3);
    expect(count(rollFramePixels('sonic', 1, 0), '#920000')).toBeGreaterThan(20);
    expect(count(rollFramePixels('sonic_super', 1, 0), '#920000')).toBeLessThan(8);
    const shoes = rollFramePixels('sonic_super', 1, 0).flatMap((row) => row.flatMap((c, x) => (c === '#ff0000' ? [x] : [])));
    expect(shoes.length).toBeGreaterThan(8);
    expect(Math.max(...shoes)).toBeLessThan(ox);
  });

  it('solo le pose di corsa usano i disegni del giro; le gambe seguono i fotogrammi dello sprite', () => {
    expect(rollView(0, 'spr_sonic_run', 0, 4)).toBeNull();
    expect(rollView(1, 'spr_sonic_skid', 0, 4)).toBeNull();
    expect(rollView(1, 'spr_sonic_idle', 0, 4)).toBeNull();
    expect(rollView(Math.PI, 'spr_tails_walk', 0, 8)).toEqual({ step: ROLL_STEPS / 2, leg: 0 });
    expect(rollView(Math.PI * 2.5, 'spr_sonic_dash_super', 1, 2)).toEqual({ step: ROLL_STEPS / 4, leg: 2 });
    expect(rollView(Math.PI * 2 - 0.8, 'spr_knuckles_run', 3, 4)).toEqual({ step: ROLL_STEPS - 2, leg: 3 });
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
    const screw = level.objects.pluginGimmicks.find(g => g.kind === 'corkscrew')!;
    p.x = screw.startX - 8 * T;
    p.y = screw.startY + 8 - p.heightRadius;
    p.grounded = true;
    // Due passi per posarsi sul suolo, poi veloce
    for (let f = 0; f < 2; f++) sim.step({ ...NO_INPUT, right: true });
    p.gsp = 8;
    const out: { roll: number; shots: Shot[] }[] = [];
    for (let f = 0; f < 200 && p.x < screw.startX + 52 * T; f++) {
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

  const byModel = (roll: number) => Math.min(rollStep(roll), ROLL_STEPS - rollStep(roll)) > ROLL_SPRITE_STEPS;

  it('chi corre si disegna con i passi del giro, tutti, senza schiacciarlo e senza le code di Tails a parte', () => {
    for (const hero of HEROES) {
      const { out, known } = ride(hero);
      const steps = new Set<number>();
      for (const { roll, shots } of out) {
        const body = shots.filter((s) => s.name.startsWith(`spr_${hero}`) && !s.name.startsWith('spr_tails_tail'));
        expect(body.length, JSON.stringify(shots)).toBe(1);
        const step = rollStep(roll);
        steps.add(step);
        expect(body[0].scale).toBe(byModel(roll) ? 1 : rollScale(roll));
        if (!byModel(roll)) {
          // Poco inclinato è lo sprite di sempre: le code di Tails, qui sì, a parte
          expect(body[0].name).toMatch(/_(run|dash)$/);
          expect(shots.some((s) => s.name === 'spr_tails_tail')).toBe(hero === 'tails');
          continue;
        }
        expect(body[0].name).toBe(`spr_${hero}_roll_${step}`);
        expect(body[0].frame).toBeLessThan(ROLL_LEGS);
        expect(shots.some((s) => s.name.startsWith('spr_tails_tail'))).toBe(false);
      }
      expect(steps.size).toBe(ROLL_STEPS);
      expect(known.size).toBe(ROLL_STEPS - 1 - 2 * ROLL_SPRITE_STEPS);
    }
  });

  it('Super Sonic ha i suoi ori, e le scie delle scarpe veloci girano con l\'eroe', () => {
    const { out } = ride('sonic', ({ player: p }) => {
      p.isSuper = true;
      p.afterimages = [{ x: p.x - 9, y: p.y, facing: 1, sprite: 'spr_sonic_dash_super', frame: 1, angle: 0, roll: p.rollAngle }];
    });
    for (const { roll, shots } of out) {
      const heroShots = shots.filter((s) => s.name.startsWith('spr_sonic'));
      expect(heroShots.length).toBe(2);
      for (const s of heroShots) expect([s.how, s.name.startsWith('spr_sonic_super_roll_'), s.scale]).toEqual(['super', byModel(roll), byModel(roll) ? 1 : rollScale(roll)]);
      if (!byModel(roll)) continue;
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

describe('Il fantasma della prova a tempo gira con chi lo ha registrato', () => {
  afterEach(() => vi.unstubAllGlobals());
  const store = () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    return kept;
  };

  it('tiene pendenza e giro, a due decimali e solo dove servono; le corse salvate prima si rivedono dritte', () => {
    const kept = store();
    const rec = new GhostRecorder();
    rec.startRun('act1', 'sonic');
    for (let f = 0; f < 40; f++) rec.recordFrame(f, f * 8, 100, 1, 'spr_sonic_run', 0, f < 20 ? 0 : 0.7853981, f < 20 ? 0 : f / 10);
    expect(rec.finishRunAndMaybeSave(40)).toBe(true);
    const saved = JSON.parse([...kept.values()][0]) as { samples: unknown[][] };
    expect(saved.samples[0]).toEqual([0, 100, 1, 'spr_sonic_run', 0]);
    expect(saved.samples[15]).toEqual([240, 100, 1, 'spr_sonic_run', 0, 0.79, 3]);
    const again = new GhostRecorder();
    again.startRun('act1', 'sonic');
    expect(again.getPlaybackSample(30)).toMatchObject({ x: 240, angle: 0.79, roll: 3 });
    expect(again.getPlaybackSample(2)).toMatchObject({ x: 16, angle: 0, roll: 0 });
    // Un salvataggio guasto non fa girare a caso, e un campione illeggibile si salta senza fermare il gioco
    saved.samples[3] = [24, 100, 1, 'spr_sonic_run', 0, 'x', null];
    const broken: unknown[] = [null, 7, {}, 'x', [], [null, 100, 1, 'spr_sonic_run', 0], [8, 100, 1, 3, 0], [8, 100, 1, 'spr_sonic_run', 'x']];
    broken.forEach((b, i) => (saved.samples[4 + i] = b as unknown[]));
    kept.set([...kept.keys()][0], JSON.stringify(saved));
    again.startRun('act1', 'sonic');
    expect(again.getPlaybackSample(6)).toMatchObject({ angle: 0, roll: 0 });
    broken.forEach((b, i) => expect(again.getPlaybackSample((4 + i) * 2), JSON.stringify(b)).toBeNull());
    expect(again.getPlaybackSample(30)).not.toBeNull();
  });

  it('pendenza e giro sono quelli con cui si disegna l\'eroe: la palla, chi vola e chi è ferito restano dritti', () => {
    const p = StageSim.start(buildStage('act1'), { character: 'sonic' }).player;
    p.visualAngle = 32;
    p.rollAngle = 2;
    expect(heroTilt(p)).toBeCloseTo(-Math.PI / 4);
    expect(heroRoll(p)).toBe(2);
    p.hurt = true;
    expect(heroTilt(p)).toBe(0);
    p.hurt = false;
    p.rolling = true;
    expect([heroTilt(p), heroRoll(p)]).toEqual([0, 0]);
    p.rolling = false;
    p.dead = true;
    expect([heroTilt(p), heroRoll(p)]).toEqual([0, 0]);
  });

  it('sul cavatappi si vede coi disegni del giro, nei loop ruotato, e Tails ha le sue code', () => {
    const seen: { name: string; y: number; angle?: number; scale: number }[] = [];
    const canvas = canvasSink();
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => canvasSink().ctx }) });
    const atlas = {
      get: (n: string) => (n.includes('_roll_') ? null : { frameCount: 4 }),
      registerCanvas: () => {},
      draw: (_c: unknown, name: string, _f: number, _x: number, y: number, _d: number, angle?: number) => seen.push({ name, y, angle, scale: canvas.scale() }) > 0,
      drawSmallText: () => {},
    } as unknown as SpriteAtlas;
    const renderer = new PixelRenderer(atlas) as unknown as { renderTimeGhost(...a: unknown[]): void };
    const draw = (sprite: string, angle = 0, roll = 0) => {
      seen.length = 0;
      renderer.renderTimeGhost(canvas.ctx, { x: 100, y: 100, facing: 1, sprite, frame: 1, angle, roll }, 0, 0, 0);
      expect(canvas.depth()).toBe(1);
      return seen.map((s) => [s.name, s.angle, s.scale]);
    };
    expect(draw('spr_sonic_run', 0, Math.PI)).toEqual([[`spr_sonic_roll_${ROLL_STEPS / 2}`, undefined, 1]]);
    expect(draw('spr_sonic_dash_super', 0, Math.PI)).toEqual([[`spr_sonic_super_roll_${ROLL_STEPS / 2}`, undefined, 1]]);
    expect(draw('spr_knuckles_run', 0.8)).toEqual([['spr_knuckles_run', 0.8, 1]]);
    expect(draw('spr_sonic_skid', 0, Math.PI)).toEqual([['spr_sonic_skid', 0, -1]]);
    expect(draw('spr_tails_run', 0.8).map((s) => s[0])).toEqual(['spr_tails_tail', 'spr_tails_run']);
    expect(draw('spr_tails_fly').map((s) => s[0])).toEqual(['spr_tails_tail_fly', 'spr_tails_fly']);
    expect(draw('spr_tails_idle').map((s) => s[0])).toEqual(['spr_tails_tail_idle', 'spr_tails_idle']);
    expect(draw('spr_tails_hurt').map((s) => s[0])).toEqual(['spr_tails_hurt']);
    // Alla stessa altezza dell'eroe vero: Tails in volo, in palla e ferito un pixel più giù
    for (const [sprite, y] of [['tails_fly', 100], ['tails_fly_tired', 100], ['tails_spin', 100], ['tails_hurt', 100], ['tails_run', 99], ['tails_spin_dash', 99], ['sonic_spin', 99]] as const) {
      draw(`spr_${sprite}`);
      expect(seen.every((s) => s.y === y), sprite).toBe(true);
    }
  });
});
