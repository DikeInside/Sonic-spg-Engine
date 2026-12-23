import { afterEach, describe, expect, it } from 'vitest';
import { biomeDust } from '../src/game/biome';
import { SCREEN_WIDTH } from '../src/engine/constants';
import { zonePropsFor } from '../src/game/editor';
import { describeSelection } from '../src/game/editorOps';
import { editorTool } from '../src/game/editorTools';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { BADNIK_KINDS, type BadnikKind, type EnemyObj, type ProjectileObj, SCENERY_KINDS, type SceneryKind } from '../src/game/objectTypes';
import { type BiomePlugin, getBiomePlugin, registerBiomePlugin, unregisterBiomePlugin } from '../src/game/plugins';
import { StageSim } from '../src/game/stageSim';
import { ownObjectLabel, ownScenery } from '../src/gfx/biomeLooks';
import { BIOME_STYLE } from '../src/gfx/biomeStyle';
import type { SpriteAtlas } from '../src/gfx/pixelAtlas';
import { PixelRenderer } from '../src/gfx/renderer';

/** Un oggetto che accetta qualunque chiamata e qualunque valore: basta per disegnare senza una tela vera. */
function sink(extra: Record<string, unknown> = {}): never {
  const store: Record<PropertyKey, unknown> = { ...extra };
  const fn = (): unknown => proxy;
  const proxy: unknown = new Proxy(fn, {
    get: (_t, k) => (k in store ? store[k] : k === 'measureText' ? () => ({ width: 0 }) : k === Symbol.toPrimitive ? () => 0 : fn),
    set: (_t, k, v) => {
      store[k] = v;
      return true;
    },
  });
  return proxy as never;
}

const CANVAS = { width: 64, height: 32 } as unknown as HTMLCanvasElement;

/** Le immagini del bioma di prova, già nell'atlante, con misura e fotogrammi. */
const SIZES: Record<string, [w: number, h: number, frames: number]> = {
  tree: [40, 100, 2],
  tower: [600, 90, 1],
  slime: [32, 48, 2],
  bug: [30, 28, 2],
  bugAim: [30, 28, 1],
  bugFire: [30, 28, 1],
  pea: [8, 8, 2],
};

function register(extra: Partial<BiomePlugin> = {}): void {
  const images = Object.fromEntries([...Object.keys(SIZES).map((k) => [k, { canvas: CANVAS }]), ['late', { url: 'late.png' }]]);
  registerBiomePlugin({ id: 'swamp', label: 'Palude', base: 'jungle', style: BIOME_STYLE.jungle, images, ...extra });
}

interface Drawn {
  name: string;
  frame: number;
  x: number;
  y: number;
  flip: number;
  alpha: number;
}

/** Un atlante e una tela che annotano gli sprite disegnati (`drawn`), i getti (`strips`) e i colori usati. */
function recorder() {
  const drawn: Drawn[] = [];
  const strips: { img: string; sx: number; x: number; y: number; w: number; h: number }[] = [];
  const colors: string[] = [];
  const known = new Map<string, unknown>();
  const sprite = (id: string, width: number, height: number, frameCount: number) => ({ img: { id }, width, height, xorigin: 0, yorigin: 0, frameCount });
  for (const [k, [w, h, f]] of Object.entries(SIZES)) known.set(`biome:swamp/${k}`, sprite(k, w, h, f));
  known.set('spr_waterfall', sprite('acqua', 64, 288, 2));
  let alpha = 1;
  const atlas = {
    get: (n: string) => known.get(n),
    loadImage() {},
    registerCanvas: (n: string, c: { width: number; height: number }, _x: number, _y: number, f = 1) => void (known.has(n) || known.set(n, sprite(n, c.width / f, c.height, f))),
    draw: (_c: unknown, name: string, frame: number, x: number, y: number, flip = 1) => {
      // il cartello c'è in ogni livello nuovo
      if (!name.startsWith('spr_sign_post')) drawn.push({ name, frame, x, y, flip, alpha });
      return true;
    },
  };
  const ctx = sink({
    drawImage: (img: { id?: string }, sx: number, _sy: number, _sw: number, _sh: number, x: number, y: number, w: number, h: number) => void strips.push({ img: String(img?.id), sx, x, y, w, h }),
  });
  const spy = new Proxy(ctx as object, {
    get: (t, k) => Reflect.get(t, k),
    set: (t, k, v) => {
      if (k === 'fillStyle') colors.push(String(v));
      if (k === 'globalAlpha') alpha = v as number;
      return Reflect.set(t, k, v);
    },
  });
  const restore = Reflect.get(ctx as object, 'restore');
  Reflect.set(ctx as object, 'restore', () => {
    alpha = 1;
    return restore;
  });
  return { drawn, strips, colors, atlas: sink(atlas as never) as SpriteAtlas, ctx: spy as never };
}

/** Disegna un livello con il suo cielo vuoto e restituisce quello che è finito sulla tela. */
function shot(setup: (level: ReturnType<typeof createBlankCustomLevel>) => void, opt: { tick?: number; play?: boolean; biome?: string } = {}) {
  const doc = globalThis as { document?: unknown };
  const keep = doc.document;
  doc.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => sink({ getImageData: () => ({ data: [160, 192, 224, 255] }), createImageData: () => ({ data: [] }) }),
    }),
  };
  try {
    const level = createBlankCustomLevel();
    level.biome = opt.biome ?? 'swamp';
    const o = level.objects;
    o.scenery = [];
    o.enemies = [];
    setup(level);
    const rec = recorder();
    const renderer = new PixelRenderer(rec.atlas);
    if (!opt.play) renderer.renderWorldLayers(rec.ctx, level, 0, 0, opt.tick ?? 0, 'sonic');
    else {
      const sim = StageSim.start(level, { character: 'sonic' });
      sim.camera.x = 0;
      sim.camera.y = 0;
      renderer.render(
        rec.ctx, level.terrain, sim.player, { sprite: 'spr_sonic_idle', frame: 0 }, o, sim.camera,
        opt.tick ?? 0, 0, 0, 3, 0, 1, '', 'morning', level.biome, undefined, null, null, 0, 0, null, 0, { active: false, selectedIndex: 0 }, false, 0, false
      );
    }
    return rec;
  } finally {
    doc.document = keep;
  }
}

const prop = (kind: SceneryKind, x = 100, y = 120) => ({ x, y, kind });
const enemy = (kind: BadnikKind, extra: Partial<EnemyObj> = {}): EnemyObj => ({
  x: 100, y: 80, startX: 100, startY: 80, vx: -1, patrolRange: 0, kind, alive: true, phase: 0, ...extra,
});

describe('Scenografie ridisegnate da un plugin di bioma (Milestone 9, punto 3.5)', () => {
  afterEach(() => unregisterBiomePlugin('swamp'));

  it('ogni scenografia del gioco si può ridisegnare; le altre restano di serie, e senza plugin tutte', () => {
    for (const kind of SCENERY_KINDS.filter((k) => k !== 'waterfall' && k !== 'lavafall')) {
      register({ scenery: { [kind]: { image: 'tree', frameTicks: 5 } } });
      const rec = shot((l) => l.objects.scenery.push(prop(kind)), { tick: 12 });
      expect(rec.drawn, kind).toEqual([{ name: 'biome:swamp/tree', frame: 2, x: 100, y: 120, flip: 1, alpha: 1 }]);
    }
    register({ scenery: { cactus: 'tree' } });
    const others = shot((l) => l.objects.scenery.push(prop('palm'), prop('cactus', 200)), { tick: 16 }).drawn;
    expect(others.map((d) => [d.name, d.frame])).toEqual([['spr_palm_ehz', 0], ['biome:swamp/tree', 2]]);
    unregisterBiomePlugin('swamp');
    expect(shot((l) => l.objects.scenery.push(prop('palm'))).drawn.map((d) => d.name)).toEqual(['spr_palm_ehz']);
  });

  it('finché l\'immagine non è arrivata si vede quella di serie; un disegno largo non sparisce al bordo dello schermo', () => {
    register({ scenery: { palm: 'late', ruins_pillar: 'tower' } });
    expect(shot((l) => l.objects.scenery.push(prop('palm'))).drawn.map((d) => d.name)).toEqual(['spr_palm_ehz']);
    const names = (x: number, kind: SceneryKind = 'ruins_pillar') => shot((l) => l.objects.scenery.push(prop(kind, x))).drawn.length;
    expect(names(SCREEN_WIDTH + 250)).toBe(1);
    expect(names(SCREEN_WIDTH + 700)).toBe(0);
    expect(names(SCREEN_WIDTH + 250, 'palm')).toBe(0);
  });

  it('cascata e colata: l\'immagine è il getto, ripetuto fino in fondo; i colori della lava spariscono', () => {
    register({ scenery: { waterfall: { image: 'slime', frameTicks: 4 }, lavafall: 'slime' } });
    const wf = shot((l) => {
      l.waterLevelY = 200;
      l.objects.scenery.push(prop('waterfall', 100, 40));
    }, { tick: 4 }).strips.filter((s) => s.img === 'slime');
    // da 46 a 204: tre pezzi da 48 px e l'ultimo tagliato, tutti dal secondo fotogramma, larghi 32 e centrati su 100
    expect(wf).toEqual([46, 94, 142, 190].map((y) => ({ img: 'slime', sx: 32, x: 84, y, w: 32, h: Math.min(48, 204 - y) })));
    const lava = shot((l) => {
      l.objects.lavaLevelY = 160;
      l.objects.scenery.push(prop('lavafall', 100, 40));
    });
    const jet = lava.strips.filter((s) => s.img === 'slime');
    expect(jet[0].y).toBe(46);
    expect(jet[jet.length - 1].y + jet[jet.length - 1].h).toBe(162);
    expect(lava.colors).not.toContain('rgba(255, 100, 24, 0.16)');
    // di serie: il getto di lava col suo bagliore
    register();
    expect(shot((l) => l.objects.scenery.push(prop('lavafall', 100, 40))).colors).toContain('rgba(255, 100, 24, 0.16)');
  });

  it('la cascata prende la tinta della schiuma dell\'acqua del plugin', () => {
    const fall = () => {
      const rec = shot((l) => {
        l.waterLevelY = 200;
        l.objects.scenery.push(prop('waterfall', 100, 40));
      });
      return { img: rec.strips.find((s) => s.w === 64)?.img, colors: rec.colors };
    };
    register({ water: { color: 'verde', foam: '#c8f060' } });
    const green = fall();
    expect(green.img).toBe('foam:#c8f060/spr_waterfall');
    expect(green.colors).toContain('#c8f060');
    expect(green.colors).toContain('#a0c04d');
    expect(green.colors).not.toContain('#a8e8ff');
    register({ water: { color: 'verde' } });
    const blue = fall();
    expect(blue.img).toBe('acqua');
    expect(blue.colors).toContain('#a8e8ff');
  });

  it('il livello resta fatto degli oggetti del gioco: si salva e si riapre uguale con o senza il plugin', () => {
    register({ scenery: { palm: 'tree' }, badniks: { motobug: 'bug' } });
    const level = createBlankCustomLevel();
    level.biome = 'swamp';
    level.objects.scenery.push(prop('palm'));
    level.objects.enemies.push(enemy('motobug'));
    const json = serializeLevel(level);
    unregisterBiomePlugin('swamp');
    const back = deserializeLevel(json);
    expect(back.objects.scenery).toEqual(level.objects.scenery);
    expect(back.objects.enemies.map((e) => e.kind)).toEqual(level.objects.enemies.map((e) => e.kind));
    const again = serializeLevel(back);
    expect([again.biome, again.scenery, again.enemies]).toEqual([json.biome, json.scenery, json.enemies]);
    expect(JSON.stringify(json)).not.toContain('tree');
  });
});

describe('Nemici ridisegnati da un plugin di bioma (Milestone 9, punto 3.5)', () => {
  afterEach(() => unregisterBiomePlugin('swamp'));

  it('ogni nemico del gioco: l\'immagine per quello che fa, girato come quello di serie', () => {
    const look = { image: 'bug', aim: 'bugAim', fire: 'bugFire', frameTicks: 4 };
    for (const kind of BADNIK_KINDS) {
      register({ badniks: { [kind]: look } });
      const pose = (extra: Partial<EnemyObj>) => shot((l) => l.objects.enemies.push(enemy(kind, { cloakAlpha: 1, ...extra })), { tick: 9, play: true }).drawn.filter((d) => d.name.startsWith('biome:'))[0];
      expect(pose({ aiState: 'roam' }), kind).toMatchObject({ name: 'biome:swamp/bug', frame: 2, x: 100, y: 80, flip: 1 });
      expect(pose({ aiState: 'hover', aiTimer: 10 }).name).toBe('biome:swamp/bugAim');
      expect(pose({ aiState: 'fire', aiTimer: 10 }).name).toBe('biome:swamp/bugFire');
      const turns = kind !== 'chopper' && kind !== 'masher';
      expect(pose({ vx: 1, facing: 1 }).flip, kind).toBe(turns ? -1 : 1);
      // senza immagini per mira e sparo resta quella che ha
      register({ badniks: { [kind]: 'bug' } });
      expect(pose({ aiState: 'fire', aiTimer: 10 }).name).toBe('biome:swamp/bug');
    }
  });

  it('mai un nemico invisibile: se l\'immagine non è arrivata, o il plugin non lo ridisegna, si vede quello di serie', () => {
    register({ badniks: { motobug: 'late', crabmeat: { image: 'bug', fire: 'late' } } });
    const names = (e: EnemyObj) => shot((l) => l.objects.enemies.push(e)).drawn.map((d) => d.name);
    expect(names(enemy('motobug'))).toEqual(['spr_moto_bug']);
    expect(names(enemy('crabmeat'))).toEqual(['biome:swamp/bug']);
    expect(names(enemy('crabmeat', { aiState: 'fire' }))).toEqual(['spr_crabmeat_fire']);
    expect(names(enemy('masher'))).toEqual(['spr_masher']);
  });

  it('Newtron resta mimetizzato quanto quello di serie, e nell\'editor si vede pieno', () => {
    register({ badniks: { newtron: 'bug' } });
    const hidden = enemy('newtron', { cloakAlpha: 0.25 });
    const stock = shot((l) => l.objects.enemies.push(hidden), { play: true, biome: 'jungle' }).drawn.find((d) => d.name.startsWith('spr_newtron'))!;
    const own = shot((l) => l.objects.enemies.push(hidden), { play: true }).drawn.find((d) => d.name === 'biome:swamp/bug')!;
    expect(stock.alpha).toBeLessThan(0.9);
    expect(own.alpha).toBe(stock.alpha);
    expect(shot((l) => l.objects.enemies.push(hidden)).drawn[0]).toMatchObject({ name: 'biome:swamp/bug', alpha: 1 });
  });

  it('Sol ha quattro sfere allo stesso posto di quelle di serie, con l\'immagine del plugin se ne dà una', () => {
    const orbit = () => shot((l) => l.objects.enemies.push(enemy('sol', { phase: 0.7 }))).drawn.slice(1);
    unregisterBiomePlugin('swamp');
    const stock = orbit();
    expect(stock).toHaveLength(4);
    register({ badniks: { sol: 'bug' } });
    expect(orbit()).toEqual(stock);
    register({ badniks: { sol: { image: 'bug', shot: 'pea' } } });
    expect(orbit()).toEqual(stock.map((d) => ({ ...d, name: 'biome:swamp/pea' })));
  });

  it('i colpi: ognuno quello di chi lo spara; quelli dei boss e dei plugin con una `skin` restano com\'erano', () => {
    const fired = (extra: Partial<ProjectileObj>) =>
      shot((l) => l.objects.projectiles.push({ x: 50, y: 60, vx: 2, vy: 0, life: 50, ...extra }), { tick: 5 }).drawn.map((d) => d.name);
    const cases: [BadnikKind, Partial<ProjectileObj>, string][] = [
      ['coconuts', { coconut: true }, 'spr_cocontus_projectile'],
      ['newtron', { plasmaBolt: true }, 'spr_badnik_projectile'],
      ['crabmeat', { crabOrb: true }, 'spr_crabmeat_projectile'],
      ['buzzbomber', {}, 'spr_buzz_bomber_projectile_flare'],
    ];
    for (const [kind, flags, stock] of cases) {
      register({ badniks: { [kind]: { image: 'bug', shot: 'pea' } } });
      expect(fired(flags), kind).toEqual(['biome:swamp/pea']);
      for (const [other, otherFlags, name] of cases) if (other !== kind) expect(fired(otherFlags), `${kind}/${other}`).toEqual([name]);
      expect(fired({ fireball: true })).toEqual(['spr_sol_fireball']);
      expect(fired({ magmaBomb: true })).toEqual(['spr_magma_bomb']);
      expect(fired({ skin: 'thorn' })).toEqual([]);
      register({ badniks: { [kind]: 'bug' } });
      expect(fired(flags)).toEqual([stock]);
    }
  });
});

describe('Respingenti e sbuffi propri di un plugin di bioma', () => {
  afterEach(() => unregisterBiomePlugin('swamp'));
  const bumperShot = (hitTimer: number, biome = 'swamp', tick = 9) => shot((l) => l.objects.bumpers.push({ x: 100, y: 80, hitTimer, hitsLeft: 10 }), { tick, biome });

  it('il respingente prende l\'immagine del plugin, ferma e mentre respinge', () => {
    register({ bumper: { image: 'bug', hit: 'slime', frameTicks: 4 } });
    expect(bumperShot(0).drawn).toMatchObject([{ name: 'biome:swamp/bug', frame: 2, x: 100, y: 80 }]);
    expect([16, 12, 8, 4].map((t) => bumperShot(t).drawn.map((d) => [d.name, d.frame])[0])).toEqual([0, 1, 2, 3].map((f) => ['biome:swamp/slime', f]));
    register({ bumper: 'bug' });
    expect(bumperShot(10).drawn).toMatchObject([{ name: 'biome:swamp/bug', frame: 1 }]);
    // Il colpo non è ancora arrivato: resta l'immagine ferma del plugin
    register({ bumper: { image: 'bug', hit: 'late' } });
    expect(bumperShot(10).drawn).toMatchObject([{ name: 'biome:swamp/bug' }]);
  });

  it('senza, o finché l\'immagine non arriva, è quello del bioma di partenza', () => {
    for (const extra of [{}, { bumper: 'late' }]) {
      register(extra);
      expect([0, 16, 11, 7, 1].map((t) => bumperShot(t).drawn)).toEqual([0, 16, 11, 7, 1].map((t) => bumperShot(t, 'jungle').drawn));
      expect(bumperShot(16).drawn).toMatchObject([{ name: 'spr_bumper', frame: 1 }]);
      register({ ...extra, base: 'ice' });
      expect(bumperShot(0).drawn).toEqual([]);
      expect(bumperShot(0).colors).toEqual(bumperShot(0, 'ice').colors);
    }
  });

  it('nell\'editor: anteprima e nome del plugin; nei biomi di serie l\'anteprima è quella che si vedrà', () => {
    const level = createBlankCustomLevel();
    const ghost = (biome: string) => {
      const rec = recorder();
      level.biome = biome;
      editorTool('bumper')!.ghost!({ ctx: rec.ctx, atlas: rec.atlas, level, cx: 88, cy: 72, floorY: 96, tick: 0, zoneProp: 'cactus' } as never);
      return rec;
    };
    register({ bumper: { image: 'bug', label: 'Fungo elastico' } });
    expect(ghost('swamp').drawn).toMatchObject([{ name: 'biome:swamp/bug', x: 88, y: 72 }]);
    expect(ownObjectLabel('swamp', 'bumper')).toBe('Fungo elastico');
    expect(ownObjectLabel('jungle', 'bumper')).toBeUndefined();
    expect(ghost('emerald').drawn).toMatchObject([{ name: 'spr_bumper', frame: 0, x: 88, y: 72 }]);
    expect(ghost('ice').drawn).toEqual([]);
    expect(ghost('ice').colors.length).toBeGreaterThan(5);
  });

  it('gli sbuffi di chi atterra hanno i colori del plugin, a turno, e la partita non cambia', () => {
    const land = (biome: string) => {
      const level = createBlankCustomLevel();
      level.biome = biome;
      const sim = StageSim.start(level, { character: 'sonic', seed: 3 });
      sim.player.y -= 120;
      sim.player.grounded = false;
      const still = { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false };
      let puffs: string[] = [];
      let track = '';
      for (let f = 0; f < 60; f++) {
        sim.step(still);
        const dots = level.objects.particles.filter((q) => q.kind === 'dot');
        if (dots.length > puffs.length) puffs = dots.map((q) => q.color);
        track += `${sim.player.y} ${dots.map((q) => `${q.x},${q.y},${q.size}`).join(' ')};`;
      }
      return { puffs, track };
    };
    register({ dust: ['#102030', '#405060', '#708090'] });
    const own = land('swamp');
    expect(own.puffs).toEqual(['#102030', '#405060', '#708090', '#102030', '#405060']);
    register();
    const plain = land('swamp');
    expect(plain.puffs).toEqual(land('jungle').puffs);
    expect(own.track).toBe(plain.track);
    expect(biomeDust('mai-registrato')).toEqual(biomeDust('emerald'));
    expect(biomeDust(undefined)).toEqual(biomeDust('emerald'));
  });
});

describe('Scenografie e nemici ridisegnati nell\'editor e alla registrazione (Milestone 9, punto 3.5)', () => {
  afterEach(() => unregisterBiomePlugin('swamp'));

  it('«Decoro» propone quelli ridisegnati dal plugin, altrimenti quelli del bioma base; nomi del plugin su strumenti e Inspector', () => {
    register();
    expect(zonePropsFor('swamp')).toEqual(zonePropsFor('jungle'));
    register({ scenery: { obelisk: { image: 'tree', label: 'Fungo' }, ice_crystal: 'tree', palm: 'tree' }, badniks: { motobug: { image: 'bug', label: 'Rospo' } } });
    expect([...zonePropsFor('swamp')].sort()).toEqual(['ice_crystal', 'obelisk']);
    expect(ownObjectLabel('swamp', 'obelisk')).toBe('Fungo');
    expect(ownObjectLabel('swamp', 'palm')).toBeUndefined();
    expect(ownObjectLabel('jungle', 'obelisk')).toBeUndefined();
    const level = createBlankCustomLevel();
    level.objects.enemies = [enemy('motobug')];
    level.biome = 'swamp';
    expect(describeSelection(level, { type: 'enemy', index: 0 })!.title).toBe('NEMICO: Rospo');
    level.biome = 'jungle';
    expect(describeSelection(level, { type: 'enemy', index: 0 })!.title).toBe('NEMICO: MotoBug');
  });

  it('l\'anteprima sotto il cursore è l\'immagine del plugin, nel punto in cui l\'oggetto verrà posato', () => {
    const level = createBlankCustomLevel();
    level.biome = 'swamp';
    const ghost = (id: string, zoneProp: 'cactus' | 'obelisk' = 'cactus') => {
      const rec = recorder();
      editorTool(id as never)!.ghost!({ ctx: rec.ctx, atlas: rec.atlas, level, cx: 88, cy: 88, floorY: 96, tick: 0, zoneProp } as never);
      return rec;
    };
    register({ scenery: { palm: 'tree', cactus: 'tree', waterfall: 'slime' }, badniks: Object.fromEntries(BADNIK_KINDS.map((k) => [k, 'bug'])) });
    expect(ghost('palm').drawn).toMatchObject([{ name: 'biome:swamp/tree', x: 88, y: 96 }]);
    expect(ghost('zone_prop').drawn).toMatchObject([{ name: 'biome:swamp/tree', x: 88, y: 96 }]);
    expect(ghost('zone_prop', 'obelisk').drawn).toEqual([]);
    expect(ghost('waterfall').strips[0]).toMatchObject({ img: 'slime', x: 72 });
    expect(ghost('ruins_pillar').drawn).toMatchObject([{ name: 'spr_ruins_pillar' }]);
    for (const kind of BADNIK_KINDS) {
      const before = level.objects.enemies.length;
      editorTool(kind)!.place!({ level, tx: 5, ty: 5, cx: 88, cy: 88, floorY: 96 } as never);
      const placed = level.objects.enemies[before];
      expect(ghost(kind).drawn[0], kind).toMatchObject({ name: 'biome:swamp/bug', x: placed.x, y: placed.y });
      unregisterBiomePlugin('swamp');
      expect(ghost(kind).drawn[0].name, kind).toMatch(/^spr_/);
      register({ badniks: Object.fromEntries(BADNIK_KINDS.map((k) => [k, 'bug'])) });
    }
  });

  it('si registra solo se i tipi sono del gioco e le immagini ci sono', () => {
    const bad: Record<string, unknown>[] = [
      { scenery: 'tree' }, { scenery: [] }, { scenery: { mushroom: 'tree' } }, { scenery: { palm: 'missing' } }, { scenery: { palm: 3 } }, { scenery: { palm: {} } },
      { scenery: { palm: { image: 'tree', frameTicks: 0 } } }, { scenery: { palm: { image: 'tree', label: 4 } } }, { scenery: { palm: 'toString' } },
      { badniks: { palm: 'bug' } }, { badniks: { motobug: 'missing' } }, { badniks: { motobug: { image: 'bug', shot: 'missing' } } },
      { badniks: { crabmeat: { image: 'bug', aim: 'missing' } } }, { badniks: { crabmeat: { fire: 'bug' } } }, { badniks: null },
      { bumper: 'missing' }, { bumper: {} }, { bumper: 4 }, { bumper: { image: 'bug', hit: 'missing' } }, { bumper: { image: 'bug', frameTicks: 0 } }, { bumper: { image: 'bug', label: 1 } },
      { dust: [] }, { dust: '#fff' }, { dust: ['#fff', 3] },
    ];
    for (const extra of bad) {
      expect(() => register(extra as Partial<BiomePlugin>), JSON.stringify(extra)).toThrow();
      expect(getBiomePlugin('swamp')).toBeUndefined();
    }
    register({ scenery: { palm: 'tree' } });
    expect(ownScenery({ get: () => undefined }, 'swamp', 'palm', 0)).toBeNull();
  });
});
