import { TILE_SIZE } from '../engine/constants';
import { type Curve, RockCanvas, steps, straightRoad } from '../engine/rockCanvas';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import type { LevelData } from './levelEmeraldCoast';
import type { MonitorKind } from './objectTypes';
import { LevelObjects } from './objects';

/**
 * La nuova Emerald Coast a blocchi (Milestone 7): il terreno dell'Act intero, come nello schizzo approvato dal
 * proprietario il 30/12/2026 (`docs/TAVOLO_CAPO.md`). È un livello di prova: serve a giudicare
 * forma, lunghezza e ritmo, quindi ha pochi oggetti e nessun nemico, e non tocca la campagna.
 *
 * Il metodo è il contrario di quello del Capo scavato: lì si riempiva tutto e si scavavano gallerie, qui si parte dal
 * vuoto e si appoggiano blocchi. Sotto e dietro si vede il cielo o il mare. I pavimenti sono piani e separati da
 * gradini di 4–5 tile, che si salgono con un salto; le poche rampe sono basse, al massimo 7 tile.
 *
 * Tre strade: in alto le isole e le piattaforme, in mezzo quella di chi corre, in basso il suolo vicino al mare. Si
 * incontrano spesso: i ponti di assi cedono sotto chi si ferma e lo lasciano sulla strada bassa, le molle rosse riportano
 * su, le torri appoggiate al suolo si scalano. Sei luoghi, da sinistra a destra: il capo, la grotta delle maree, il pontile
 * che cede, il relitto, il faro, la discesa finale.
 */
const T = TILE_SIZE;
const W = 1024;
const H = 104;
const SEA = 90;

type Point = readonly [number, number];
type Span = readonly [number, number];

/** Un blocco: il profilo di sopra, il fondo (senza: arriva in fondo al livello) e i gradini della pancia ai due lati. */
export interface Block {
  top: readonly Point[];
  bottom?: number;
  /** Quanti gradini, a sinistra e a destra: ognuno è largo 3 tile e alto `drop`. */
  belly?: Span;
  drop?: number;
}
/** Una torre appoggiata al suolo: ci si passa davanti, si sale sopra anche da sotto. */
export interface Tower {
  x: Span;
  top: number;
  base: number;
}

const slab = (x0: number, x1: number, row: number, bottom?: number, belly?: Span, drop?: number): Block => ({ top: [[x0, row], [x1, row]], bottom, belly, drop });
/** Un piano con una gobba bassa in mezzo, due tile: rompe la linea senza diventare una discesa. */
const wave = (x0: number, x1: number, row: number, bottom?: number, belly?: Span): Block => {
  const w = x1 - x0;
  return { top: [[x0, row], [x0 + 1, row], [x0 + w * 0.42, row - 2], [x0 + w * 0.6, row - 2], [x1 - 1, row], [x1, row]], bottom, belly };
};
const road = (top: readonly Point[], bottom?: number, belly?: Span): Block => ({ top, bottom, belly });

/** Misure dell'Act, in tile. */
export const COAST_BLOCKS = {
  width: W,
  height: H,
  sea: SEA,
  start: { tx: 5, floor: 50 },
  /** I sei luoghi: nome e colonne. */
  places: [
    ['Il capo', 0, 171],
    ['La grotta delle maree', 171, 352],
    ['Il pontile che cede', 352, 531],
    ['Il relitto', 531, 668],
    ['Il faro', 668, 818],
    ['La discesa finale', 818, W],
  ] as readonly (readonly [string, number, number])[],
  /** La strada di mezzo. */
  middle: [
    road([[0, 50], [24, 50], [32, 47], [46, 47]]),
    road([[58, 47], [78, 47], [85, 50], [86, 50]], 62, [2, 0]),
    road([[91, 52], [94, 52], [102, 48], [106, 48]], 62),
    wave(106, 122, 48, 58),
    road([[122, 48], [136, 48], [143, 45], [150, 45]], 58, [0, 3]),
    slab(171, 183, 40),
    road([[183, 40], [199, 40], [206, 44], [208, 44]], 56, [0, 3]),
    road([[222, 44], [228, 44], [236, 40], [256, 40]], 56),
    road([[256, 44], [268, 44], [278, 49], [292, 49]], 60, [0, 3]),
    road([[306, 43], [314, 43], [320, 47], [326, 47]], 58, [3, 0]),
    slab(338, 352, 47),
    slab(372, 376, 47, 58),
    slab(396, 400, 47, 58),
    slab(420, 440, 47, 60, [2, 0]),
    slab(440, 454, 43, 60),
    slab(454, 468, 39, 60),
    slab(468, 486, 35, 60),
    slab(500, 505, 39, 56),
    slab(510, 515, 39, 56),
    slab(515, 531, 43, 56, [0, 2]),
    slab(668, 704, 36, 58, [2, 0]),
    slab(716, 734, 36, 60),
    slab(734, 748, 31, 60),
    slab(748, 790, 26, 60),
    slab(790, 804, 31, 60),
    slab(804, 818, 36, 60),
    road([[818, 41], [832, 41], [842, 47], [852, 47]], 60, [0, 1]),
    road([[868, 47], [876, 47], [884, 43], [898, 43]], 64),
    road([[898, 50], [910, 50], [920, 56], [930, 56]], 68),
    road([[940, 62], [968, 62], [980, 69], [W, 69]]),
  ] as readonly Block[],
  /**
   * La strada bassa, sul mare: tutti i pezzi arrivano in fondo. Anche le vasche si risalgono a gradini. Nessuno sta alla
   * riga 91: da lì, a pelo d'acqua, il salto è troppo corto per qualunque gradino.
   */
  low: [
    slab(46, 60, 84), slab(60, 83, 80), wave(83, 94, 77), slab(94, 105, 73), slab(105, 114, 78), wave(114, 130, 74),
    slab(130, 146, 78), slab(146, 154, 73), slab(154, 163, 68), slab(163, 171, 63),
    slab(183, 208, 84), slab(208, 222, 97), slab(222, 232, 84), slab(232, 244, 79), wave(244, 258, 74),
    slab(258, 263, 92), slab(263, 268, 88), slab(268, 276, 84), slab(276, 282, 92), slab(282, 286, 88), slab(286, 290, 85),
    wave(290, 304, 82), slab(304, 316, 78), slab(316, 326, 74), slab(326, 338, 80),
    // Se cedono le assi alla riga 47, anche il fondo delle vasche resta entro le tre schermate.
    slab(352, 356, 92), slab(356, 360, 90), slab(360, 368, 86), slab(368, 374, 92), slab(374, 380, 90), slab(380, 387, 86),
    slab(387, 400, 92), slab(400, 404, 90), slab(404, 408, 88), slab(408, 424, 85),
    wave(424, 440, 81), slab(440, 454, 77), slab(454, 464, 73), slab(464, 486, 78), slab(486, 500, 97), slab(500, 508, 78), slab(508, 532, 74),
    slab(532, 650, 99), slab(650, 654, 96), slab(654, 658, 93), slab(658, 662, 90), slab(662, 666, 87),
    wave(666, 690, 84), slab(690, 704, 80), slab(704, 716, 97), slab(716, 730, 80), wave(730, 742, 76), slab(742, 756, 72), slab(756, 770, 80),
    wave(770, 786, 76), slab(786, 804, 80), slab(804, 818, 76), slab(818, 830, 72), slab(830, 842, 76), slab(842, 856, 80), slab(856, 868, 97),
    slab(868, 884, 80), wave(884, 898, 76), slab(898, 912, 80), wave(912, 930, 76), slab(930, 940, 80),
  ] as readonly Block[],
  /** La strada alta e le mensole in mezzo all'aria. */
  high: [
    slab(80, 92, 34, 39, [1, 1], 2),
    road([[119, 27], [122, 27], [130, 23], [140, 23]], 33, [1, 3]),
    slab(152, 160, 23, 31),
    slab(160, 168, 19, 31, [0, 2]),
    { top: [[176, 20], [190, 20], [196, 17], [210, 17]], bottom: 24, belly: [2, 2], drop: 2 },
    road([[225, 20], [238, 20], [246, 24], [254, 24]], 31, [2, 2]),
    road([[276, 24], [290, 24], [298, 20], [318, 20]], 30, [1, 3]),
    slab(342, 358, 24, 31, [2, 2]),
    slab(374, 386, 24, 31, [0, 2]),
    wave(403, 420, 17, 26, [2, 2]),
    slab(442, 454, 21, 29, [1, 2]),
    slab(454, 466, 17, 26, [0, 2]),
    wave(483, 500, 15, 23, [1, 2]),
    slab(645, 664, 25, 32, [2, 1]),
    slab(688, 700, 21, 28, [1, 1]),
    slab(711, 728, 17, 24, [1, 1]),
    slab(754, 784, 9, 13),
    slab(803, 824, 17, 26, [2, 2]),
    road([[840, 24], [850, 24], [858, 28], [870, 28]], 35, [2, 2]),
    slab(888, 904, 31, 36, [1, 1]),
    slab(922, 938, 38, 45, [1, 2]),
    slab(956, 970, 48, 53, [1, 1], 2),
    // Le mensole fra la strada di mezzo e quella bassa
    slab(84, 92, 67, 70), slab(276, 288, 67, 71), slab(298, 306, 66, 70), slab(444, 452, 68, 71), slab(872, 880, 71, 74),
  ] as readonly Block[],
  /** Il relitto: lo scafo con la chiglia a gradini, la poppa, il ponte di coperta, la prua. */
  wreck: [
    { top: [[549, 78], [640, 78]], bottom: 94, belly: [2, 5], drop: 2 },
    slab(572, 580, 74, 78), slab(606, 612, 73, 78),
    slab(545, 562, 39, 62), slab(562, 586, 44, 48), slab(602, 630, 44, 48), slab(630, 644, 40, 64), slab(644, 656, 36, 56, [0, 3]),
  ] as readonly Block[],
  /** Ripiani attraversabili sotto i primi salti veloci e tavolati e coffe del relitto. */
  decks: [
    // Sopra le molle 103 e 432 il bordo di roccia bloccava il volo di chi arrivava in corsa.
    [116, 119, 27], [437, 442, 21],
    [562, 586, 61], [590, 614, 57], [616, 630, 61], [566, 588, 25], [601, 628, 18],
  ] as readonly (readonly [number, number, number])[],
  /** Le torri: chi le scala sale verso la strada alta, chi corre ci passa davanti. */
  towers: [
    { x: [33, 45], top: 42, base: 47 }, { x: [36, 42], top: 37, base: 42 },
    { x: [283, 291], top: 44, base: 49 }, { x: [306, 314], top: 73, base: 78 },
    { x: [426, 438], top: 42, base: 47 }, { x: [429, 435], top: 37, base: 42 },
    { x: [472, 484], top: 30, base: 35 }, { x: [475, 481], top: 25, base: 30 },
    { x: [719, 731], top: 31, base: 36 }, { x: [722, 728], top: 26, base: 31 },
    { x: [774, 784], top: 71, base: 76 }, { x: [806, 814], top: 31, base: 36 },
    { x: [868, 875], top: 42, base: 47 }, { x: [903, 909], top: 45, base: 50 }, { x: [944, 952], top: 57, base: 62 },
  ] as readonly Tower[],
  /** Colonne e travi che si vedono soltanto: da, a, riga di sopra, riga di sotto. */
  pillars: [
    [121, 127, 33, 48], [372, 376, 58, 97], [396, 400, 58, 97],
    // Le coste dello scafo e i due alberi
    [553, 555, 62, 78], [564, 566, 48, 78], [582, 584, 48, 78], [602, 604, 48, 78], [618, 620, 48, 78], [632, 634, 64, 78],
    [576, 578, 18, 44], [616, 618, 11, 44],
    // La lanterna del faro
    [759, 779, 13, 26],
  ] as readonly (readonly [number, number, number, number])[],
  /** Piattaforme d'erba: centro e riga su cui si sta. */
  platforms: [
    [155, 47], [162, 44], [97, 31], [104, 30], [111, 29],
    [214, 18], [220, 19], [262, 78], [262, 71], [269, 69], [296, 48], [302, 45], [325, 20], [331, 22], [337, 23],
    [374, 82], [392, 80], [400, 83], [392, 21], [398, 18], [426, 18], [432, 20], [470, 20], [472, 16], [477, 14],
    [506, 18], [513, 21], [520, 24], [528, 26], [536, 27], [544, 28], [552, 27], [560, 26], [537, 76], [543, 78],
    [595, 22], [599, 20], [633, 21], [640, 24], [645, 80], [652, 81], [659, 83], [669, 21], [675, 18], [682, 19],
    [705, 19], [733, 15], [739, 13], [746, 12], [745, 17], [750, 21], [789, 11], [796, 14], [829, 19], [835, 22],
    [876, 29], [883, 31], [910, 33], [917, 36], [944, 42], [951, 46],
    // Appoggi per i voli più lunghi, aggiunti in coda per non cambiare la fase delle altre piattaforme.
    [320, 20], [481, 14],
  ] as readonly Point[],
  /** Ponti di tronchi: colonna, riga, tronchi. */
  logs: [[46, 47, 12], [140, 23, 12], [208, 84, 14], [254, 24, 22], [326, 47, 12], [358, 24, 16], [486, 78, 14], [531, 43, 14], [586, 44, 16], [656, 36, 12], [704, 80, 12], [856, 80, 12], [930, 56, 10]] as readonly (readonly [number, number, number])[],
  /** Ponti di assi che cedono sotto i piedi: colonna, riga, larghezza. */
  planks: [[208, 44, 14], [352, 47, 20], [376, 47, 20], [400, 47, 20], [486, 35, 14], [704, 36, 12], [852, 47, 16]] as readonly (readonly [number, number, number])[],
  /** La botola di roccia fra il pontile e il relitto. */
  trapdoor: [505, 39, 5] as readonly [number, number, number],
  /** I giri della morte: centro, riga del pavimento, raggio. */
  loops: [[68, 47, 7], [71, 80, 6], [190, 40, 6], [520, 74, 6], [679, 36, 6], [994, 69, 7]] as readonly (readonly [number, number, number])[],
  /** Le molle rosse che riportano dalla strada bassa a quella di mezzo: colonna e riga da cui cercare il pavimento. */
  lifts: [[169, 60], [334, 76], [592, 74], [854, 76], [935, 76]] as readonly Point[],
  /** Quelle che dalla strada di mezzo mandano sulla strada alta, con la riga su cui stanno: una è in cima a una torre. */
  jumps: [[103, 48], [258, 44], [432, 37], [564, 44]] as readonly Point[],
  checkpoints: [[264, 40], [524, 40], [752, 24], [795, 76]] as readonly Point[],
  signpost: 1013,
};

/** Il terreno dell'Act, prima di diventare tile: serve anche per posare gli oggetti sul pavimento. */
function drawBlocks(): RockCanvas {
  const P = COAST_BLOCKS;
  const rock = new RockCanvas(W, H);
  for (const { top, bottom, belly = [0, 0], drop = 3 } of [...P.middle, ...P.low, ...P.high, ...P.wreck]) {
    const [x0, x1] = [top[0][0], top[top.length - 1][0]];
    const line = straightRoad(top);
    if (bottom === undefined) {
      rock.fill(x0, x1, line);
      continue;
    }
    const under: [number, number][] = [];
    for (let i = belly[0]; i > 0; i--) under.push([x0 + (belly[0] - i) * 3, bottom - i * drop]);
    under.push([x0 + belly[0] * 3, bottom]);
    for (let i = 1; i <= belly[1]; i++) under.push([x1 - (belly[1] - i + 1) * 3, bottom - i * drop]);
    const low = steps(under);
    // Anche dove la pancia sale di più restano due tile di roccia
    const thick: Curve = (x) => Math.max(low(x), Math.ceil(line(x)) + 2);
    rock.fill(x0, x1, line, thick);
  }
  return rock;
}

export function buildCoastBlocks(): LevelData {
  const P = COAST_BLOCKS;
  const rock = drawBlocks();
  const terrain = new TerrainMap(W, H);
  const objects = new LevelObjects();
  rock.stampTo(terrain);
  for (const [cx, foot, r] of P.loops) terrain.stampLoop(cx, foot, r);

  /** Il pavimento alla colonna `x`, sotto la riga `from`, in pixel. */
  const floor = (x: number, from = 0) => rock.floorPx(x, from);
  const wall = (x0: number, x1: number, y0: number, y1: number) => objects.addBackWall(x0 * T, y0 * T, (x1 - x0) * T, (y1 - y0) * T);
  /** Un piano che si attraversa da sotto. */
  const deck = (x0: number, x1: number, row: number) => {
    for (let x = x0; x < x1; x++) terrain.setTile(x, row, TILE.PLATFORM_GRASS, 'solid');
  };

  for (const { x, top, base } of P.towers) {
    deck(x[0], x[1], top);
    wall(x[0], x[1], top, base);
  }
  for (const [x0, x1, row] of P.decks) deck(x0, x1, row);
  for (const [x0, x1, y0, y1] of P.pillars) wall(x0, x1, y0, y1);
  P.platforms.forEach(([x, row], i) => {
    const [px, py] = [x * T, row * T + 10];
    objects.movingPlatforms.push({ x: px, y: py, baseX: px, baseY: py, ampX: 0, ampY: 3, speed: 0.03, phase: i * 1.3 });
  });
  for (const [x, row, n] of P.logs) objects.addBridge(x * T, row * T, n);
  for (const [x, row, w] of P.planks) objects.addCollapsingLedge((x + w / 2) * T, row * T, w * T, 'planks');
  const [doorX, doorRow, doorW] = P.trapdoor;
  objects.addCollapsingLedge((doorX + doorW / 2) * T, doorRow * T, doorW * T, 'cliff');
  const launchers = [...P.lifts.map(([x, from]) => [x, floor(x, from)] as const), ...P.jumps.map(([x, row]) => [x, row * T] as const)];
  for (const [x, y] of launchers) objects.springs.push({ x: x * T, y, dir: 'up', color: 'red', animTimer: 0 });
  // Nella stiva una molla gialla porta dalla cassa al tavolato
  objects.springs.push({ x: 576 * T, y: floor(576, 70), dir: 'up', color: 'yellow', animTimer: 0 });
  // Dove si arriva quasi da fermi, la rincorsa per il giro della morte la dà l'acceleratore
  for (const [x, from] of [[62, 76], [509.5, 70], [176, 36], [650, 33]]) objects.dashPads.push({ x: x * T, y: floor(x, from), dir: 1, cooldown: 0 });

  const monitor = (x: number, from: number, kind: MonitorKind) => objects.monitors.push({ x: x * T, y: floor(x, from), kind, broken: false });
  monitor(84, 30, 'shoes');
  monitor(88, 63, 'ring');
  monitor(282, 63, 'lightning');
  monitor(448, 64, 'ring');
  monitor(769, 5, 'invincibility');
  monitor(876, 67, 'ring');

  // Le spine, poche e sempre in fondo a una buca larga che si vede da lontano
  for (const [x, from] of [[109, 74], [110.5, 74], [762, 76], [763.5, 76], [905, 76], [906.5, 76]]) objects.spikes.push({ x: x * T, y: floor(x, from) });

  const rings = (xs: readonly number[], from: number) => {
    for (const x of xs) objects.addRing(x * T, floor(x, from) - 22);
  };
  /** Anelli in aria: posizioni in tile. */
  const flight = (points: readonly Point[]) => {
    for (const [x, y] of points) objects.addRing(x * T, y * T);
  };
  rings([16, 18, 20], 46);
  rings([80, 82, 84], 44);
  rings([126, 128, 130], 45);
  rings([178, 180, 182], 37);
  rings([243, 246, 249], 37);
  rings([444, 446, 448], 40);
  rings([692, 694, 696], 33);
  rings([794, 796, 798], 28);
  rings([888, 890, 892], 40);
  rings([955, 957, 959], 59);
  rings([97, 99, 101], 70);
  rings([134, 136, 138], 75);
  rings([188, 190, 192, 194], 80);
  rings([236, 238, 240], 76);
  rings([318, 320, 322], 70);
  rings([457, 459, 461], 70);
  rings([558, 560, 562], 75);
  rings([622, 624, 626], 75);
  rings([746, 748, 750], 69);
  rings([821, 823, 825], 69);
  rings([916, 926], 72);
  rings([133, 135, 137], 20);
  rings([231, 233, 235], 17);
  rings([286, 288, 290], 21);
  rings([442, 444, 446], 18);
  rings([651, 653, 655], 22);
  rings([808, 810, 812], 14);
  // In aria: sopra i ponti di assi, dentro la grande spaccatura, sui voli delle molle
  for (const [x, row, w] of P.planks) flight([-2, 0, 2].map((d) => [x + w / 2 + d, row - 1.4] as const));
  for (const [x, y] of launchers) flight([5, 8, 11].map((d) => [x, y / T - d] as const));
  flight([[88.5, 47.6], [214, 60], [214, 63], [214, 66], [710, 56], [710, 59], [710, 62]]);
  flight([[573, 23.6], [575, 23.6], [577, 23.6], [612, 16.6], [614, 16.6], [616, 16.6], [763, 7.4], [765, 7.4], [773, 7.4], [775, 7.4]]);

  // Le cascate nelle spaccature e un po' di verde, per leggere la velocità
  for (const [x, row] of [[52, 48], [215, 45], [493, 36], [710, 37], [861, 48]]) objects.scenery.push({ x: x * T, y: row * T, kind: 'waterfall' });
  const green = (kind: 'palm' | 'sunflower_ghz' | 'purple_flower', places: readonly Point[]) => {
    for (const [x, from] of places) objects.scenery.push({ x: x * T, y: floor(x, from) + 1, kind });
  };
  green('palm', [[2, 46], [22, 46], [95, 48], [139, 40], [173, 36], [252, 36], [345, 43], [342.5, 20], [463, 13], [504, 35], [528, 39], [686, 32], [697, 17], [752.5, 22], [786, 22], [830, 37], [896, 39], [965, 58], [1004, 65], [1019, 65], [119, 23], [207, 13], [316, 16], [452, 17], [495, 11], [660, 21], [821, 13], [868, 24], [149, 70], [225, 80], [324, 70], [462, 69], [699, 76], [754, 68], [827, 68], [869.5, 76]]);
  green('sunflower_ghz', [[9, 46], [44, 43], [124, 44], [181, 36], [200, 39], [270, 40], [351, 43], [418, 13], [466, 35], [518, 39], [700, 36], [802, 27], [846, 43], [886, 39], [926, 52], [984, 65], [68, 76], [142, 74], [205, 80], [302, 78], [410, 81], [484, 74], [530.5, 70], [668, 80], [788, 76], [840, 72], [896, 72], [186, 16], [250, 20], [933, 34]]);
  green('purple_flower', [[13, 46], [60, 43], [105, 44], [146, 40], [231, 39], [289, 45], [318, 43], [457, 35], [813, 32], [943, 58], [975, 62], [95.5, 69], [152, 69], [186, 80], [313, 74], [420, 81], [506, 74], [728, 76], [800, 76], [866, 24], [904, 76], [385, 20], [715, 13]]);

  for (const [x, from] of P.checkpoints) objects.checkpoints.push({ x: x * T, y: floor(x, from), activated: false });
  const end = floor(P.signpost, 60);
  objects.signpost = { x: P.signpost * T, y: end, groundY: end, triggered: false, spinTimer: 0, hidden: false };

  return {
    name: 'EMERALD COAST · A BLOCCHI',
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
