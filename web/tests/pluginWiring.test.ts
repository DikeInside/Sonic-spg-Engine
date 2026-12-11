import { afterEach, describe, expect, it, vi } from 'vitest';
import { PHYS, TILE_SIZE } from '../src/engine/constants';
import { Player } from '../src/engine/player';
import { registerBuiltinPlugins, hopbotPlugin } from '../src/game/builtinPlugins';
import { applyInspectorField, deleteSelection, describeSelection, pickObjectAt } from '../src/game/editorOps';
import { createBlankCustomLevel, deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { resizeLevelWidth } from '../src/game/levelShare';
import { sanitizeLevelJSON } from '../src/game/levelValidation';
import { LevelObjects } from '../src/game/objects';
import { clearCustomPlugins, getBadnikPlugin, getGimmickPlugin, registerBadnikPlugin, registerGimmickPlugin } from '../src/game/plugins';
import type { BadnikPlugin } from '../src/game/plugins';
import { freshState as kitState } from './kit';

/** Pavimento del livello vuoto: riga di tile 26. */
const FLOOR_Y = 26 * TILE_SIZE;

/** Stato dei test dei plugin: 5 anelli, rinascita in (0, 0). */
const freshState = () => kitState(5, 0, 0);

/** Badnik di prova che va a sinistra di 1 px a frame e conta i passi. */
function walkerPlugin(overrides: Partial<BadnikPlugin> = {}): BadnikPlugin {
  return {
    kind: 'test_walker',
    label: 'Walker',
    hitboxRadius: 12,
    config: [{ key: 'speed', label: 'Velocità', default: 1, min: 0, max: 4, step: 0.5 }],
    create: (x, y, config) => ({ x, y, vx: -Number(config?.speed ?? 1), vy: 0, alive: true, data: { steps: 0 } }),
    step: (inst) => {
      inst.x += inst.vx;
      inst.data.steps = Number(inst.data.steps) + 1;
    },
    ...overrides,
  };
}

describe('Plugin API collegata al gioco', () => {
  afterEach(() => {
    clearCustomPlugins();
    vi.restoreAllMocks();
  });

  it('aggiorna badnik e gimmick dei plugin a ogni frame, creando le istanze quando servono', () => {
    registerBadnikPlugin(walkerPlugin());
    const lifts: number[] = [];
    registerGimmickPlugin({
      kind: 'test_lift',
      label: 'Lift',
      create: (x, y) => ({ x, y, data: {} }),
      step: (_g, ctx) => lifts.push(ctx.tick),
    });
    const level = createBlankCustomLevel();
    const b = level.objects.addPluginBadnik('test_walker', 800, FLOOR_Y - 12, { speed: 2 });
    level.objects.addPluginGimmick('test_lift', 600, FLOOR_Y - 16);
    const player = new Player(100, FLOOR_Y - 20, 'sonic');

    for (let i = 0; i < 3; i++) level.objects.update(player, level.terrain, freshState());

    expect(b.inst?.x).toBe(800 - 2 * 3);
    expect(b.inst?.data.steps).toBe(3);
    expect(lifts).toEqual([1, 2, 3]);
  });

  it('un eroe in attacco distrugge il badnik plugin e prende i punti, uno fermo si fa male', () => {
    registerBadnikPlugin(walkerPlugin({ step: () => {} }));
    const level = createBlankCustomLevel();
    const objs = level.objects;
    const b = objs.addPluginBadnik('test_walker', 300, FLOOR_Y - 12);

    const attacker = new Player(300, FLOOR_Y - 12, 'sonic');
    attacker.rolling = true;
    const state = freshState();
    objs.update(attacker, level.terrain, state);
    expect(b.inst?.alive).toBe(false);
    expect(state.score).toBe(100);
    expect(objs.events).toContain('explosion');

    const b2 = objs.addPluginBadnik('test_walker', 500, FLOOR_Y - 12);
    const victim = new Player(500, FLOOR_Y - 12, 'sonic');
    const state2 = freshState();
    objs.update(victim, level.terrain, state2);
    expect(b2.inst?.alive).toBe(true);
    expect(victim.hurt).toBe(true);
    expect(state2.rings).toBe(0);
  });

  it('i colpi sparati da un plugin diventano proiettili nemici; valori non validi vengono ignorati', () => {
    registerBadnikPlugin(
      walkerPlugin({
        step: (inst, ctx) => {
          ctx.spawnProjectile?.({ x: inst.x, y: inst.y, vx: -2, vy: 0, life: 9999 });
          ctx.spawnProjectile?.({ x: Number.NaN, y: inst.y, vx: 1, vy: 0 });
        },
      })
    );
    const level = createBlankCustomLevel();
    level.objects.addPluginBadnik('test_walker', 900, FLOOR_Y - 12);
    level.objects.update(new Player(100, FLOOR_Y - 20, 'sonic'), level.terrain, freshState());
    expect(level.objects.projectiles).toHaveLength(1);
    expect(level.objects.projectiles[0].life).toBeLessThanOrEqual(600);
    expect(level.objects.events).toContain('projectile');
  });

  it('un plugin che va in errore si spegne senza fermare il gioco', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    registerBadnikPlugin(
      walkerPlugin({
        kind: 'test_broken',
        step: () => {
          throw new Error('rotto');
        },
      })
    );
    const level = createBlankCustomLevel();
    const b = level.objects.addPluginBadnik('test_broken', 900, FLOOR_Y - 12);
    const player = new Player(100, FLOOR_Y - 20, 'sonic');
    expect(() => {
      for (let i = 0; i < 5; i++) level.objects.update(player, level.terrain, freshState());
    }).not.toThrow();
    expect(b.inst?.alive).toBe(false);
    expect(errors).toHaveBeenCalledTimes(1);
  });

  it('salva e ricarica tipo, posizione e parametri; un plugin assente resta fermo ma non si perde', () => {
    const level = createBlankCustomLevel();
    level.objects.addPluginBadnik('mystery_bot', 400, 380, { speed: 3 });
    level.objects.addPluginGimmick('mystery_fan', 420, 390, { power: 50 });
    const player = new Player(100, FLOOR_Y - 20, 'sonic');
    level.objects.update(player, level.terrain, freshState());
    expect(level.objects.pluginBadniks[0].inst).toBeNull();

    const json = serializeLevel(level);
    expect(json.pluginBadniks).toEqual([{ kind: 'mystery_bot', x: 400, y: 380, config: { speed: 3 } }]);
    expect(json.pluginGimmicks).toEqual([{ kind: 'mystery_fan', x: 420, y: 390, config: { power: 50 } }]);

    const back = deserializeLevel(sanitizeLevelJSON(JSON.parse(JSON.stringify(json)))!);
    expect(serializeLevel(back).pluginBadniks).toEqual(json.pluginBadniks);

    // Quando il plugin arriva, lo stesso livello si aggancia da solo.
    registerBadnikPlugin(walkerPlugin({ kind: 'mystery_bot' }));
    back.objects.update(player, back.terrain, freshState());
    expect(back.objects.pluginBadniks[0].inst?.x).toBe(400 - 3);
  });

  it('la validazione scarta tipi non validi e tiene solo parametri numerici', () => {
    const json = serializeLevel(createBlankCustomLevel()) as unknown as Record<string, unknown>;
    const manyKeys = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k${i}`, i]));
    json.pluginBadniks = [
      { kind: 'Bad Kind!', x: 10, y: 10 },
      { kind: 'ok_bot', x: 10, y: 10, config: { speed: 2, label: 'x', 'bad key': 1, nested: { a: 1 } } },
      { kind: 'ok_bot', x: 'nope', y: 10 },
      { kind: 'many_keys', x: 20, y: 10, config: manyKeys },
    ];
    json.pluginGimmicks = 'non un elenco';
    expect(sanitizeLevelJSON(json)).toBeNull();

    json.pluginGimmicks = [{ kind: 'fan', x: 1, y: 2, extra: 'via' }];
    const clean = sanitizeLevelJSON(json)!;
    expect(clean.pluginBadniks).toHaveLength(2);
    expect(clean.pluginBadniks![0]).toEqual({ kind: 'ok_bot', x: 10, y: 10, config: { speed: 2 } });
    expect(Object.keys(clean.pluginBadniks![1].config!)).toHaveLength(16);
    expect(clean.pluginGimmicks).toEqual([{ kind: 'fan', x: 1, y: 2, config: {} }]);
  });

  it("nell'editor si seleziona, si regola nell'Inspector e si cancella", () => {
    registerBadnikPlugin(walkerPlugin());
    const level = createBlankCustomLevel();
    const b = level.objects.addPluginBadnik('test_walker', 700, FLOOR_Y - 12);
    level.objects.update(new Player(100, FLOOR_Y - 20, 'sonic'), level.terrain, freshState());
    expect(b.inst).not.toBeNull();

    const sel = pickObjectAt(level, 702, FLOOR_Y - 10);
    expect(sel).toEqual({ type: 'pluginBadnik', index: 0 });
    const model = describeSelection(level, sel)!;
    expect(model.title).toBe('NEMICO: Walker');
    expect(model.fields).toEqual([
      expect.objectContaining({ key: 'cfg:speed', value: 1, min: 0, max: 4, step: 0.5 }),
    ]);

    expect(applyInspectorField(level, sel, 'cfg:speed', '3,2')).toBe(true);
    expect(b.config.speed).toBe(3); // portato al passo di 0.5
    expect(b.inst).toBeNull(); // si ricrea con il nuovo valore
    expect(applyInspectorField(level, sel, 'cfg:speed', 'abc')).toBe(false);
    expect(applyInspectorField(level, sel, 'cfg:ignoto', 1)).toBe(false);
    expect(applyInspectorField(level, sel, 'cfg:speed', 99)).toBe(true);
    expect(b.config.speed).toBe(4);

    expect(deleteSelection(level, sel!)).toBe(true);
    expect(level.objects.pluginBadniks).toHaveLength(0);
  });

  it('restringendo la mappa toglie anche gli oggetti dei plugin oltre il bordo', () => {
    const level = createBlankCustomLevel();
    level.objects.addPluginBadnik('any_bot', 150 * TILE_SIZE, 300);
    level.objects.addPluginBadnik('any_bot', 190 * TILE_SIZE, 300);
    level.objects.addPluginGimmick('any_fan', 195 * TILE_SIZE, 300);
    const shrunk = resizeLevelWidth(level, 160);
    expect(shrunk.objects.pluginBadniks.map((b) => b.startX)).toEqual([150 * TILE_SIZE]);
    expect(shrunk.objects.pluginGimmicks).toHaveLength(0);
  });
});

describe('Plugin di esempio inclusi', () => {
  afterEach(() => clearCustomPlugins());

  it('si registrano una volta sola e compaiono nei registri', () => {
    registerBuiltinPlugins();
    registerBuiltinPlugins();
    expect(getBadnikPlugin('hopbot')).toBe(hopbotPlugin);
    expect(getGimmickPlugin('updraft_fan')?.label).toBe('Ventola');
  });

  it('Hopbot salta, ricade sul pavimento e resta nella sua zona di pattuglia', () => {
    registerBuiltinPlugins();
    const level = createBlankCustomLevel();
    const startY = FLOOR_Y - hopbotPlugin.hitboxRadius;
    const hop = level.objects.addPluginBadnik('hopbot', 1600, startY, { patrol: 32, hop: 48, wait: 20 });
    const player = new Player(1400, FLOOR_Y - 20, 'sonic');
    let minY = Infinity;
    for (let i = 0; i < 400; i++) {
      level.objects.update(player, level.terrain, freshState());
      minY = Math.min(minY, hop.inst!.y);
      expect(Math.abs(hop.inst!.x - 1600)).toBeLessThanOrEqual(32);
    }
    expect(startY - minY).toBeGreaterThan(40); // ha saltato davvero
    // Fermo tra un salto e l'altro, di nuovo appoggiato al pavimento.
    for (let i = 0; i < 200 && (hop.inst!.data as { airborne: boolean }).airborne; i++) {
      level.objects.update(player, level.terrain, freshState());
    }
    expect(hop.inst!.y).toBeCloseTo(startY, 0);
    expect(hop.inst!.alive).toBe(true);
  });

  it('la Ventola spinge in alto chi ci entra in volo, non chi è a terra', () => {
    registerBuiltinPlugins();
    const level = createBlankCustomLevel();
    level.objects.addPluginGimmick('updraft_fan', 500, FLOOR_Y - 16, { height: 112, power: 40 });

    const flyer = new Player(500, FLOOR_Y - 60, 'sonic');
    flyer.grounded = false;
    flyer.ysp = 2;
    level.objects.update(flyer, level.terrain, freshState());
    expect(flyer.ysp).toBeCloseTo(2 - 0.4 - PHYS.GRV, 5);

    const walker = new Player(500, FLOOR_Y - 20, 'sonic');
    walker.grounded = true;
    walker.ysp = 0;
    level.objects.update(walker, level.terrain, freshState());
    expect(walker.ysp).toBe(0);
  });

  it('un oggetto plugin che non è un nemico non entra nella lista dei nemici classici', () => {
    const objs = new LevelObjects();
    objs.addPluginBadnik('solo_plugin', 0, 0);
    expect(objs.enemies).toHaveLength(0);
    expect(objs.pluginBadniks).toHaveLength(1);
  });
});
