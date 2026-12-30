import { TILE_SIZE } from '../engine/constants';
import { type Curve, RockCanvas, flat, launchCurve, steps, straightRoad } from '../engine/rockCanvas';
import { TerrainMap } from '../engine/terrain';
import { campaignBadnikConfig } from './campaignBadniks';
import type { LevelData } from './levelEmeraldCoast';
import type { EnemyObj } from './objectTypes';
import { LevelObjects } from './objects';

/**
 * «Il capo scavato», primo luogo della nuova Emerald Coast (Milestone 7, «luoghi, non corridoi»), terza versione: bozza
 * approvata dal proprietario il 30/12/2026. Finché l'Act non è finito non entra nella campagna: si gioca dal menu,
 * SCEGLI LIVELLO → LIVELLI DI PROVA, e si vede sulla pagina della mappa.
 *
 * L'azione del luogo è lanciarsi: ogni pezzo lancia nel seguente. Il percorso è quello della seconda versione; la roccia
 * no. Prima erano gallerie lunghe scavate in un blocco solo, ora sono pezzi corti: curve solo per i pezzi speciali,
 * soffitti e pance a gradini, sporgenze attaccate alle pareti, piattaforme in fila a distanze uguali. Le strade:
 * - in alto le scale di piattaforme: dopo il primo giro della morte verso l'isola in cielo, dalla gobba del dorso verso
 *   il balcone. È la strada di chi salta;
 * - il dorso del capo, poi le isole sul mare: si va da un pezzo all'altro in volo, e chi sbaglia cade sulla strada sotto;
 * - in mezzo la galleria con il giro della morte. In fondo, un muro da rompere rotolando apre una finestra sul mare; chi
 *   non lo rompe prende lo scivolo, che torna indietro verso il pozzo. Sotto la galleria c'è una sala con gli anelli;
 * - in basso la grotta: dal pozzo si riparte a destra, una curva di lancio porta nella cupola, e si esce sul ponte.
 * Tre spaccature uniscono le strade: chi corre le salta senza accorgersene, chi va piano o si ferma cade su quella sotto,
 * che non è una punizione. La prima, subito dopo il giro della morte, porta nella cava a due piani.
 * Il pozzo fra l'isola di roccia e il capo unisce tutto: una corrente lungo la parete sinistra riporta in alto. Dal mare la
 * risacca spinge sul fondale che risale fino alla molla sotto la scogliera; l'ultima discesa è a gradoni, con lo scivolo
 * coperto sotto e una grotta più sotto ancora.
 */
const T = TILE_SIZE;
const W = 436;
const H = 136;
const SEA = 117;

/** Misure del luogo, in tile, e posti che usano i test. */
export const HOLLOW_CAPE = {
  width: W,
  height: H,
  sea: SEA,
  start: { tx: 4, floor: 28 },
  /** I giri della morte: centro, riga del pavimento, raggio. */
  loops: [[38, 38, 7], [150, 64, 7], [311, 66, 6]] as readonly (readonly [number, number, number])[],
  /** Le curve di lancio verso destra: colonna del piede, riga del piede, raggio. */
  lips: [[77, 44.5, 3], [178, 44.5, 3], [184, 116, 6]] as readonly (readonly [number, number, number])[],
  /** L'isola in cielo, per chi prende la prima curva di lancio con molta velocità o sale la prima scala. */
  skyIsle: [89, 106] as readonly [number, number],
  /** Il balcone sopra il dorso, in cima alla seconda scala. */
  balcony: [187, 198] as readonly [number, number],
  /** La sporgenza sotto la finestra: chi cade piano dal capo ci arriva sopra. */
  outcrop: [214, 222] as readonly [number, number],
  /** Le scale di piattaforme: centro e riga su cui si sta. */
  stairs: [
    [[59, 34], [67, 32], [75, 30], [83, 28]],
    [[155, 34], [163, 32], [171, 31], [179, 30.5]],
    [[228, 83.5], [236, 84], [245, 84.5], [254, 85]],
  ] as readonly (readonly (readonly [number, number])[])[],
  /** Le spaccature: dal dorso alla cava, dalla galleria alla sala degli anelli, dalla terra ferma alla grotta. */
  cracks: [[55, 61], [131, 135], [297, 303]] as readonly (readonly [number, number])[],
  /** La cava: il piano di sopra e quello di sotto, che sbocca nel pozzo. */
  quarry: { x: [26, 112] as readonly [number, number], upper: 60, lower: 82 },
  /**
   * Il pozzo fra l'isola di roccia e il capo, e la corrente lungo la parete sinistra. In basso si ferma sopra la bocca
   * dello scivolo: chi esce correndo ci passa sotto e finisce nella grotta, chi salta la prende e torna in alto. In cima
   * si ferma sotto il bordo: chi corre fuori dall'isola di roccia non è sollevato.
   */
  shaft: [112, 124] as readonly [number, number],
  shaftFloor: 112,
  updraft: { x: 114, width: 4, top: 43, bottom: 97, speed: 6 },
  /** La stanza nella parete sinistra del pozzo, in fondo al piano di sopra della cava. */
  secret: { x: [84, 112] as readonly [number, number], floor: 70 },
  /** Il capo, dal pozzo alla scogliera sul mare. */
  cape: [124, 214] as readonly [number, number],
  /** Il ponte che cede, sul dorso: sotto c'è la finestra sul mare. */
  trapdoor: { x: [200, 205] as readonly [number, number], row: 46 },
  /** La sala degli anelli, fra la galleria e lo scivolo. */
  vault: { x: [124, 164] as readonly [number, number], floor: 81 },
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
  /** I gradoni dell'ultima discesa: da, a, riga. */
  terraces: [[322, 338, 71], [338, 354, 77], [354, 368, 85], [368, 382, 94]] as readonly (readonly [number, number, number])[],
  checkpoints: [128, 287] as readonly number[],
  signpost: 424,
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
  /** Isola sospesa: la cima è una strada, sotto c'è la pancia di roccia a gradini, profonda `deep`. */
  const isle = (top: readonly (readonly [number, number])[], deep: number) => {
    const [[x0, y0], [x1, y1]] = [top[0], top[top.length - 1]];
    const [w, low] = [x1 - x0, Math.ceil(Math.max(y0, y1))];
    const at = (k: number) => Math.round(x0 + w * k);
    rock.fill(x0, x1, straightRoad(top), steps([[x0, Math.ceil(y0) + 2], [x0 + 2, low + Math.round(deep * 0.6)], [at(0.3), low + deep], [at(0.65), low + Math.round(deep * 0.6)], [x1 - 2, Math.ceil(y1) + 2]]));
  };
  const [slopeLip, ridgeLip, caveLip] = P.lips;
  const [s0, s1] = P.shaft;
  const [, c1] = P.cape;
  const [crack, vaultCrack, landCrack] = P.cracks;

  // La partenza: un gradino, la discesa, il piano con il giro della morte, la spaccatura, un'altra discesa, la curva di
  // lancio verso l'isola di roccia, che ha un gradino a metà
  rock.fill(0, 9, flat(P.start.floor));
  rock.fill(9, crack[0], straightRoad([[9, 30], [14, 30], [30, 38], [crack[0], 38]]));
  rock.fill(...crack, flat(41));
  rock.fill(crack[1], slopeLip[0], straightRoad([[crack[1], 40], [72, 44.5], [77, 44.5]]));
  rock.fill(slopeLip[0], 80, launchCurve(...slopeLip));
  isle([[P.skyIsle[0], 27], [94, 26], [101, 26], [P.skyIsle[1], 27.5]], 5);
  rock.fill(80, 91, flat(41.5));
  rock.fill(91, s0, straightRoad([[91, 44], [106, 44.5], [s0, 42]]));

  // Il pozzo: in fondo a sinistra la parete curva rimanda a destra chi arriva dallo scivolo
  rock.fill(s0, s1, flat(P.shaftFloor));
  rock.fill(s0, 119, launchCurve(119, P.shaftFloor, 7, -1));

  // Il capo, da fuori: la gobba con il salto, la seconda curva di lancio, il trampolino sul mare
  rock.fill(s1, 151, straightRoad([[124, 42], [132, 42], [142, 38], [151, 38]]));
  rock.fill(151, ridgeLip[0], straightRoad([[151, 41], [164, 44.5], [178, 44.5]]));
  rock.fill(ridgeLip[0], 181, launchCurve(...ridgeLip));
  rock.fill(181, 190, flat(41.5));
  rock.fill(190, c1, straightRoad([[190, 43.5], [198, P.trapdoor.row], [205, P.trapdoor.row], [209, 48.5], [c1, 46]]));
  isle([[P.balcony[0], 31], [193, 31], [P.balcony[1], 33]], 4);

  // La cava: dalla spaccatura si va a destra, verso la stanza e il pozzo, o si torna a sinistra e si scende di un piano
  const [q0, q1] = P.quarry.x;
  const quarryTop = straightRoad([[38, 63], [46, 63], [52, 60], [63, 60]]);
  const quarryDown = straightRoad([[63, 62.5], [70, 64], [76, 64], [84, 66]]);
  cave(38, 84, steps([[38, 56], [42, 53], [48, 51], [66, 53], [74, 55], [80, 58]]), (x) => (x < 63 ? quarryTop(x) : quarryDown(x)));
  cave(q0, 38, steps([[q0, 62], [30, 58], [34, 56]]), flat(P.quarry.lower));
  // Il fosso: a sinistra si scende a gradini, a destra si risale di corsa
  const pitStairs = steps([[38, P.quarry.lower], [42, 84], [50, 87]]);
  const pitRamp = straightRoad([[50, 87], [58, 87], [66, 83], [72, 83]]);
  cave(38, 72, steps([[38, 68], [46, 70], [54, 73], [64, 75]]), (x) => (x < 50 ? pitStairs(x) : pitRamp(x)));
  const quarryOut = straightRoad([[82, 86], [92, 89], [104, 89], [112, 87]]);
  cave(72, q1, steps([[72, 75], [80, 77], [92, 79], [104, 77]]), (x) => (x < 82 ? 83 : quarryOut(x)));
  cave(...crack, flat(41), flat(56));
  // La stanza, con un gradino
  const roomFloor = straightRoad([[94, 70], [104, 70], [112, 69]]);
  cave(...P.secret.x, steps([[84, 62], [88, 60], [104, 61]]), (x) => (x < 94 ? 68 : roomFloor(x)));

  // La galleria di mezzo: il soffitto si alza sopra il giro della morte
  const gallery = straightRoad([[124, 60], [vaultCrack[1], 60], [138.5, 64], [162, 64], [173, 70], [180, 69]]);
  cave(s1, 180, steps([[124, 52], [130, 50], [138, 48], [161, 51], [165, 54], [169, 57], [174, 60]]), gallery);
  // La sala degli anelli: ci si entra dal pozzo o dalla spaccatura, e in fondo si cade sullo scivolo
  const slideTop = steps([[124, 93], [134, 92], [146, 90], [154, 88], [164, 83], [169, 79], [174, 75]]);
  const vaultFloor = straightRoad([[124, 84], [131, 84], [140, P.vault.floor], [158, P.vault.floor]]);
  cave(...P.vault.x, steps([[124, 76], [130, 74], [140, 72], [152, 74], [158, 76]]), (x) => (x < 158 ? vaultFloor(x) : 90));
  cave(...vaultCrack, flat(58), flat(75));
  // La sala in fondo: la parete destra si incurva e diventa lo scivolo, che torna indietro fino al pozzo
  const [h0, h1] = P.hall;
  const slide = straightRoad([[124, 101], [150, 99.5], [170, 98], [192, 76]]);
  const bend = h1 - 8 * (1 - Math.SQRT1_2);
  const hallFloor: Curve = (x) => (x < bend ? slide(x) : 76 + (h1 - bend) - 8 * Math.SQRT1_2 + Math.sqrt(Math.max(0, 64 - (x - 184) ** 2)));
  cave(h0, h1, steps([[180, 60], [184, 58], [189, 61]]), hallFloor);
  cave(s1, h0, slideTop, slide);
  // La finestra sul mare, dietro il muro da rompere; sopra, il buco sotto il ponte che cede
  cave(h1, c1, steps([[192, 67], [196, 65], [200, 63]]), straightRoad([[192, 71], [200, 71], [208, 73], [214, 71.5]]));
  cave(...P.trapdoor.x, flat(P.trapdoor.row), flat(64));
  // La grotta bassa: dal pozzo al mare, con un gradino, la curva di lancio nella cupola e una sporgenza a mezz'aria
  const roof = steps([[124, 104], [140, 103], [152, 105], [164, 103], [170, 101], [176, 97], [182, 91], [187, 88], [200, 89], [207, 91]]);
  cave(s1, 143, roof, straightRoad([[124, 112], [132, 112], [140, 109], [143, 109]]));
  const caveRun = straightRoad([[151, 114.5], [157, 116], [184, 116]]);
  cave(143, caveLip[0], roof, (x) => (x < 151 ? 112 : caveRun(x)));
  cave(caveLip[0], 190, roof, launchCurve(...caveLip));
  cave(190, c1, roof, flat(P.bridge.row));
  rock.fill(202, c1, straightRoad([[202, 98], [214, 97]]), steps([[202, 100], [205, 102], [209, 104]]));

  // Il mare: il fondale risale fino allo scoglio sotto la scogliera, piano, così ci riesce anche chi parte da fermo; sopra,
  // tre isole, e una sporgenza attaccata al capo da cui parte la terza scala
  const main = P.mainland;
  rock.fill(c1, main, straightRoad([[214, 126], [226, 126], [279, 109]]));
  rock.fill(c1, 222, flat(120), steps([[214, 123], [218, 122]]));
  rock.fill(...P.lowIsle, straightRoad([[232, 110], [241, 110], [251, 106], [258, 105]]), steps([[232, 112], [235, 114], [251, 112], [255, 109]]));
  isle([[P.highIsle[0], 63], [242, 63], [254, 68], [P.highIsle[1], 68]], 5);
  isle([[P.middleIsle[0], 86], [266, 85], [P.middleIsle[1], 86]], 4);
  rock.fill(c1, P.outcrop[1], flat(83), steps([[214, 89], [217, 87], [220, 85]]));

  // La terra ferma: sopra si corre sul bordo e si scende a gradoni, in mezzo c'è lo scivolo coperto, sotto la grotta
  const ground = straightRoad([[284, 80], [landCrack[0], 80]]);
  const slideEnd = 364;
  const covered = straightRoad([[landCrack[1], 80.5], [308, 83], [318, 83], [330, 90], [336, 90], [354, 102], [slideEnd, 102]]);
  const middle: Curve = (x) => (x < landCrack[1] ? ground(x) : covered(x));
  rock.fill(main, slideEnd, middle);
  rock.fill(slideEnd, 396, flat(108));
  rock.fill(396, W, straightRoad([[396, 110], [402, 110], [408, 107], [413, 107], [419, 109], [W, 109]]));
  const ceiling = steps([[284, 71], [294, 72], [304, 74], [314, 72]]);
  rock.fill(main, 293, flat(62), ceiling);
  rock.fill(293, 322, straightRoad([[293, 64], [300, 66], [322, 66]]), ceiling);
  caves.push([main, 322, ceiling, middle]);
  // I gradoni: ogni terrazza sporge sopra lo scivolo, e la parete in fondo scende fino alla terrazza dopo: niente fessure
  const under: [number, number][] = [];
  for (const [i, [x0, x1, row]] of P.terraces.entries()) {
    const belly: [number, number][] = [[x0, row + 4], [x0 + 8, row + 5]];
    if (i + 1 < P.terraces.length) belly.push([x1 - 2, P.terraces[i + 1][2] + 2]);
    rock.fill(x0, x1, straightRoad([[x0, row], [x0 + 7, row], [x1, row + 1]]), steps(belly));
    under.push(...belly);
  }
  caves.push([322, slideEnd, steps(under), covered]);
  caves.push([slideEnd, 382, steps(under), flat(108)]);
  // La grotta corre sotto lo scivolo e finisce dove finisce lui: da lì si esce tutti e due sotto l'ultimo gradone
  const lowRoof = steps([[290, 91], [298, 88], [304, 91], [312, 90]]);
  const lowIn = straightRoad([[290, 98], [303, 98], [308, 101], [318, 101]]);
  const lowOut = straightRoad([[318, 103.5], [336, 103.5], [343, 108], [slideEnd, 108]]);
  cave(290, slideEnd, (x) => Math.max(lowRoof(x), Math.ceil(covered(x)) + 3), (x) => (x < 318 ? lowIn(x) : lowOut(x)));
  cave(...landCrack, flat(80), flat(92));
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

  /** Una piattaforma d'erba: si sale anche da sotto. */
  const platform = (x: number, row: number, i: number) =>
    objects.movingPlatforms.push({ x: x * T, y: row * T + 10, baseX: x * T, baseY: row * T + 10, ampX: 0, ampY: 3, speed: 0.03, phase: i * 1.3 });

  // Le scale: piattaforme a distanze uguali, con un anello in mezzo a ogni salto
  for (const stair of P.stairs) {
    stair.forEach(([x, row], i) => platform(x, row, i));
    flight(stair.slice(1).map(([x, row], i) => [(x + stair[i][0]) / 2, Math.min(row, stair[i][1]) - 3.5] as const));
  }

  // La partenza. Il Motobug sta fra il giro della morte e la spaccatura: chi lo salta trova la prima piattaforma
  prop(2, 'palm');
  prop(6, 'sunflower_ghz');
  prop(11, 'purple_flower');
  rings([20, 22, 24]);
  prop(27, 'sunflower_ghz');
  enemy('motobug', 51.5, floor(51.5) - 14, -0.6, 20);
  prop(64, 'purple_flower', 36);
  prop(71, 'sunflower_ghz', 36);
  // L'isola in cielo ha le scarpe della velocità; l'isola di roccia, sotto, ha un gradino
  flight([[81.2, 37.8], [83.6, 36.2], [86.4, 37.2], [88.9, 39.2]]);
  monitor(91, 20, 'shoes');
  prop(104, 'palm', 20);
  rings([96, 98, 100], 20);
  prop(85, 'sunflower_ghz', 36);
  prop(96, 'purple_flower', 36);

  // La cava. In fondo al piano di sotto, dalla parte opposta all'uscita, l'invincibilità
  flight([[60, 45], [60, 48.5], [60, 52]]);
  rings([71, 73, 75], 56);
  enemy('crabmeat', 74, floor(74, 58) - 15, -0.65, 20);
  monitor(29, 70, 'invincibility');
  rings([33], 70);
  enemy('motobug', 55, floor(55, 78) - 14, -0.9, 28);
  rings([68, 70, 72], 78);
  enemy('crabmeat', 97, floor(97, 82) - 15, -0.65, 28);

  // Il pozzo: gli anelli seguono il salto da un bordo all'altro, e quello che dallo scivolo porta nella corrente
  flight([[114.3, 34.4], [117.1, 32.2], [120.1, 31.2], [123.7, 32], [126.5, 33.6]]);
  const up = P.updraft;
  flight([[122.5, 96.5], [119.5, 94.5], [116.8, 93.5], [up.x, 55], [up.x, 52], [up.x, 49]]);
  // In due pezzi: una corrente sola è alta al massimo 32 tile
  const half = (up.bottom - up.top) / 2;
  for (const y of [up.top + half / 2, up.bottom - half / 2]) objects.addPluginGimmick('water-current', up.x * T, y * T, { width: up.width, height: half, dir: 90, speed: up.speed });

  // Il dorso: il Motobug sta in cima alla gobba, dove si arriva in salita e quindi più piano; la Coconuts sulla palma tira a
  // chi si ferma. Dalla gobba si salta giù e la strada è libera: si prende velocità per la curva di lancio. Chi salta
  // prima del bordo sale la seconda scala, fino al balcone
  prop(126, 'sunflower_ghz');
  prop(134, 'purple_flower');
  prop(146, 'palm');
  enemy('coconuts', 146, floor(146) - 92, 0, 18, { vy: 0.75 });
  enemy('motobug', 145.5, floor(145.5) - 14, -0.9, 20);
  prop(159, 'sunflower_ghz', 36);
  prop(169, 'purple_flower', 36);
  prop(173, 'sunflower_ghz', 36);
  flight([[181.5, 39], [182.6, 38.7], [183.8, 39.2], [184.6, 39.9]]);
  prop(184, 'palm', 36);
  prop(196, 'palm', 20);
  rings([189, 191, 193], 20);
  prop(191, 'purple_flower', 38);
  const door = P.trapdoor;
  objects.addCollapsingLedge(((door.x[0] + door.x[1]) / 2) * T, door.row * T, (door.x[1] - door.x[0]) * T, 'cliff');
  prop(207, 'sunflower_ghz');
  flight([[218.5, 44.7], [222.9, 45.9], [226.7, 48.4], [230.1, 51.9], [232.7, 55.3]]);

  // La galleria di mezzo e lo scivolo che torna indietro; dietro il muro, la finestra
  pad(138.7, 56);
  rings([166, 168, 170], 60);
  objects.breakableWalls.push({ x: P.breakable.x * T - 5, y: P.breakable.floor * T, broken: false });
  rings([197, 199], 66);
  rings([184, 181, 178, 175], 75);
  // Il primo acceleratore sta dove chi tiene a destra si fermerebbe in equilibrio, ai piedi dello scivolo
  pad(168.7, 90, -1);
  pad(148, 95, -1);
  pad(136, 95, -1);
  // La sala degli anelli: l'unico gruppo grande del luogo, fuori da ogni strada veloce, con un Motobug di guardia
  enemy('motobug', 151, floor(151, 77) - 14, -0.9, 28);
  for (const y of [75.5, 77, 78.5]) for (const x of [145, 146.5, 148, 149.5]) objects.addRing(x * T, y * T);

  // La grotta bassa: si corre troppo veloci per vedere un nemico in tempo, quindi sulla linea non ce ne sono. Gli anelli in
  // verticale segnano il lancio nella cupola; chi manca la sporgenza trova il Crabmeat sul pavimento, e lo vede da lontano
  rings([154, 156, 158], 107);
  pad(182, 108);
  flight([[189.2, 102.5], [189.7, 98.8], [190.6, 95]]);
  rings([205, 207, 209], 94);
  enemy('crabmeat', 210.5, floor(210.5, 106) - 15, -0.65, 20);

  // Il mare: il ponte con il pesce che ci salta attraverso, le isole, la piattaforma che va e viene. Sulle isole si atterra
  // da ogni strada, quindi niente nemici a terra
  monitor(215.5, 80, 'lightning');
  prop(219, 'palm', 80);
  objects.addBridge(P.bridge.tx * T, P.bridge.row * T, P.bridge.logs);
  flight([[219, 108.4], [221, 108.4], [223, 108.4]]);
  enemy('chopper', 224, SEA * T + 24, 0, 0, { vy: -7 });
  prop(235, 'sunflower_ghz', 100);
  prop(254, 'palm', 100);
  prop(240, 'palm', 55);
  prop(250, 'purple_flower', 55);
  rings([244, 246, 248], 55);
  objects.springs.push({ x: 256.5 * T, y: floor(256.5, 60), dir: 'up_right', color: 'yellow', animTimer: 0 });
  // Il Gabbiadrone sorveglia l'ultimo braccio di mare, lontano dai voli che escono dalla finestra e dalla sporgenza
  const skimmer = { x: 271 * T, y: 97 * T };
  objects.addPluginBadnik('skimmer', skimmer.x, skimmer.y, campaignBadnikConfig({ kind: 'skimmer', ...skimmer, tier: 'intro', config: { patrol: 32 } }));
  objects.springs.push({ x: 270 * T, y: floor(270, 80), dir: 'up_right', color: 'yellow', animTimer: 0 });
  objects.movingPlatforms.push({ x: 265 * T, y: 105 * T, baseX: 265 * T, baseY: 105 * T, ampX: 48, ampY: 0, speed: 0.025, phase: 0 });
  // La risacca porta verso il fondale che risale; in cima la molla rossa manda sulla terra ferma
  objects.addPluginGimmick('water-current', 244 * T, (SEA + 3) * T, { width: 32, height: 6, dir: 0, speed: 5 });
  objects.springs.push({ x: 282.9 * T, y: floor(282.9, 104), dir: 'up', color: 'red', animTimer: 0 });

  // La terra ferma: in alto l'ultimo giro della morte e il tuffo sui gradoni, in mezzo la galleria con lo scivolo, sotto la grotta
  flight([[262.4, 60.8], [265.6, 58.8], [269.7, 56.9], [273.9, 55.7], [277.8, 56.1]]);
  prop(289, 'palm');
  prop(295, 'purple_flower');
  pad(303, 60);
  prop(321, 'sunflower_ghz');
  flight([[326.8, 64.9], [330.2, 65.3], [333.6, 65.9], [336.9, 66.7], [341.1, 68], [344.4, 69.2]]);
  enemy('motobug', 297, floor(297, 55) - 14, -0.6, 16);
  enemy('crabmeat', 314, floor(314, 76) - 15, -0.65, 20);
  rings([341, 344, 347], 84);
  enemy('crabmeat', 312.5, floor(312.5, 95) - 15, -0.65, 12);
  for (const [x0, , row] of P.terraces) prop(x0 + 3, 'sunflower_ghz', row - 6);
  prop(379, 'palm', 88);
  prop(388, 'purple_flower');
  prop(411, 'palm');
  rings([409, 410.5, 412]);
  prop(418, 'sunflower_ghz');
  prop(430, 'palm');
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
