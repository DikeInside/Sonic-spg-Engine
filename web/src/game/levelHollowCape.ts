import { TILE_SIZE } from '../engine/constants';
import { type Curve, RockCanvas, flat, launchCurve, straightRoad } from '../engine/rockCanvas';
import { TerrainMap } from '../engine/terrain';
import { campaignBadnikConfig } from './campaignBadniks';
import type { LevelData } from './levelEmeraldCoast';
import type { EnemyObj } from './objectTypes';
import { LevelObjects } from './objects';

/**
 * «Il capo scavato», primo luogo della nuova Emerald Coast (Milestone 7, «luoghi, non corridoi»), seconda versione:
 * bozza approvata dal proprietario il 26/12/2026. Finché l'Act non è finito non entra nella campagna: si gioca
 * dall'editor, menu TEMPLATE → LIVELLI DI PROVA, e si vede sulla pagina della mappa.
 *
 * L'azione del luogo è lanciarsi. La prima versione era una sola grande onda; questa è fatta di pezzi corti, e ognuno
 * lancia nel seguente: discesa, giro della morte, curva di lancio, atterraggio più in alto. I pendii sono dritti, con
 * tratti piani in mezzo (`straightRoad`). Le strade stanno una sopra l'altra:
 * - in alto il dorso del capo, poi le isole sul mare: si va da un pezzo all'altro in volo, e chi sbaglia cade sulla strada sotto;
 * - in mezzo la galleria con il giro della morte. In fondo, un muro da rompere rotolando apre una finestra sul mare; chi
 *   non lo rompe prende lo scivolo, che torna indietro verso il pozzo;
 * - in basso la grotta: dal pozzo si riparte a destra, una curva di lancio porta nella cupola, e si esce sul ponte.
 * Il pozzo fra l'isola di roccia e il capo le unisce: una corrente lungo la parete sinistra riporta in alto, e a metà c'è una
 * stanza segreta. Dal mare la risacca spinge sul fondale che risale fino alla molla sotto la scogliera.
 */
const T = TILE_SIZE;
const W = 404;
const H = 136;
const SEA = 117;

/** Misure del luogo, in tile, e posti che usano i test. */
export const HOLLOW_CAPE = {
  width: W,
  height: H,
  sea: SEA,
  start: { tx: 4, floor: 30 },
  /** I giri della morte: centro, riga del pavimento, raggio. */
  loops: [[42, 38, 7], [150, 64, 7], [311, 66, 6]] as readonly (readonly [number, number, number])[],
  /** Le curve di lancio verso destra: colonna del piede, riga del piede, raggio. */
  lips: [[77, 44.5, 3], [178, 44.5, 3], [184, 116, 6]] as readonly (readonly [number, number, number])[],
  /** L'isola in cielo, per chi prende la prima curva di lancio con molta velocità. */
  skyIsle: [89, 106] as readonly [number, number],
  /**
   * Il pozzo fra l'isola di roccia e il capo, e la corrente lungo la parete sinistra. In basso si ferma sopra la bocca
   * dello scivolo: chi esce correndo ci passa sotto e finisce nella grotta, chi salta la prende e torna in alto. In cima
   * si ferma sotto il bordo: chi corre fuori dall'isola di roccia non è sollevato.
   */
  shaft: [112, 124] as readonly [number, number],
  shaftFloor: 112,
  updraft: { x: 114, width: 4, top: 43, bottom: 97, speed: 6 },
  /** La stanza segreta nella parete sinistra del pozzo. */
  secret: { x: [84, 112] as readonly [number, number], floor: 70 },
  /** Il capo, dal pozzo alla scogliera sul mare. */
  cape: [124, 214] as readonly [number, number],
  /** La sala in fondo alla galleria: a destra la chiude il muro da rompere, in basso comincia lo scivolo. */
  hall: [180, 192] as readonly [number, number],
  breakable: { x: 193, floor: 71 },
  /** Il ponte di tronchi fra la grotta e lo scoglio basso: colonna, riga, tronchi. */
  bridge: { tx: 214, row: 110, logs: 18 },
  highIsle: [236, 258] as readonly [number, number],
  lowIsle: [232, 258] as readonly [number, number],
  middleIsle: [262, 272] as readonly [number, number],
  /** La terra ferma, con la molla rossa ai piedi della scogliera. */
  mainland: 284,
  checkpoints: [128, 287] as readonly number[],
  signpost: 394,
};

/** Il terreno del luogo, prima di diventare tile: serve anche per posare gli oggetti sul pavimento. */
function drawRock(): { rock: RockCanvas; caves: [number, number, Curve, Curve][] } {
  const P = HOLLOW_CAPE;
  const rock = new RockCanvas(W, H);
  const caves: [number, number, Curve, Curve][] = [];
  const cave = (x0: number, x1: number, top: Curve, bottom: Curve) => {
    rock.carve(x0, x1, top, bottom);
    caves.push([x0, x1, top, bottom]);
  };
  /** Isola sospesa: la cima è una strada, sotto c'è la pancia di roccia, profonda `deep`. */
  const isle = (top: readonly (readonly [number, number])[], deep: number) => {
    const [[x0, y0], [x1, y1]] = [top[0], top[top.length - 1]];
    const [w, low] = [x1 - x0, Math.max(y0, y1)];
    rock.fill(x0, x1, straightRoad(top), straightRoad([[x0, y0 + 2.5], [x0 + w * 0.3, low + deep * 0.8], [x0 + w * 0.6, low + deep], [x1, y1 + 2.5]]));
  };
  const [slopeLip, ridgeLip, caveLip] = P.lips;
  const [s0, s1] = P.shaft;
  const [, c1] = P.cape;

  // La partenza: discesa, piano con il giro della morte, discesa, curva di lancio verso l'isola di roccia
  rock.fill(0, slopeLip[0], straightRoad([[0, 30], [14, 30], [30, 38], [53, 38], [66, 44.5], [77, 44.5]]));
  rock.fill(slopeLip[0], 80, launchCurve(...slopeLip));
  isle([[P.skyIsle[0], 27], [94, 26], [101, 26], [P.skyIsle[1], 27.5]], 5);
  rock.fill(80, s0, straightRoad([[80, 41.5], [92, 41.5], [102, 44.5], [106, 44.5], [s0, 42]]));

  // Il pozzo: in fondo a sinistra la parete curva rimanda a destra chi arriva dallo scivolo
  rock.fill(s0, s1, flat(P.shaftFloor));
  rock.fill(s0, 119, launchCurve(119, P.shaftFloor, 7, -1));

  // Il capo, da fuori: il dorso, la seconda curva di lancio, il trampolino sul mare
  rock.fill(s1, ridgeLip[0], straightRoad([[124, 42], [132, 42], [142, 38], [150, 38], [164, 44.5], [178, 44.5]]));
  rock.fill(ridgeLip[0], 181, launchCurve(...ridgeLip));
  rock.fill(181, c1, straightRoad([[181, 41.5], [190, 41.5], [206, 49], [c1, 46.5]]));

  // La galleria di mezzo: il soffitto si alza sopra il giro della morte
  const gallery = straightRoad([[124, 60], [128, 60], [138, 64], [162, 64], [173, 70], [180, 69]]);
  cave(s1, 138, straightRoad([[124, 51.5], [130, 52], [138, 50]]), gallery);
  cave(138, 162, (x) => 48.5 + ((x - P.loops[1][0]) / 12) ** 2 * 3, gallery);
  cave(162, 180, straightRoad([[162, 51.5], [166, 56], [180, 60]]), gallery);
  // La sala in fondo: la parete destra si incurva e diventa lo scivolo, che torna indietro fino al pozzo
  const [h0, h1] = P.hall;
  const slide = straightRoad([[124, 101], [150, 99.5], [170, 98], [192, 76]]);
  const bend = h1 - 8 * (1 - Math.SQRT1_2);
  const hallFloor: Curve = (x) => (x < bend ? slide(x) : 76 + (h1 - bend) - 8 * Math.SQRT1_2 + Math.sqrt(Math.max(0, 64 - (x - 184) ** 2)));
  cave(h0, h1, straightRoad([[180, 60], [186, 58], [192, 62]]), hallFloor);
  cave(s1, h0, straightRoad([[124, 92], [140, 90], [158, 87], [172, 76], [180, 74.5]]), slide);
  // La finestra sul mare, dietro il muro da rompere
  cave(h1, c1, straightRoad([[192, 67], [195, 67], [199, 64], [214, 63]], 1), straightRoad([[192, 71], [200, 71], [208, 73], [214, 71.5]]));
  // La stanza segreta
  cave(...P.secret.x, straightRoad([[84, 66], [88, 62], [98, 61], [112, 61]]), straightRoad([[84, 70], [92, 70], [104, 70], [112, 69]]));
  // La grotta bassa: dal pozzo al mare, con la curva di lancio nella cupola e una sporgenza a mezz'aria
  const roof = straightRoad([[124, 105], [160, 104.5], [172, 101], [182, 91], [192, 87], [202, 89], [214, 90]]);
  cave(s1, caveLip[0], roof, straightRoad([[112, 112], [132, 112], [140, 109], [148, 112], [158, 116], [184, 116]]));
  cave(caveLip[0], 190, roof, launchCurve(...caveLip));
  cave(190, c1, roof, flat(P.bridge.row));
  rock.fill(202, c1, straightRoad([[202, 98], [214, 97]]), straightRoad([[202, 100], [206, 103], [214, 104]]));

  // Il mare: il fondale risale fino allo scoglio sotto la scogliera, piano, così ci riesce anche chi parte da fermo; sopra, tre isole
  const main = P.mainland;
  rock.fill(c1, main, straightRoad([[214, 126], [226, 126], [279, 109]]));
  rock.fill(...P.lowIsle, straightRoad([[232, 110], [241, 110], [251, 106], [258, 105]]), straightRoad([[232, 112], [238, 114.5], [249, 114.5], [258, 107.5]]));
  isle([[P.highIsle[0], 63], [242, 63], [254, 68], [P.highIsle[1], 68]], 7);
  isle([[P.middleIsle[0], 86], [266, 85], [P.middleIsle[1], 86]], 5);

  // La terra ferma: sopra si corre sul bordo, sotto in galleria; le due strade si ritrovano nella grande discesa
  const ceiling = straightRoad([[284, 72], [296, 73], [312, 74], [322, 69]]);
  const ground = straightRoad([[284, 80], [298, 80], [304, 83], [318, 83], [346, 107], [352, 109], [W, 109]]);
  rock.fill(main, W, ground);
  rock.fill(main, 322, straightRoad([[284, 62], [292, 62], [300, 66], [322, 66]]), ceiling);
  caves.push([main, 322, ceiling, ground]);
  return { rock, caves };
}

export function buildHollowCape(): LevelData {
  const P = HOLLOW_CAPE;
  const { rock, caves } = drawRock();
  const terrain = new TerrainMap(W, H);
  const objects = new LevelObjects();
  rock.stampTo(terrain);
  for (const [cx, foot, r] of P.loops) terrain.stampLoop(cx, foot, r);

  // Pareti di fondo delle grotte: strisce di colonne con la stessa altezza, un tile dentro la roccia sopra e sotto
  for (const [x0, x1, top, bottom] of caves) {
    let run: { x: number; a: number; b: number; w: number } | null = null;
    const close = () => run && objects.addBackWall(run.x * T, run.a * T, run.w * T, (run.b - run.a) * T);
    for (let tx = Math.floor(x0); tx < Math.ceil(x1); tx++) {
      // Tutta la colonna, da un lato all'altro: sotto un soffitto in pendenza non deve restare uno spiraglio di cielo
      const ends = [Math.max(x0, tx), Math.min(x1, tx + 1) - 0.01];
      const a = Math.floor(Math.min(...ends.map(top)));
      const b = Math.ceil(Math.max(...ends.map(bottom))) + 1;
      if (run && run.a === a && run.b === b) run.w++;
      else {
        close();
        run = { x: tx, a, b, w: 1 };
      }
    }
    close();
  }

  /** Il pavimento alla colonna `x`, sotto la riga `from`, in pixel. */
  const floor = (x: number, from = 0) => rock.floorPx(x, from);
  const enemy = (kind: EnemyObj['kind'], tx: number, y: number, vx = 0, patrolRange = 0, extra: Partial<EnemyObj> = {}) =>
    objects.enemies.push({ x: tx * T, y, startX: tx * T, startY: y, vx, patrolRange, kind, alive: true, phase: 0, ...extra });
  const rings = (xs: readonly number[], from = 0, lift = 22) => {
    for (const x of xs) objects.addRing(x * T, floor(x, from) - lift);
  };
  /** Anelli in volo, posati lungo la traiettoria di chi arriva lanciato. */
  const flight = (points: readonly (readonly [number, number])[]) => {
    for (const [x, y] of points) objects.addRing(x * T, y * T);
  };
  const prop = (x: number, kind: 'palm' | 'sunflower_ghz' | 'purple_flower', from = 0) => objects.scenery.push({ x: x * T, y: floor(x, from) + 1, kind });
  const pad = (x: number, from: number, dir: 1 | -1 = 1) => objects.dashPads.push({ x: x * T, y: floor(x, from), dir, cooldown: 0 });
  const monitor = (x: number, from: number, kind: 'shoes' | 'invincibility' | 'lightning') => objects.monitors.push({ x: x * T, y: floor(x, from), kind, broken: false });

  // La partenza e l'isola di roccia; l'isola in cielo ha le scarpe della velocità
  prop(2, 'palm');
  prop(8, 'sunflower_ghz');
  rings([20, 22, 24]);
  prop(55, 'purple_flower');
  enemy('motobug', 58, floor(58) - 14, -0.9, 20);
  flight([[81.2, 37.8], [83.6, 36.2], [86.4, 37.2], [88.9, 39.2]]);
  monitor(91, 20, 'shoes');
  rings([97, 99, 101], 20);
  prop(95, 'purple_flower', 30);
  rings([99, 101, 103], 35);

  // Il pozzo: gli anelli seguono il salto da un bordo all'altro, e quello che dallo scivolo porta nella corrente
  flight([[114.3, 34.4], [117.1, 32.2], [120.1, 31.2], [123.7, 32], [126.5, 33.6]]);
  const up = P.updraft;
  flight([[122.5, 96.5], [119.5, 94.5], [116.8, 93.5], [up.x, 55], [up.x, 52], [up.x, 49]]);
  // In due pezzi: una corrente sola è alta al massimo 32 tile
  const half = (up.bottom - up.top) / 2;
  for (const y of [up.top + half / 2, up.bottom - half / 2]) objects.addPluginGimmick('water-current', up.x * T, y * T, { width: up.width, height: half, dir: 90, speed: up.speed });
  monitor(88, 62, 'invincibility');
  rings([92, 94, 96, 98, 100], 62);
  enemy('motobug', 96, floor(96, 62) - 14, -0.9, 28);

  // Il dorso: il Motobug sta in cima alla gobba, dove si arriva in salita e quindi più piano; la Coconuts sulla palma tira a
  // chi si ferma. Dalla gobba in poi la strada è libera: si prende velocità per la curva di lancio
  prop(126, 'sunflower_ghz');
  prop(146, 'palm');
  enemy('coconuts', 146, floor(146) - 92, 0, 18, { vy: 0.75 });
  rings([144, 146, 148]);
  enemy('motobug', 145.5, floor(145.5) - 14, -0.9, 20);
  flight([[181.5, 39], [182.6, 38.7], [183.8, 39.2], [184.6, 39.9]]);
  prop(188, 'palm');
  rings([196, 198, 200]);
  flight([[218.5, 44.7], [222.9, 45.9], [226.7, 48.4], [230.1, 51.9], [232.7, 55.3]]);

  // La galleria di mezzo e lo scivolo che torna indietro; dietro il muro, la finestra
  rings([128, 130], 54);
  pad(138, 56);
  rings([166, 168, 170], 54);
  objects.breakableWalls.push({ x: P.breakable.x * T - 5, y: P.breakable.floor * T, broken: false });
  rings([198, 200, 210], 64);
  rings([184, 181, 178, 175], 75);
  // Il primo acceleratore sta dove chi tiene a destra si fermerebbe in equilibrio, ai piedi dello scivolo
  pad(168.7, 90, -1);
  pad(148, 95, -1);
  rings([152, 149, 146], 92);
  pad(136, 95, -1);

  // La grotta bassa: si corre troppo veloci per vedere un nemico in tempo, quindi sulla linea non ce ne sono. Gli anelli in verticale segnano il lancio
  // nella cupola; chi manca la sporgenza trova il Crabmeat sul pavimento, e lo vede da lontano
  rings([150, 152, 154], 105);
  pad(182, 108);
  flight([[190.6, 103], [190.8, 100], [191, 97]]);
  rings([205, 207, 209], 93);
  enemy('crabmeat', 210.5, floor(210.5, 106) - 15, -0.65, 20);

  // Il mare: il ponte con il pesce che ci salta attraverso, le isole, la piattaforma che va e viene. Sulle isole si atterra
  // da ogni strada, quindi niente nemici a terra
  objects.addBridge(P.bridge.tx * T, P.bridge.row * T, P.bridge.logs);
  flight([[219, 108.4], [221, 108.4], [223, 108.4]]);
  enemy('chopper', 224, SEA * T + 24, 0, 0, { vy: -7 });
  prop(254, 'palm', 100);
  prop(240, 'palm', 55);
  rings([244, 246, 248], 55);
  objects.springs.push({ x: 256.5 * T, y: floor(256.5, 60), dir: 'up_right', color: 'yellow', animTimer: 0 });
  // Il Gabbiadrone sorveglia l'ultimo braccio di mare, lontano dai voli che escono dalla finestra e dalla sporgenza
  const skimmer = { x: 271 * T, y: 97 * T };
  objects.addPluginBadnik('skimmer', skimmer.x, skimmer.y, campaignBadnikConfig({ kind: 'skimmer', ...skimmer, tier: 'intro', config: { patrol: 32 } }));
  monitor(263.5, 80, 'lightning');
  objects.springs.push({ x: 270 * T, y: floor(270, 80), dir: 'up_right', color: 'yellow', animTimer: 0 });
  objects.movingPlatforms.push({ x: 265 * T, y: 105 * T, baseX: 265 * T, baseY: 105 * T, ampX: 48, ampY: 0, speed: 0.025, phase: 0 });
  // La risacca porta verso il fondale che risale; in cima la molla rossa manda sulla terra ferma
  objects.addPluginGimmick('water-current', 244 * T, (SEA + 3) * T, { width: 32, height: 6, dir: 0, speed: 5 });
  objects.springs.push({ x: 282.9 * T, y: floor(282.9, 104), dir: 'up', color: 'red', animTimer: 0 });

  // La terra ferma: in alto l'ultimo giro della morte e il tuffo, sotto la galleria; poi la grande discesa
  flight([[262.4, 60.8], [265.6, 58.8], [269.7, 56.9], [273.9, 55.7], [277.8, 56.1]]);
  prop(289, 'palm');
  pad(303, 60);
  flight([[326.8, 64.9], [330.2, 65.3], [333.6, 65.9], [336.9, 66.7], [341.1, 68], [344.4, 69.2]]);
  rings([290, 298, 306], 76);
  enemy('motobug', 300, floor(300, 76) - 14, -0.9, 24);
  enemy('crabmeat', 314, floor(314, 76) - 15, -0.65, 20);
  rings([328, 331, 334], 70);
  prop(368, 'palm');
  rings([372, 374, 376]);
  prop(384, 'sunflower_ghz');
  prop(399, 'palm');
  for (const x of P.checkpoints) objects.checkpoints.push({ x: x * T, y: floor(x), activated: false });
  objects.signpost = { x: P.signpost * T, y: floor(P.signpost), groundY: floor(P.signpost), triggered: false, spinTimer: 0, hidden: false };

  return {
    name: 'EMERALD COAST · IL CAPO SCAVATO',
    zoneName: 'EMERALD COAST',
    actNumber: 1,
    theme: 'morning',
    waterLevelY: SEA * T,
    terrain,
    objects,
    loops: P.loops.map(([centerTx, bottomFloorTy, radiusTiles]) => ({ centerTx, bottomFloorTy, radiusTiles })),
    spawnX: P.start.tx * T,
    spawnY: P.start.floor * T - 22,
  };
}
