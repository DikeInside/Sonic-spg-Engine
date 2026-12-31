import { TILE_SIZE as T } from '../src/engine/constants';
import { Course } from './course';

function belt(c: Course, x: number, y: number, width: number, speed: number) {
  c.o.addConveyor(x * T, y * T, width * T, speed);
  c.row(x - width / 2 + 1, y, Math.min(5, width / 2));
  c.reserve(x, width / 2);
}

/** Nastri incrociati. Aspettare sul primo pistone mostra la passerella,
 * sul secondo si può scegliere se scendere sul nastro o saltare verso il braccio. */
export function foundry() {
  const c = new Course('foundry', [
    [0, 44], [44, 44], [97, 65], [149, 65], [197, 76], [243, 76], [279, 60], [337, 60], [383, 48],
    [428, 48], [475, 66], [547, 66], [593, 77], [638, 77], [678, 62], [732, 62], [765, 52], [793, 52],
    [839, 71], [887, 71], [947, 45], [1001, 45], [1054, 64], [1112, 64], [1145, 55], [1208, 55],
  ]);
  c.o.lavaLevelY = 78 * T;
  c.fork('piston', 32, [[41, 31], [67, 31], [97, 40], [124, 40]]);
  belt(c, 130, 65, 12, 2);
  c.plugin('steam-piston', 119, 39, { rise: 224, speed: 130, wait: 60 });
  c.deck(123, 135, 26);
  c.island([[135, 26], [175, 26], [207, 38], [240, 38]]);
  c.prize(153, 26, 'flame');
  c.o.addSwingingPlatform(132 * T, 31 * T, 7, .98);
  c.prop(177, 29, 'lavafall');
  belt(c, 207, 76, 16, 3);
  c.o.addFlameJet(226 * T, 76 * T, 174, 44, 74);
  c.fork('pipe', 288, [[316, 26], [340, 26], [373, 34], [408, 34]]);
  c.loop(317);
  c.fork('piston', 421, [[429, 33], [455, 33], [484, 24], [523, 24]], 'shoes');
  belt(c, 502, 24, 24, 3);
  c.crumble(523, 542, 24);
  c.island([[542, 24], [564, 24], [603, 39], [630, 39]]);
  c.lock(550, 24, 11, 1);
  c.o.addFlameJet(500 * T, 66 * T, 142, 40, 64);
  c.o.addFlameJet(512 * T, 66 * T, 142, 40, 64, 70);
  c.plugin('steam-piston', 601, 76, { rise: 240, wait: 90 });
  c.deck(605, 618, 62);
  c.plugin('steam-piston', 615, 61, { rise: 208, speed: 160 });
  c.deck(619, 636, 49);
  c.prize(627, 49, 'special');
  c.prop(633, 43, 'lavafall');
  c.fork('pipe', 703, [[732, 36], [785, 36], [830, 22], [890, 22]], 'lightning');
  c.o.addSwingingPlatform(895 * T, 16 * T, 6, 1.1);
  c.island([[902, 24], [931, 24], [966, 16], [992, 16]]);
  belt(c, 854, 71, 18, 3);
  c.o.addFlameJet(872 * T, 71 * T, 136, 35, 72);
  c.fork('piston', 994, [[1002, 31], [1036, 31], [1066, 40], [1132, 40]], 'invincibility');
  belt(c, 1072, 64, 22, 2);
  c.patrol(111, 237, 397, 484, 537, 686, 881, 960, 1100);
  return c.finish([284, 695, 977]);
}

/** La siviera rovesciata. Al segnale di sfogo la lava invade la vasca.
 * Il nastro porta alla rampa di fuga, la pressa porta al montacarichi. */
export function foundry2() {
  const c = new Course('foundry2', [
    [0, 53], [51, 53], [85, 65], [128, 65], [157, 55], [204, 55], [244, 72], [284, 72], [328, 54], [379, 54],
    [411, 40], [450, 40], [503, 61], [562, 61], [619, 81], [661, 81], [709, 62], [754, 62], [799, 44], [836, 44],
    [882, 58], [922, 58], [960, 72], [1023, 72], [1066, 53], [1108, 53], [1153, 39], [1183, 39],
    [1224, 55], [1312, 55],
  ]);
  c.o.lavaLevelY = 84 * T;
  c.o.setLavaRise(579 * T, 732 * T, 69 * T, .72, 85);
  c.fork('pipe', 37, [[69, 21], [127, 21], [163, 36], [178, 36]]);
  c.lock(86, 21, 35, 4, 3);
  c.prize(124, 21, 'flame');
  belt(c, 101, 65, 20, 3);
  c.o.addFlameJet(118 * T, 65 * T, 137, 44, 80);
  c.fork('piston', 195, [[205, 40], [247, 40], [286, 25], [317, 25]]);
  c.o.addSwingingPlatform(323 * T, 16 * T, 7);
  c.island([[329, 25], [362, 25], [389, 16], [435, 16]]);
  c.prize(423, 16, 'shoes');
  c.loop(354, 9);
  c.plugin('steam-piston', 262, 71, { rise: 240, speed: 180 });
  c.deck(267, 283, 57);
  c.row(269, 57, 6);
  c.fork('arc', 441, [[464, 30], [479, 30], [520, 41], [549, 41]]);
  c.prop(548, 43, 'lavafall');
  c.pad(551);
  c.signal(576, c.road(576), true);
  c.fork('piston', 626, [[635, 65], [666, 65]]);
  c.plugin('switch', 647, 64.5, { channel: 5, mode: 0 });
  c.plugin('path-platform', 669, 65.375, { channel: 5, dx1: 0, dy1: -25, dx2: 24, dy2: 0, speed: 4, width: 6 });
  c.trail([[669, 61], [669, 56], [669, 51], [669, 46], [669, 41]]);
  c.island([[692, 40], [733, 40], [775, 23], [808, 23]]);
  c.prize(724, 40, 'special');
  belt(c, 648, 81, 22, 4);
  c.pad(657);
  c.fork('piston', 824, [[835, 28], [883, 28], [909, 19], [951, 19]]);
  c.o.addFlameJet(865 * T, 28 * T, 135, 50, 80);
  c.o.addFlameJet(876 * T, 28 * T, 135, 50, 80, 68);
  c.crumble(951, 969, 19);
  c.island([[969, 19], [1006, 19], [1041, 33], [1088, 33]]);
  c.prize(979, 19, 'invincibility');
  c.plugin('steam-piston', 972, 71, { rise: 256, speed: 190 });
  c.deck(977, 1001, 56);
  c.plugin('steam-piston', 997, 55, { rise: 240, speed: 170 });
  c.deck(1001, 1020, 41);
  c.prize(1012, 41, 'lightning');
  c.fork('pipe', 1097, [[1124, 17], [1180, 17], [1218, 31], [1260, 31]]);
  c.loop(1241, 7);
  c.patrol(90, 168, 250, 427, 519, 719, 896, 1014, 1074, 1167);
  return c.finish([335, 727, 1086]);
}

// Il registro e l'Inspector accettano campi larghi al massimo 512 px.
// Le luci di ingresso e l'antenna di uscita segnano i limiti effettivi del campo.
function orbit(c: Course, center: number, scale: number) {
  const left = center - 16, right = center + 16;
  c.o.addGravityZone(center * T, 32 * T, scale);
  c.signal(left, c.road(left));
  c.signal(right, c.road(right), true);
}

function lasers(c: Course, y: number, period: number, ...xs: number[]) {
  xs.forEach((x, i) => {
    c.o.addLaserGate(x * T, y * T, period, Math.round(period * .29), 70, i % 2 * period / 2);
    c.reserve(x, 4);
  });
}

/** L'attracco. Una batteria di portelli si apre col pulsante e mette in moto
 * la navetta nello stesso istante. In assenza di peso si può anche superarla in volo. */
export function fortress() {
  const c = new Course('fortress', [
    [0, 48], [57, 48], [112, 70], [172, 70], [214, 53], [265, 53], [292, 44], [331, 44], [389, 67], [455, 67],
    [501, 80], [549, 80], [609, 57], [673, 57], [716, 42], [770, 42], [824, 63], [899, 63], [942, 76], [985, 76],
    [1037, 54], [1089, 54], [1124, 41], [1166, 41], [1201, 55], [1280, 55],
  ]);
  orbit(c, 103.5, .43);
  c.fork('pipe', 35, [[63, 22], [116, 22], [157, 33], [207, 33], [241, 21], [262, 21]], 'shoes');
  c.deck(98, 119, 50);
  c.deck(135, 148, 45);
  c.row(101, 50, 6);
  c.row(137, 45, 4);
  lasers(c, 70, 164, 129, 145);
  c.fork('spring', 309, [[326, 21], [365, 21]]);
  c.lock(339, 21, 20, 8);
  c.plugin('path-platform', 369, 21.375, { dx1: 22, dy1: 0, dx2: 13, dy2: -7, channel: 8, width: 7, speed: 3.5 });
  c.island([[407, 14], [451, 14], [505, 35], [544, 35]]);
  c.prize(414, 14, 'special');
  orbit(c, 401, .36);
  c.deck(376, 417, 44);
  c.row(379, 44, 7);
  c.plugin('path-platform', 479, 60, { dx1: 0, dy1: -14, dx2: 19, dy2: 0, width: 5, speed: 3 });
  lasers(c, 80, 148, 509, 524);
  c.landing([513, 609]);
  c.pad(544);
  c.fork('pipe', 621, [[666, 35], [694, 35], [718, 29], [762, 29]]);
  c.loop(645);
  c.fork('pipe', 765, [[796, 16], [827, 16], [879, 32], [929, 32]]);
  c.lock(888, 32, 31, 9, 3);
  c.prize(926, 32, 'lightning');
  orbit(c, 949, .32);
  c.o.addSwingingPlatform(936 * T, 24 * T, 6);
  c.island([[947, 32], [974, 32], [1020, 17], [1084, 17]]);
  c.plugin('path-platform', 955, 66, { dx1: 14, dy1: -16, dx2: 14, dy2: 0, width: 6, speed: 4 });
  c.deck(986, 1006, 50);
  c.prize(992, 50, 'flame');
  lasers(c, 63, 138, 837, 854, 871);
  c.fork('piston', 1081, [[1091, 38], [1106, 34], [1148, 22], [1182, 22], [1214, 36], [1235, 36]], 'invincibility');
  c.pad(1130);
  c.plugin('corkscrew', 1138, 40.5, { turns: 2, span: 12, minSpeed: 6, depth: 40 });
  c.reserve(1150, 18);
  c.landing([1100, 1130]);
  c.patrol(118, 232, 396, 444, 739, 888, 973, 1050, 1218);
  return c.finish([301, 614, 1069]);
}

/** Ultima orbita. Una prima uscita diagonale mostra come passare dalla linea
 * interna a quella esterna. Nell'ultima traversata i due binari si scambiano. */
export function fortress2() {
  const c = new Course('fortress2', [
    [0, 58], [71, 58], [116, 41], [162, 41], [207, 59], [260, 59], [304, 77], [377, 77], [432, 54], [508, 54],
    [544, 39], [593, 39], [631, 54], [690, 54], [752, 81], [806, 81], [869, 55], [911, 55], [952, 44], [991, 44],
    [1055, 71], [1143, 71], [1192, 51], [1253, 51], [1290, 40], [1392, 40],
  ]);
  c.loop(46, 8);
  c.fork('pipe', 137, [[161, 12], [209, 12], [255, 29], [311, 29]]);
  c.pipe(237, 55, [[17, -11], [13, -6], [24, 0], [11, -13], [12, 0]]);
  c.pipe(294, 25, [[16, 7], [14, 14], [18, 10], [14, 0]]);
  c.deck(348, 387, 59);
  c.row(358, 59, 7);
  c.island([[328, 24], [346, 24], [391, 40], [407, 40]]);
  c.prize(337, 24, 'shoes');
  orbit(c, 337, .38);
  c.fork('piston', 442, [[454, 38], [500, 38], [543, 22], [588, 22]]);
  c.lock(462, 38, 33, 12, 2);
  c.prize(497, 38, 'lightning');
  lasers(c, 54, 132, 463, 481, 497);
  c.fork('arc', 583, [[605, 29], [634, 29], [665, 18], [698, 18]]);
  c.plugin('switch', 684, 17.5, { mode: 0, channel: 13 });
  c.plugin('path-platform', 701, 18.375, { dx1: 15, dy1: -7, dx2: 19, dy2: 0, dx3: 9, dy3: 6, width: 6, speed: 4, channel: 13 });
  c.trail([[714, 10], [720, 9], [730, 9], [738, 11]]);
  c.island([[747, 17], [775, 17], [817, 34], [872, 34]]);
  c.prize(765, 17, 'special');
  orbit(c, 760.5, .35);
  c.deck(728, 749, 47);
  c.crumble(749, 767, 47);
  c.deck(767, 788, 47);
  c.row(775, 47, 5);
  c.plugin('path-platform', 781, 73, { dx1: 0, dy1: -17, dx2: 13, dy2: -8, width: 5, speed: 3.5 });
  c.fork('pipe', 895, [[920, 25], [997, 25], [1030, 36], [1070, 36]], 'invincibility');
  lasers(c, 25, 128, 942, 957, 971);
  c.o.addBridge(1070 * T, 36 * T, 14);
  c.island([[1084, 36], [1124, 36], [1168, 18], [1200, 18]]);
  c.pipe(1061, 32, [[12, 3], [16, 18], [14, 5], [7, 0]]);
  c.pipe(1074, 67, [[12, -9], [9, -14], [17, -12], [9, 0]]);
  c.deck(1102, 1127, 59);
  c.row(1110, 59, 6);
  lasers(c, 71, 144, 1085, 1100, 1117, 1134);
  c.fork('spring', 1220, [[1241, 24], [1272, 24], [1302, 14], [1326, 14]], 'flame');
  c.loop(1314, 9);
  c.patrol(129, 218, 347, 562, 652, 764, 876, 962, 1062, 1239, 1331);
  return c.finish([436, 794, 1200]);
}
