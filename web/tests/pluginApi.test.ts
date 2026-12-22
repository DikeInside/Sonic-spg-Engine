import { afterEach, describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { TILE } from '../src/engine/tiles';
import { Player } from '../src/engine/player';
import { pluginLinkGroups } from '../src/game/editorPreview';
import { createBlankCustomLevel } from '../src/game/levelSerializer';
import { LevelObjects } from '../src/game/objects';
import { PLUGIN_EVENT_SOUNDS, PLUGIN_SOUNDS, clearCustomPlugins, registerBadnikPlugin, registerGimmickPlugin } from '../src/game/plugins';
import type { GimmickPlugin, PluginSound } from '../src/game/plugins';
import { StageSim } from '../src/game/stageSim';
import { NO_INPUT, freshState } from './kit';

const T = TILE_SIZE;
const FLOOR_Y = 26 * T;

/** Una scatola piena 32×32 appoggiata al pavimento; con `move` scivola avanti e indietro. */
function crate(overrides: Partial<GimmickPlugin> = {}): GimmickPlugin {
  return {
    kind: 'test_crate',
    label: 'Cassa di prova',
    create: (x, y) => ({ x, y, data: { t: 0 } }),
    step: (g) => {
      g.solidBox = { halfW: 16, halfH: 16, cx: g.x, cy: g.y - 16 };
    },
    ...overrides,
  };
}

function simWith(setup: (level: ReturnType<typeof createBlankCustomLevel>) => void, heroX: number, heroY = FLOOR_Y - 20) {
  const level = createBlankCustomLevel();
  level.objects = new LevelObjects();
  setup(level);
  const player = new Player(heroX, heroY);
  return new StageSim({ level, player, state: freshState(10, heroX, heroY) });
}

afterEach(() => clearCustomPlugins());

describe('Plugin API: solidi a scatola (Milestone 8, punto 10)', () => {
  it('correndo contro la scatola ci si ferma al suo fianco', () => {
    registerGimmickPlugin(crate());
    const sim = simWith((l) => l.objects.addPluginGimmick('test_crate', 60 * T, FLOOR_Y), 50 * T);
    for (let f = 0; f < 120; f++) sim.step({ ...NO_INPUT, right: true });
    expect(sim.player.x).toBeLessThanOrEqual(60 * T - 16 - sim.player.widthRadius + 0.01);
    expect(sim.player.x).toBeGreaterThan(60 * T - 16 - sim.player.widthRadius - 2);
    expect(sim.player.grounded).toBe(true);
  });

  it('cadendoci sopra ci si appoggia, anche da in alto e veloci', () => {
    registerGimmickPlugin(crate());
    const sim = simWith((l) => l.objects.addPluginGimmick('test_crate', 60 * T, FLOOR_Y), 60 * T, FLOOR_Y - 200);
    let landed = false;
    for (let f = 0; f < 90; f++) {
      sim.step(NO_INPUT);
      if (sim.player.grounded) landed = true;
    }
    expect(landed).toBe(true);
    expect(sim.player.y + sim.player.heightRadius).toBeCloseTo(FLOOR_Y - 32, 0);
  });

  it('saltando da sotto si sbatte la testa', () => {
    // scatola sospesa: il fondo a 40 px dal pavimento
    registerGimmickPlugin(crate({ step: (g) => (g.solidBox = { halfW: 24, halfH: 8, cx: g.x, cy: FLOOR_Y - 48 }) }));
    const sim = simWith((l) => l.objects.addPluginGimmick('test_crate', 60 * T, FLOOR_Y), 60 * T);
    for (let f = 0; f < 5; f++) sim.step(NO_INPUT);
    let top = Infinity;
    for (let f = 0; f < 60; f++) {
      sim.step({ ...NO_INPUT, jumpHeld: true, jumpPressed: f === 0 });
      top = Math.min(top, sim.player.y - sim.player.heightRadius);
    }
    expect(top).toBeGreaterThanOrEqual(FLOOR_Y - 40 - 0.01);
  });

  it('una scatola che si sposta porta con sé chi ci sta sopra', () => {
    registerGimmickPlugin(
      crate({
        step: (g, ctx) => {
          const dx = ctx.tick % 120 < 60 ? 1 : -1;
          g.x += dx;
          g.solidBox = { halfW: 24, halfH: 8, cx: g.x, cy: FLOOR_Y - 64, dx };
        },
      })
    );
    const sim = simWith((l) => l.objects.addPluginGimmick('test_crate', 60 * T, FLOOR_Y), 60 * T, FLOOR_Y - 120);
    for (let f = 0; f < 30; f++) sim.step(NO_INPUT);
    expect(sim.player.grounded).toBe(true);
    const offset = sim.player.x - sim.level.objects.pluginGimmicks[0].inst!.x;
    for (let f = 0; f < 40; f++) sim.step(NO_INPUT);
    expect(sim.player.x - sim.level.objects.pluginGimmicks[0].inst!.x).toBeCloseTo(offset, 5);
    expect(sim.level.objects.pluginGimmicks[0].inst!.carrying).toBe(1);
  });
});

describe('Plugin API: scatole che si muovono addosso (revisione del punto 10)', () => {
  it('una scatola che scende su chi sta fermo a terra lo schiaccia, non lo spinge nel pavimento', () => {
    registerGimmickPlugin(
      crate({
        create: (x, y) => ({ x, y, data: { cy: FLOOR_Y - 200 } }),
        step: (g) => {
          const d = g.data as { cy: number };
          const next = Math.min(FLOOR_Y - 12 - 16, d.cy + 4);
          g.solidBox = { halfW: 24, halfH: 16, cx: g.x, cy: next, dy: next - d.cy };
          d.cy = next;
        },
      })
    );
    const sim = simWith((l) => l.objects.addPluginGimmick('test_crate', 60 * T, FLOOR_Y), 60 * T);
    let deepest = 0;
    for (let f = 0; f < 80 && !sim.player.dead; f++) {
      sim.step(NO_INPUT);
      deepest = Math.max(deepest, sim.player.y + sim.player.heightRadius);
    }
    expect(sim.player.dead).toBe(true);
    expect(deepest).toBeLessThanOrEqual(FLOOR_Y + 0.01);
  });

  it('una scatola che spinge di lato contro un muro schiaccia; non porta l\'eroe dentro il muro', () => {
    registerGimmickPlugin(
      crate({
        create: (x, y) => ({ x, y, data: { cx: x } }),
        step: (g) => {
          const d = g.data as { cx: number };
          const next = Math.min(80 * T, d.cx + 2);
          g.solidBox = { halfW: 16, halfH: 24, cx: next, cy: FLOOR_Y - 24, dx: next - d.cx };
          d.cx = next;
        },
      })
    );
    const sim = simWith((l) => {
      for (let ty = 20; ty < 26; ty++) l.terrain.setTile(81, ty, TILE.DIRT_FULL);
      l.objects.addPluginGimmick('test_crate', 70 * T, FLOOR_Y);
    }, 79 * T);
    let maxRight = 0;
    for (let f = 0; f < 120 && !sim.player.dead; f++) {
      sim.step(NO_INPUT);
      maxRight = Math.max(maxRight, sim.player.x + sim.player.widthRadius);
    }
    expect(sim.player.dead).toBe(true);
    expect(maxRight).toBeLessThanOrEqual(81 * T + 0.01);
  });

  it('a 16 px/frame non si attraversa una scatola sottile: si esce dalla parte da cui si arriva', () => {
    registerGimmickPlugin(crate({ step: (g) => (g.solidBox = { halfW: 4, halfH: 24, cx: g.x, cy: FLOOR_Y - 24 }) }));
    for (let start = 0; start < 16; start++) {
      const sim = simWith((l) => l.objects.addPluginGimmick('test_crate', 60 * T + start, FLOOR_Y), 50 * T);
      sim.step(NO_INPUT);
      sim.player.rolling = true;
      sim.player.gsp = 16;
      for (let f = 0; f < 20; f++) sim.step(NO_INPUT);
      expect(sim.player.x).toBeLessThan(60 * T + start);
    }
  });

  it('un badnik spento per un errore non torna in vita alla rinascita', () => {
    registerBadnikPlugin({
      kind: 'test_broken',
      label: 'Rotto',
      hitboxRadius: 8,
      create: (x, y) => ({ x, y, vx: 0, vy: 0, alive: true, data: {} }),
      step: () => {
        throw new Error('rotto');
      },
      onRespawn: (b) => {
        b.alive = true;
      },
    });
    const sim = simWith((l) => l.objects.addPluginBadnik('test_broken', 120 * T, FLOOR_Y - 8), 60 * T);
    sim.step(NO_INPUT);
    expect(sim.level.objects.pluginBadniks[0].inst!.alive).toBe(false);
    sim.respawn();
    expect(sim.level.objects.pluginBadniks[0].inst!.alive).toBe(false);
  });
});

describe('Plugin API: collegamenti fra oggetti', () => {
  /** Interruttore: si accende quando l'eroe ci sale e resta acceso. Porta: scatola che sparisce col canale acceso. */
  function registerSwitchAndDoor() {
    registerGimmickPlugin({
      kind: 'test_switch',
      label: 'Interruttore',
      config: [{ key: 'channel', label: 'Canale', default: 1, min: 0, max: 255 }],
      create: (x, y, config) => ({ x, y, data: { channel: Number(config?.channel ?? 1) } }),
      step: (g, ctx) => {
        g.solid = { halfW: 16, topY: g.y - 8 };
        if ((g.carrying ?? 0) > 0) ctx.setSignal?.(Number(g.data.channel), true);
      },
    });
    registerGimmickPlugin({
      kind: 'test_door',
      label: 'Porta',
      config: [{ key: 'channel', label: 'Canale', default: 1, min: 0, max: 255 }],
      create: (x, y, config) => ({ x, y, data: { channel: Number(config?.channel ?? 1) } }),
      step: (g, ctx) => {
        g.data.open = ctx.signal?.(Number(g.data.channel)) === true;
        g.solidBox = g.data.open ? null : { halfW: 8, halfH: 48, cx: g.x, cy: g.y - 48 };
      },
    });
  }

  it('l\'interruttore sotto l\'eroe apre la porta collegata, un fotogramma dopo, e la porta resta aperta', () => {
    registerSwitchAndDoor();
    const sim = simWith((l) => {
      l.objects.addPluginGimmick('test_door', 70 * T, FLOOR_Y, { channel: 3 });
      l.objects.addPluginGimmick('test_switch', 60 * T, FLOOR_Y, { channel: 3 });
    }, 60 * T, FLOOR_Y - 40);
    const door = () => sim.level.objects.pluginGimmicks[0].inst!;
    let firstOn = -1;
    let firstOpen = -1;
    for (let f = 0; f < 20; f++) {
      sim.step(NO_INPUT);
      if (firstOn < 0 && sim.level.objects.signal(3)) firstOn = f;
      if (firstOpen < 0 && door().data.open) firstOpen = f;
    }
    expect(firstOpen).toBe(firstOn + 1);
    expect(sim.level.objects.signal(3)).toBe(true);
    expect(door().data.open).toBe(true);
    // si cammina oltre la porta aperta
    for (let f = 0; f < 120; f++) sim.step({ ...NO_INPUT, right: true });
    expect(sim.player.x).toBeGreaterThan(70 * T + 16);
    expect(door().data.open).toBe(true);
  });

  it('un canale di un altro numero non apre la porta; canali fuori da 0..255 non esistono', () => {
    registerSwitchAndDoor();
    const sim = simWith((l) => {
      l.objects.addPluginGimmick('test_door', 70 * T, FLOOR_Y, { channel: 4 });
      l.objects.addPluginGimmick('test_switch', 60 * T, FLOOR_Y, { channel: 3 });
    }, 60 * T, FLOOR_Y - 40);
    for (let f = 0; f < 20; f++) sim.step(NO_INPUT);
    expect(sim.level.objects.pluginGimmicks[0].inst!.data.open).toBe(false);
    const o = new LevelObjects();
    o.setSignal(300, true);
    o.setSignal(-1, true);
    expect(o.signal(300)).toBe(false);
    expect(o.signal(-1)).toBe(false);
  });

  it('nell\'editor si disegna la linea fra gli oggetti dello stesso canale', () => {
    registerSwitchAndDoor();
    const o = new LevelObjects();
    o.addPluginGimmick('test_door', 700, 400, { channel: 3 });
    o.addPluginGimmick('test_switch', 300, 400, { channel: 3 });
    o.addPluginGimmick('test_switch', 900, 400, { channel: 9 });
    const groups = pluginLinkGroups(o);
    expect([...groups.keys()]).toEqual([3]);
    expect(groups.get(3)!.map((p) => p.x)).toEqual([300, 700]);
  });
});

describe('Plugin API: rinascita, suoni, livello di disegno', () => {
  it('alla rinascita a un segnapunti si chiama onRespawn di gimmick e badnik, anche dei badnik battuti', () => {
    const calls: string[] = [];
    registerGimmickPlugin(
      crate({
        onRespawn: (g, ctx) => {
          calls.push('gimmick');
          g.data.t = 0;
          ctx.setSignal(7, true);
        },
      })
    );
    registerBadnikPlugin({
      kind: 'test_badnik',
      label: 'Badnik di prova',
      hitboxRadius: 8,
      create: (x, y) => ({ x, y, vx: 0, vy: 0, alive: true, data: {} }),
      step: () => {},
      onRespawn: (b) => {
        calls.push(`badnik ${b.alive}`);
        b.alive = true;
      },
    });
    const sim = simWith((l) => {
      l.objects.addPluginGimmick('test_crate', 80 * T, FLOOR_Y);
      l.objects.addPluginBadnik('test_badnik', 120 * T, FLOOR_Y - 8);
    }, 60 * T);
    sim.step(NO_INPUT);
    sim.level.objects.pluginBadniks[0].inst!.alive = false;
    sim.respawn();
    expect(calls).toEqual(['gimmick', 'badnik false']);
    expect(sim.level.objects.pluginBadniks[0].inst!.alive).toBe(true);
    // un canale rimesso alla rinascita vale subito
    expect(sim.level.objects.signal(7)).toBe(true);
  });

  it('un onRespawn che va in errore spegne quel plugin, il gioco va avanti', () => {
    registerGimmickPlugin(
      crate({
        onRespawn: () => {
          throw new Error('rotto');
        },
      })
    );
    const sim = simWith((l) => l.objects.addPluginGimmick('test_crate', 80 * T, FLOOR_Y), 60 * T);
    sim.step(NO_INPUT);
    expect(() => sim.respawn()).not.toThrow();
    for (let f = 0; f < 5; f++) sim.step(NO_INPUT);
  });

  it('i suoni nuovi sono solo suoni: un plugin che suona giant_ring non fa partire lo Special Stage', () => {
    expect(PLUGIN_SOUNDS.length).toBeGreaterThan(20);
    for (const s of PLUGIN_EVENT_SOUNDS) expect(PLUGIN_SOUNDS).toContain(s);
    const sounds: PluginSound[] = ['ring', 'checkpoint', 'spring', 'break_ledge'];
    registerGimmickPlugin(crate({ step: (_g, ctx) => sounds.forEach((s) => ctx.playSound?.(s)) }));
    const sim = simWith((l) => l.objects.addPluginGimmick('test_crate', 80 * T, FLOOR_Y), 60 * T);
    const result = sim.step(NO_INPUT);
    expect(result).toBe('ok');
    const sfx = sim.cues.filter((c) => c.kind === 'sfx').map((c) => (c as { name: string }).name);
    expect(sfx).toEqual(expect.arrayContaining(['ring', 'checkpoint', 'spring', 'break_ledge']));
    // 'giant_ring' non è fra i suoni dei plugin: ignorato
    expect((PLUGIN_SOUNDS as readonly string[]).includes('giant_ring')).toBe(false);
    registerGimmickPlugin(crate({ kind: 'test_crate2', step: (_g, ctx) => ctx.playSound?.('giant_ring' as PluginSound) }));
    const sim2 = simWith((l) => l.objects.addPluginGimmick('test_crate2', 80 * T, FLOOR_Y), 60 * T);
    expect(sim2.step(NO_INPUT)).toBe('ok');
  });

  it('i badnik dei plugin possono suonare e leggere i canali', () => {
    let seen: boolean | undefined;
    registerBadnikPlugin({
      kind: 'test_listener',
      label: 'Ascolta',
      hitboxRadius: 8,
      create: (x, y) => ({ x, y, vx: 0, vy: 0, alive: true, data: {} }),
      step: (_b, ctx) => {
        seen = ctx.signal?.(5);
        ctx.playSound?.('skid');
      },
    });
    const sim = simWith((l) => l.objects.addPluginBadnik('test_listener', 120 * T, FLOOR_Y - 8), 60 * T);
    sim.level.objects.setSignal(5, true);
    sim.step(NO_INPUT);
    expect(seen).toBe(false);
    sim.step(NO_INPUT);
    expect(seen).toBe(true);
    expect(sim.cues.some((c) => c.kind === 'sfx' && (c as { name: string }).name === 'skid')).toBe(true);
  });
});
