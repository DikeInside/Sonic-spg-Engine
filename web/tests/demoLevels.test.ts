import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../src/engine/constants';
import { TILE } from '../src/engine/tiles';
import { Player } from '../src/engine/player';
import type { InputState } from '../src/engine/player';
import { registerBuiltinPlugins } from '../src/game/builtinPlugins';
import { StageSim, freshStageState } from '../src/game/stageSim';
import { DEMO_LEVELS, buildPluginWorkshop } from '../src/game/demoLevels';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { deserializeLevel, serializeLevel } from '../src/game/levelSerializer';
import { sanitizeLevelJSON } from '../src/game/levelValidation';
import { clearCustomPlugins, getBadnikPlugin, getGimmickPlugin } from '../src/game/plugins';
import { ZONE_BADNIK_PLUGINS } from '../src/game/zoneBadniks';
import { ZONE_GIMMICK_PLUGINS } from '../src/game/zoneGimmicks';

const T = TILE_SIZE;
const tx = (n: number) => n * T + T / 2;
const ty = (n: number) => n * T;
const FLOOR = ty(26);
const PLATEAU = ty(18);
/** Ultima colonna dell'altopiano (tile). */
const PLATEAU_END = 60;
const PILLAR = ty(13);
/** Arco di roccia sopra il gradino (tile). */
const ARCH = { x0: 78, x1: 83, bottom: 22 };
/** Conca del Rotolascorie (tile). */
const TROUGH = { x0: 90, x1: 96 };

const idle: InputState = { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false };
const right: InputState = { ...idle, right: true };

interface Sim {
  level: LevelData;
  player: Player;
  /** Esegue `frames` frame: prima la fisica dell'eroe, poi gli oggetti (come il ciclo di gioco). */
  run: (frames: number, input: (f: number, p: Player) => InputState, until?: (p: Player) => boolean) => number;
  /** Quante volte l'eroe è stato colpito. */
  hurts: () => number;
  /** Anelli in tasca. */
  rings: () => number;
}

/** Livello di prova; senza nemici quando si verifica solo che il percorso si possa fare. */
function sim(x: number, y: number, withBadniks = false): Sim {
  const level = buildPluginWorkshop();
  if (!withBadniks) level.objects.pluginBadniks = [];
  const player = new Player(x, y, 'sonic');
  // Il passo vero del gioco (acqua, oggetti, caduta fuori dal mondo)
  const stage = new StageSim({ level, player, state: { ...freshStageState(level, 10), respawnX: x, respawnY: y } });
  let hurts = 0;
  return {
    level,
    player,
    run: (frames, input, until) => {
      for (let f = 0; f < frames; f++) {
        const inp = input(f, player);
        const wasHurt = player.hurt;
        stage.step(inp);
        if (player.hurt && !wasHurt) hurts++;
        if (until?.(player)) return f + 1;
      }
      return frames;
    },
    hurts: () => hurts,
    rings: () => stage.state.rings,
  };
}

const feet = (p: Player) => p.y + p.heightRadius;

beforeEach(() => registerBuiltinPlugins());
afterEach(() => clearCustomPlugins());

describe('Livello di prova «Officina dei plugin»', () => {
  it('è nel menu dei livelli di prova e non è un livello della campagna', () => {
    expect(DEMO_LEVELS.map((d) => d.id)).toContain('demo:plugin-workshop');
    for (const d of DEMO_LEVELS) expect(d.id.startsWith('demo:')).toBe(true);
  });

  it('contiene tutti gli otto nemici e i cinque gimmick dei plugin di zona, tutti registrati', () => {
    const level = buildPluginWorkshop();
    const badniks = new Set(level.objects.pluginBadniks.map((b) => b.kind));
    const gimmicks = new Set(level.objects.pluginGimmicks.map((g) => g.kind));
    for (const p of ZONE_BADNIK_PLUGINS) expect(badniks.has(p.kind), p.kind).toBe(true);
    for (const p of ZONE_GIMMICK_PLUGINS) expect(gimmicks.has(p.kind), p.kind).toBe(true);
    for (const k of badniks) expect(getBadnikPlugin(k), k).toBeDefined();
    for (const k of gimmicks) expect(getGimmickPlugin(k), k).toBeDefined();
  });

  it('si salva e si ricarica uguale, dentro i limiti dei livelli', () => {
    const level = buildPluginWorkshop();
    const json = serializeLevel(level);
    const clean = sanitizeLevelJSON(JSON.parse(JSON.stringify(json)));
    expect(clean).not.toBeNull();
    const again = serializeLevel(deserializeLevel(clean!));
    expect(again).toEqual(json);
    expect(level.objects.signpost!.x).toBeGreaterThan(level.spawnX + 3000);
  });

  it('il gradino dell\'altopiano non si sale con un salto: serve il pistone', () => {
    const s = sim(tx(31), FLOOR - 19);
    s.level.objects.pluginGimmicks = [];
    let best = Infinity;
    s.run(240, (f) => ({ ...right, jumpPressed: f % 40 === 20, jumpHeld: f % 40 >= 20 }), (p) => {
      if (p.x > tx(39) - T / 2) best = Math.min(best, feet(p));
      return false;
    });
    expect(s.player.x).toBeLessThan(tx(39));
    expect(best).toBe(Infinity);
  });

  it('dal pistone si arriva sull\'altopiano', () => {
    const s = sim(tx(31), FLOOR - 19);
    // Cammina fino alla botola del pistone e si ferma sopra.
    let jumped = false;
    s.run(200, (_f, p) => {
      if (!jumped && p.grounded && p.x > tx(34)) {
        jumped = true;
        return { ...idle, jumpPressed: true, jumpHeld: true };
      }
      if (jumped) return p.x < tx(37) ? { ...right, jumpHeld: true } : { ...idle, jumpHeld: true };
      return right;
    }, (p) => p.standingOnObject);
    expect(s.player.standingOnObject).toBe(true);
    // Fermo mentre sale, poi a destra sull'altopiano.
    s.run(150, () => idle);
    const frames = s.run(120, () => right, (p) => p.grounded && !p.standingOnObject && p.x > tx(41));
    expect(frames).toBeLessThan(120);
    expect(feet(s.player)).toBe(PLATEAU);
  });

  it('dall\'amaca, con due rimbalzi di fila, si arriva in cima al pilastro', () => {
    const s = sim(tx(110), FLOOR - 80);
    let bounces = 0;
    let wasUp = false;
    const reached = s.run(600, (_f, p) => {
      const up = p.ysp < 0;
      if (up && !wasUp) bounces++;
      wasUp = up;
      // Al secondo rimbalzo si sposta verso il pilastro.
      return bounces >= 2 ? right : idle;
    }, (p) => p.grounded && feet(p) === PILLAR);
    expect(reached).toBeLessThan(600);
    expect(s.player.x).toBeGreaterThan(tx(116) - T);
    expect(bounces).toBe(2);
  });

  it('il secondo rimbalzo supera la cima del pilastro con margine', () => {
    const s = sim(tx(110), FLOOR - 80);
    const apexes: number[] = [];
    let rising = false;
    s.run(400, () => idle, (p) => {
      if (rising && p.ysp >= 0) apexes.push(feet(p));
      rising = p.ysp < 0;
      return apexes.length >= 2;
    });
    // Primo rimbalzo sotto la cima, secondo almeno 20 px sopra.
    expect(apexes[0]).toBeGreaterThan(PILLAR);
    expect(apexes[1]).toBeLessThan(PILLAR - 20);
  });

  it('con un rimbalzo solo il pilastro resta troppo alto', () => {
    const s = sim(tx(110), FLOOR - 80);
    let maxUp = Infinity;
    s.run(120, () => idle, (p) => {
      maxUp = Math.min(maxUp, feet(p));
      return p.ysp > 0 && maxUp < FLOOR - 40;
    });
    expect(maxUp).toBeGreaterThan(PILLAR);
  });

  it('la zattera è ormeggiata sopra il fosso, col ponte a filo della riva', () => {
    const level = buildPluginWorkshop();
    const skiff = level.objects.pluginGimmicks.find((g) => g.kind === 'sand-skiff')!;
    // Ponte (4 px sopra il punto della zattera) alla quota della riva; scafo tutto sopra il fosso.
    expect(skiff.startY - 4).toBe(FLOOR);
    expect(skiff.startX - 24).toBe(167 * T);
  });

  it('la zattera porta l\'eroe oltre il fosso di spine', () => {
    const s = sim(167 * T + 24, ty(24));
    // Cade sulla zattera e si lascia portare.
    s.run(60, () => idle, (p) => p.standingOnObject);
    expect(s.player.standingOnObject).toBe(true);
    s.run(320, () => idle);
    const frames = s.run(90, () => right, (p) => p.grounded && !p.standingOnObject && p.x > tx(187));
    expect(frames).toBeLessThan(90);
    expect(feet(s.player)).toBe(FLOOR);
    expect(s.player.hurt).toBe(false);
  });

  it('chi arriva piano sulla zattera ci resta sopra: la zattera parte e lo raccoglie', () => {
    const s = sim(tx(163), FLOOR - 19);
    s.run(2, () => idle);
    s.player.gsp = 3.5;
    s.run(120, () => idle);
    expect(s.player.standingOnObject).toBe(true);
    expect(s.hurts()).toBe(0);
  });

  for (const speed of [4.5, 6]) {
    it(`chi supera la zattera a velocità ${speed} cade nella vasca senza spine, si ferma al bordino e risale`, () => {
      const s = sim(tx(163), FLOOR - 19);
      s.run(2, () => idle);
      s.player.gsp = speed;
      s.run(200, () => idle, (p) => p.grounded && feet(p) > FLOOR && Math.abs(p.gsp) < 0.05);
      expect(feet(s.player)).toBe(ty(28));
      expect(s.player.x).toBeLessThan(178 * T);
      expect(s.hurts()).toBe(0);
      // Torna a sinistra e con un salto risale sulla riva.
      s.run(400, (_f, p) => (p.x > tx(168) ? { ...idle, left: true } : { ...idle, left: true, jumpPressed: p.grounded, jumpHeld: true }), (p) => p.grounded && feet(p) === FLOOR);
      expect(feet(s.player)).toBe(FLOOR);
      expect(s.player.x).toBeLessThan(167 * T);
      expect(s.hurts()).toBe(0);
    });
  }

  it('cadendo in qualunque punto della buca delle spine non si esce mai dal mondo', () => {
    // Anche chi è già stato colpito e rimbalza sulle altre punte: prima la spinta laterale
    // della prima spina lo infilava nel bordino e cadeva fuori dal livello.
    const bad: string[] = [];
    for (let x = 177 * T; x <= 188 * T; x += 3) {
      for (const vx of [-4, -2, 0, 2, 4]) {
        for (const row of [24, 20]) {
          const s = sim(x, ty(row));
          s.level.objects.pluginGimmicks = [];
          s.player.xsp = vx;
          const hold: InputState = { ...idle, left: vx < 0, right: vx > 0 };
          let lowest = 0;
          let insideTerrain = false;
          s.run(240, (f) => (f < 120 ? hold : idle), (p) => {
            // Morire sulle punte (fermi, a zero anelli) è il comportamento originale: si guarda solo
            // che l'eroe vivo non scenda sotto il fondo e non finisca dentro il terreno.
            if (p.dead) return true;
            lowest = Math.max(lowest, feet(p));
            const tile = s.level.terrain.getTileIdAt(Math.floor(p.x / T), Math.floor(p.y / T), 0);
            if (tile !== TILE.EMPTY) insideTerrain = true;
            return false;
          });
          if (lowest > ty(33) || insideTerrain) bad.push(`x${x} vx${vx} riga${row}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  for (const [name, dir] of [['destra', 1], ['sinistra', -1]] as const) {
    it(`dalle spine si esce con la molla, tenendo ${name} si atterra fuori dalle spine`, () => {
      const s = sim(179 * T + 104, ty(30));
      let top = Infinity;
      s.run(30, () => idle, (p) => {
        top = Math.min(top, feet(p));
        return p.ysp < -4;
      });
      const hurtsBefore = s.hurts();
      s.run(200, () => ({ ...idle, right: dir > 0, left: dir < 0 }), (p) => {
        top = Math.min(top, feet(p));
        return p.grounded && p.ysp === 0 && top < FLOOR - 16;
      });
      expect(top).toBeLessThan(FLOOR - 16);
      expect(s.player.grounded).toBe(true);
      if (dir > 0) expect(s.player.x).toBeGreaterThan(187 * T);
      else expect(s.player.x).toBeLessThan(179 * T);
      expect(feet(s.player)).toBeLessThan(ty(32));
      expect(s.hurts()).toBe(hurtsBefore);
    });
  }

  for (const [name, input] of [['tenendo destra', right], ['senza toccare niente dopo il lancio', idle]] as const) {
    it(`l'anello turbo lancia l'eroe sulla terrazza, prima dello Strobodrone (${name})`, () => {
      const s = sim(tx(200), FLOOR - 19);
      let launched = false;
      const frames = s.run(240, (_f, p) => {
        if (p.ysp < -1) launched = true;
        return launched ? input : right;
      }, (p) => launched && p.grounded);
      expect(frames).toBeLessThan(240);
      expect(feet(s.player)).toBe(PLATEAU);
      expect(s.player.x).toBeGreaterThan(tx(217));
      // Atterra ad almeno 5 tile dallo Strobodrone (tx 240, pattuglia ±24 px).
      expect(s.player.x).toBeLessThan(tx(240) - 24 - 5 * T);
      expect(s.player.hurt).toBe(false);
    });
  }

  it('la terrazza (sospesa: sotto si passa) non si raggiunge con un salto da terra', () => {
    const s = sim(tx(209), FLOOR - 19);
    s.level.objects.pluginGimmicks = [];
    let landed = false;
    s.run(300, (f) => ({ ...right, jumpPressed: f % 40 === 5, jumpHeld: f % 40 >= 5 }), (p) => (landed = p.grounded && feet(p) === PLATEAU));
    expect(landed).toBe(false);
  });

  it('la galleria si attraversa correndo e si arriva al cartello', () => {
    const s = sim(tx(131), FLOOR - 19);
    const frames = s.run(400, () => right, (p) => p.x > tx(158));
    expect(frames).toBeLessThan(400);
    const end = sim(tx(246), FLOOR - 19);
    // tenendo destra si prende anche l'aquilone, che porta oltre il prato fino davanti al cartello
    let flew = false;
    const rings0 = end.rings();
    end.run(500, () => right, (p) => {
      flew ||= p.objectHang;
      return end.level.objects.signpost!.triggered;
    });
    expect(flew).toBe(true);
    // la fila di anelli sopra il prato si prende in volo
    expect(end.rings() - rings0).toBeGreaterThanOrEqual(4);
    expect(end.level.objects.signpost!.triggered).toBe(true);
  });
});

describe('Officina dei plugin: il percorso naturale, con i nemici', () => {
  for (const speed of [3, 4, 5, 6]) {
    it(`chi scende dall'altopiano a velocità ${speed} atterra sul gradino, lontano dalla conca`, () => {
      // Dopo la Sentinella (tx 55), a due passi dal bordo.
      const s = sim(tx(PLATEAU_END - 2), PLATEAU - 19, true);
      s.run(2, () => idle);
      s.player.gsp = speed;
      s.run(300, () => (speed === 6 ? right : idle), (p) => p.grounded && feet(p) > PLATEAU);
      expect(feet(s.player)).toBe(FLOOR);
      // Almeno 5 tile prima del bordo della conca: c'è tempo per vederla e saltarla.
      expect(s.player.x).toBeLessThan((TROUGH.x0 - 5) * T);
      expect(s.hurts()).toBe(0);
    });
  }

  // Nessun lancio dall'altopiano arriva alla conca: 12 è la velocità massima senza Super
  // (spindash a piena carica, peel-out, scarpe); Super Sonic è comunque invulnerabile.
  // Ogni lancio si prova con 10 fasi diverse della pattuglia e da più punti di partenza.
  type Launch = [string, number, (s: Sim) => void, (f: number, p: Player) => InputState];
  const spindash = (revs: number) => (s: Sim) => {
    s.run(2, () => ({ ...idle, down: true }));
    for (let i = 0; i < revs; i++) {
      s.run(1, () => ({ ...idle, down: true, jumpPressed: true, jumpHeld: true }));
      s.run(2, () => ({ ...idle, down: true }));
    }
  };
  const launches: Launch[] = [
    ...[1, 2, 3, 4, 5].flatMap((revs) =>
      [PLATEAU_END - 14, PLATEAU_END - 10, PLATEAU_END - 6, PLATEAU_END - 2].map(
        (start): Launch => [`spindash a ${revs} cariche da tx ${start}`, start, spindash(revs), () => right]
      )
    ),
    ...[8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12].map((v): Launch => [
      `rotolamento a ${v}`, PLATEAU_END - 4, (s) => { s.player.gsp = v; s.player.rolling = true; }, () => idle,
    ]),
    ...[9, 10, 11, 12].map((v): Launch => [`corsa a ${v}`, PLATEAU_END - 4, (s) => { s.player.gsp = v; }, () => right]),
  ];
  // La mossa più naturale: saltare proprio dal bordo dell'altopiano, lanciati.
  const edgeJump = (hold: InputState) => {
    let jumped = false;
    return (_f: number, p: Player): InputState => {
      if (!jumped && p.grounded && p.x > tx(PLATEAU_END - 0.6)) {
        jumped = true;
        return { ...hold, jumpPressed: true, jumpHeld: true };
      }
      return { ...hold, jumpHeld: jumped };
    };
  };
  const jumps = (): Launch[] => [
    ...[1, 2, 3, 4, 5].flatMap((revs) =>
      [PLATEAU_END - 14, PLATEAU_END - 10, PLATEAU_END - 6, PLATEAU_END - 2].map(
        (start): Launch => [`spindash a ${revs} cariche da tx ${start} e salto dal bordo`, start, spindash(revs), edgeJump(right)]
      )
    ),
    ...[6, 7, 8, 9, 10, 11, 12].map((v): Launch => [
      `corsa a ${v} e salto dal bordo`, PLATEAU_END - 4, (s) => { s.player.gsp = v; }, edgeJump(right),
    ]),
    ...[8.5, 9, 10, 11, 12].map((v): Launch => [
      `rotolamento a ${v} e salto senza tasti`, PLATEAU_END - 4, (s) => { s.player.gsp = v; s.player.rolling = true; }, edgeJump(idle),
    ]),
  ];
  /** Ogni lancio con `phases` fasi diverse della pattuglia: deve finire sul gradino, senza colpi. */
  const checkLaunches = (list: () => Launch[], phases: number) => {
    let maxLanding = 0;
    for (let i = 0; i < list().length; i++) {
      for (let k = 0; k < phases; k++) {
        const phase = Math.round((k * 480) / phases);
        const [name, start, launch, input] = list()[i];
        const s = sim(tx(start), PLATEAU - 19, true);
        s.level.objects.pluginBadniks = s.level.objects.pluginBadniks.filter((b) => b.kind === 'slag-roller');
        s.run(5 + phase, () => idle);
        launch(s);
        let after = -1;
        let landingX = 0;
        s.run(400, input, (p) => {
          if (after < 0 && p.grounded && feet(p) > PLATEAU) {
            after = 0;
            landingX = p.x;
          }
          if (after >= 0) after++;
          return after > 90;
        });
        expect(after, `${name}, fase ${phase}: atterrato`).toBeGreaterThan(90);
        expect(landingX, `${name}, fase ${phase}: sul gradino`).toBeLessThan(TROUGH.x0 * T);
        expect(s.hurts(), `${name}, fase ${phase}`).toBe(0);
        maxLanding = Math.max(maxLanding, landingX);
      }
    }
    return maxLanding;
  };
  it('chi scende dall\'altopiano lanciato atterra sul gradino, prima della conca, e non viene colpito', () => {
    checkLaunches(() => launches, 10);
  });

  it('chi salta dal bordo dell\'altopiano lanciato urta l\'arco di roccia e ricade sul gradino, senza colpi', () => {
    // Fino a velocità 12 e su 30 fasi della pattuglia: nessun atterraggio alla cieca nella conca.
    expect(checkLaunches(jumps, 30)).toBeLessThan((ARCH.x1 + 1) * T);
  }, 60_000);

  it('sotto l\'arco di roccia si passa camminando e rotolando', () => {
    for (const rolling of [false, true]) {
      const s = sim(tx(ARCH.x0 - 4), FLOOR - 19);
      s.run(2, () => idle);
      s.player.gsp = 5;
      s.player.rolling = rolling;
      s.run(120, () => (rolling ? idle : right), (p) => p.x > tx(ARCH.x1 + 1));
      expect(s.player.x).toBeGreaterThan(tx(ARCH.x1 + 1));
      expect(feet(s.player)).toBe(FLOOR);
    }
  });

  it('dal gradino, saltando dal bordo della conca di corsa, la si supera', () => {
    const s = sim(tx(80), FLOOR - 19, true);
    s.run(2, () => idle);
    s.player.gsp = 6;
    let jumped = false;
    s.run(300, (_f, p) => {
      if (!jumped && p.x > tx(TROUGH.x0 - 1.5)) {
        jumped = true;
        return { ...right, jumpPressed: true, jumpHeld: true };
      }
      return { ...right, jumpHeld: true };
    }, (p) => jumped && p.grounded);
    expect(feet(s.player)).toBe(FLOOR);
    expect(s.player.x).toBeGreaterThan((TROUGH.x1 + 1) * T);
    expect(s.hurts()).toBe(0);
  });

  for (const jumpAt of [117, 117.5]) {
    it(`dal pilastro, saltando il monitor (a tx ${jumpAt}), si scende davanti alla galleria e il checkpoint si attiva`, () => {
      const s = sim(tx(117), PILLAR - 19, true);
      s.run(2, () => idle);
      let jumped = false;
      let highestLanding = Infinity;
      s.run(500, (_f, p) => {
        if (!jumped && p.grounded && p.x > tx(jumpAt)) {
          jumped = true;
          return { ...right, jumpPressed: true, jumpHeld: true };
        }
        return { ...right, jumpHeld: !p.grounded };
      }, (p) => {
        if (!(jumped && p.grounded && p.x > tx(126) + T)) return false;
        highestLanding = feet(p);
        return true;
      });
      // Nessun tetto su cui atterrare: il primo appoggio dopo il pilastro è il pavimento davanti alla galleria.
      expect(highestLanding).toBe(FLOOR);
      expect(s.hurts()).toBe(0);
      // Poi la galleria, aspettando che il Ragnobot risalga, fino al checkpoint.
      s.run(900, (_f, p) => {
        const sp = s.level.objects.pluginBadniks.find((b) => b.kind === 'thread-spider')?.inst;
        const d = sp?.data as { state?: string; bottom?: number } | undefined;
        const safe = !sp?.alive || (d?.state === 'up' && sp.y < (d.bottom ?? 0) - 34);
        if (!safe && p.x > tx(144.5) && p.x < tx(148)) return p.gsp > 0.3 ? { ...idle, left: true } : idle;
        return right;
      }, (p) => p.x > tx(159));
      const cp = s.level.objects.checkpoints.find((c) => Math.abs(c.x - tx(158)) < T)!;
      expect(cp.activated).toBe(true);
      expect(s.hurts()).toBe(0);
    });
  }

  it('dall\'inizio al cartello senza un colpo: prato, pistone, altopiano, conca, amaca, galleria, zattera, anello', () => {
    const start = buildPluginWorkshop();
    const s = sim(start.spawnX, start.spawnY, true);
    const p = s.player;
    const o = s.level.objects;
    const gimmick = (k: string) => o.pluginGimmicks.find((g) => g.kind === k)!.inst!;
    const badnik = (k: string) => o.pluginBadniks.find((b) => b.kind === k)?.inst ?? null;
    /** Il giocatore «normale»: tiene destra e salta i monitor e i nemici che ha davanti. */
    let holdJump = 0;
    const walker = (): InputState => {
      if (holdJump > 0) {
        holdJump--;
        return { ...right, jumpHeld: true };
      }
      if (!p.grounded) return { ...right, jumpHeld: p.ysp < 0 };
      const ahead = (x: number, y: number, far: number, dy: number) => x - p.x > 0 && x - p.x < far && Math.abs(y - feet(p)) < dy;
      const monitor = o.monitors.some((m) => !m.broken && ahead(m.x, m.y, 40, 24));
      const enemy = o.pluginBadniks.some((b) => b.inst?.alive && !b.inst.intangible && ahead(b.inst.x, b.inst.y, 64, 48));
      if (monitor || enemy) {
        holdJump = 14;
        return { ...right, jumpPressed: true, jumpHeld: true };
      }
      return right;
    };
    const legs: Array<[string, number, () => InputState, () => boolean]> = [];
    const leg = (name: string, max: number, input: () => InputState, done: () => boolean) => legs.push([name, max, input, done]);

    leg('prato', 600, walker, () => p.x > tx(34));
    leg('sul pistone', 200, () => (p.x < tx(36.6) ? right : idle), () => p.standingOnObject && Math.abs(p.gsp) < 0.1);
    leg('il pistone sale', 300, () => idle, () => feet(p) <= PLATEAU + 1 && p.standingOnObject);
    leg('altopiano e discesa', 600, walker, () => p.grounded && feet(p) === FLOOR && p.x > tx(PLATEAU_END + 1));
    leg('salto della conca', 400, () => (p.grounded && p.x > tx(87.5) && p.x < tx(TROUGH.x0) ? { ...right, jumpPressed: true, jumpHeld: true } : { ...right, jumpHeld: !p.grounded }), () => p.grounded && p.x > (TROUGH.x1 + 1) * T && feet(p) === FLOOR);
    leg('sotto l\'amaca', 300, () => (p.x < tx(110.3) ? right : p.x > tx(110.9) ? { ...idle, left: true } : idle), () => p.grounded && Math.abs(p.gsp) < 0.2 && p.x > tx(110.2) && p.x < tx(111));
    let bounces = 0;
    let prevYsp = 0;
    let onHammock = false;
    leg('due rimbalzi e il pilastro', 600, () => {
      if (!onHammock) {
        onHammock = true;
        return { ...idle, jumpPressed: true, jumpHeld: true };
      }
      if (prevYsp > 0.5 && p.ysp < -2) bounces++;
      prevYsp = p.ysp;
      return bounces >= 2 ? right : idle;
    }, () => p.grounded && feet(p) === PILLAR);
    leg('giù dal pilastro', 300, () => (p.grounded && feet(p) === PILLAR && p.x > tx(117) ? { ...right, jumpPressed: true, jumpHeld: true } : { ...right, jumpHeld: !p.grounded }), () => p.grounded && feet(p) === FLOOR && p.x > tx(127));
    leg('galleria', 900, () => {
      const sp = badnik('thread-spider');
      const d = sp?.data as { state?: string; bottom?: number } | undefined;
      const safe = !sp?.alive || (d?.state === 'up' && sp.y < (d.bottom ?? 0) - 34);
      if (!safe && p.x > tx(144.5) && p.x < tx(148)) return p.gsp > 0.3 ? { ...idle, left: true } : idle;
      return right;
    }, () => p.x > tx(159));
    leg('sulla zattera', 400, () => (p.gsp > 1.2 && p.x > tx(160) ? { ...idle, left: true } : p.x < tx(166.6) ? right : idle), () => p.standingOnObject && Math.abs(p.gsp) < 0.5);
    leg('traversata', 600, () => idle, () => (gimmick('sand-skiff').data as { state: string }).state === 'stop');
    leg('riva dello Squalo', 300, walker, () => p.grounded && !p.standingOnObject && p.x > tx(188));
    leg('anello turbo', 300, walker, () => p.ysp < -3 && p.x > tx(203));
    leg('terrazza', 300, () => (p.grounded ? walker() : idle), () => p.grounded && feet(p) === PLATEAU);
    leg('cartello', 900, walker, () => o.signpost!.triggered);

    for (const [name, max, input, done] of legs) {
      const used = done() ? 0 : s.run(max, () => input(), () => done());
      expect(done(), `${name}: non finito in ${max} frame (tx ${(p.x / T).toFixed(1)})`).toBe(true);
      expect(used, name).toBeLessThan(max);
      expect(s.hurts(), `colpito durante: ${name}`).toBe(0);
    }
    expect(o.checkpoints.every((c) => c.activated)).toBe(true);
    expect(bounces).toBe(2);
  });
});
