import { TILE_SIZE as T } from '../src/engine/constants';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { Course } from './course';

/** Una pista fra due creste di ghiaccio. Le estremità sono punti di stacco. */
function rink(c: Course, x0: number, x1: number, y: number) {
  c.o.addIceSheet((x0 + x1) * T / 2, y * T, (x1 - x0) * T);
  c.prop(x0, y, 'ice_crystal');
  c.prop(x1, y, 'aurora_lamp');
}

/** Piccole lingue di ghiaccio a quote diverse, attraversabili anche dal basso. */
function floes(c: Course, ...shelves: [number, number, number][]) {
  for (const [x, y, width] of shelves) {
    c.deck(x, x + width, y);
    rink(c, x, x + width, y);
    c.row(x + 1, y, Math.min(4, Math.floor(width / 2)));
  }
}

/** Il camaleonte compare fra i cristalli prima della scarica. */
function prisms(c: Course, ...spots: [number, number][]) {
  for (const [x, y] of spots) {
    c.prop(x, y, 'ice_spire');
    c.foe('newtron', x, y - 2);
    c.o.enemies[c.o.enemies.length - 1].cloakAlpha = 0.25;
    c.reserve(x, 6);
  }
}

/** Il salto dei quattro laghi. La strada veloce cambia quota dopo ogni lago. */
export function glacier(): LevelData {
  const c = new Course('glacier', [
    [0, 41], [30, 41], [72, 66], [94, 78], [139, 78], [167, 71], [200, 76], [234, 66], [258, 66],
    [288, 60], [314, 60], [353, 82], [408, 82], [442, 71], [459, 71], [494, 60], [518, 60],
    [533, 66], [565, 66], [586, 77], [634, 77], [661, 69], [700, 79], [724, 79], [768, 65],
    [801, 65], [845, 54], [866, 54], [908, 77], [950, 77], [967, 70], [1004, 70],
    [1021, 76], [1040, 76], [1070, 66], [1091, 59], [1112, 59], [1149, 72], [1216, 72],
  ]);
  // La lastra si spezza dietro i piedi. Aspettare conduce nel canale dei ghiaccioli.
  rink(c, 9, 25, 41);
  c.fork('dive', 29, [[61, 41], [83, 41], [117, 27], [158, 27], [192, 40], [213, 40]], 'shoes');
  rink(c, 121, 154, 27);
  rink(c, 98, 134, 78);
  c.pad(112);
  c.crumble(213, 227, 40);
  floes(c, [229, 43, 9], [241, 46, 8], [253, 50, 8], [265, 54, 9]);
  c.patrol(128, 246, 508, 711, 990, 1102);

  // La pista alta scavalca il giro. La seconda fila di lastre si prende saltando dal trampolino.
  c.fork('arc', 299, [[325, 48], [348, 48], [386, 35], [427, 35], [464, 28], [485, 28]], 'lightning');
  c.loop(380, 11);
  rink(c, 390, 402, 82);
  rink(c, 389, 423, 35);
  floes(c, [425, 31, 7], [435, 27, 8], [445, 23, 9], [457, 20, 11]);
  c.prize(464, 20, 'bubble');

  // Lago sospeso. Soltanto chi passa tra i due ponti trova l'anello gigante.
  c.fork('spring', 553, [[582, 42], [611, 42], [660, 30], [688, 30]]);
  rink(c, 586, 607, 42);
  rink(c, 590, 630, 77);
  c.crumble(688, 718, 30);
  c.island([[718, 30], [744, 30], [767, 37]]);
  c.deck(676, 744, 49);
  rink(c, 686, 738, 49);
  c.row(692, 49, 5);
  c.prize(712, 49, 'special');
  c.trail([[700, 33], [700, 37], [700, 41], [700, 45]]);
  c.signal(698, 30, true);

  // Ultima discesa su due binari. Si può risalire dalla conca con la scala di neve.
  c.fork('pipe', 787, [[810, 32], [828, 32], [847, 26], [875, 26], [917, 47], [957, 47]], 'invincibility');
  rink(c, 851, 871, 26);
  rink(c, 920, 953, 47);
  rink(c, 912, 946, 77);
  floes(c, [924, 73, 9], [936, 69, 9], [948, 65, 8], [960, 61, 7], [970, 57, 9]);
  c.fork('arc', 1032, [[1055, 64], [1064, 59], [1085, 43], [1107, 36], [1136, 36]]);
  rink(c, 1117, 1132, 36);
  c.crumble(1136, 1158, 36);
  rink(c, 1157, 1179, 72);
  prisms(c, [99, 78], [135, 27], [405, 35], [621, 77], [921, 47]);
  return c.finish([291, 540, 973]);
}

/** Le gole di quarzo. Sopra alle gallerie si passa da una pista all'altra saltando controcorrente. */
export function glacier2(): LevelData {
  const c = new Course('glacier2', [
    [0, 56], [43, 56], [69, 69], [90, 69], [111, 63], [131, 63], [164, 79], [220, 79], [249, 70],
    [270, 64], [299, 64], [338, 52], [368, 52], [404, 66], [440, 56], [463, 56], [501, 74],
    [541, 74], [564, 67], [587, 67], [614, 78], [642, 78], [693, 62], [720, 62], [747, 54],
    [780, 54], [838, 85], [884, 85], [916, 75], [942, 75], [976, 64], [1016, 64],
    [1029, 71], [1088, 71], [1112, 64], [1145, 64], [1178, 53], [1203, 53], [1245, 67], [1316, 67],
  ]);
  // Una fenditura separa le due banchine. La discesa dà slancio per affrontare gli archi.
  c.fork('spring', 32, [[59, 30], [88, 30], [139, 44], [161, 44]], 'flame');
  rink(c, 9, 24, 56);
  rink(c, 62, 85, 30);
  rink(c, 143, 159, 44);
  c.crumble(161, 182, 44);
  c.island([[182, 44], [208, 38], [235, 38]]);
  rink(c, 212, 231, 38);
  c.loop(193, 9);
  c.patrol(121, 352, 451, 628, 705, 861, 1128);
  floes(c, [239, 43, 9], [248, 47, 7], [257, 52, 6]);

  // Il camino esce sulla volta. Due fessure conducono alla stessa pista bassa.
  c.fork('pipe', 296, [[313, 23], [334, 23], [382, 34], [412, 34]]);
  rink(c, 386, 409, 34);
  c.crumble(412, 430, 34);
  c.island([[430, 34], [458, 23], [479, 23]]);
  c.prize(469, 23, 'shoes');
  rink(c, 343, 363, 52);
  floes(c, [394, 61, 7], [405, 57, 8], [416, 53, 8], [427, 49, 7]);

  // Una balconata cieca nasconde l'anello dietro il filo di ghiaccio. Saltare a sinistra dalla molla.
  rink(c, 507, 536, 74);
  c.fork('spring', 522, [[558, 46], [591, 46], [634, 30], [675, 30], [699, 39], [731, 39]], 'invincibility');
  c.island([[471, 43], [502, 43], [508, 44]]);
  c.prize(495, 43, 'special');
  c.trail([[518, 64], [514, 53], [510, 44], [505, 40], [500, 39]]);
  rink(c, 561, 587, 46);
  rink(c, 640, 671, 30);
  c.o.addCollapsingLedge(682 * T, 22 * T, 18 * T, 'cliff');
  floes(c, [653, 26, 8], [664, 22, 8], [694, 26, 9], [704, 30, 7]);
  rink(c, 696, 713, 62);
  c.pad(719);

  // La strada centrale si separa dal percorso che cede. A valle una molla rossa riporta sul ponte.
  c.fork('dive', 779, [[812, 54], [848, 54], [877, 45], [904, 45]]);
  rink(c, 750, 774, 54);
  rink(c, 818, 844, 54);
  rink(c, 844, 878, 85);
  c.crumble(904, 928, 45);
  c.island([[928, 45], [943, 38], [951, 38]], 4);
  c.spring(898, c.road(898), true);
  c.deck(899, 925, 62);
  rink(c, 902, 921, 62);
  c.row(907, 62, 6);
  floes(c, [933, 71, 7], [944, 67, 8], [955, 63, 7]);

  // Una volta sovrasta il piccolo giro. Le lingue sospese si restringono prima della cima.
  c.fork('arc', 1002, [[1024, 52], [1035, 52], [1060, 36], [1092, 31], [1139, 31], [1165, 21], [1193, 21]], 'lightning');
  c.loop(1057, 7);
  rink(c, 1095, 1134, 31);
  rink(c, 1170, 1189, 21);
  c.crumble(1193, 1207, 21);
  floes(c, [1211, 27, 9], [1223, 33, 8], [1234, 40, 7], [1246, 49, 6]);
  rink(c, 1253, 1278, 67);
  prisms(c, [146, 44], [326, 23], [479, 43], [884, 45], [1081, 71], [1186, 53]);
  return c.finish([288, 766, 990]);
}

/** Ogni presa al centro della gola ha una fase diversa. La fila di anelli disegna il lancio. */
function swing(c: Course, x: number, y: number, count: number, step = 9) {
  for (let i = 0; i < count; i++) {
    const pivot = x + i * step;
    c.o.addVine(pivot * T, (y - 11) * T, 7 * T, 0.9, 0.035, i * 1.4);
    c.trail([[pivot - 2, y - 5], [pivot, y - 4], [pivot + 2, y - 5]]);
  }
}

/** Il robot si arrampica lungo il tronco e sorveglia la strada inferiore. */
function sentry(c: Course, x: number, y: number) {
  c.prop(x, y, 'palm');
  c.foe('coconuts', x, y - 4);
  c.o.enemies[c.o.enemies.length - 1].vy = 0.65;
  c.reserve(x, 6);
}

/** Chiome a tre piani. Il salto dall'amaca insegna la presa, poi le funi sostituiscono il ponte. */
export function jungle(): LevelData {
  const c = new Course('jungle', [
    [0, 55], [51, 55], [91, 73], [122, 73], [147, 65], [174, 65], [202, 80], [235, 80],
    [272, 68], [292, 68], [325, 57], [360, 57], [394, 74], [425, 74], [457, 64], [477, 64],
    [496, 73], [525, 73], [569, 59], [592, 59], [624, 49], [653, 49], [704, 78], [755, 78],
    [778, 72], [805, 72], [846, 60], [871, 60], [899, 72], [925, 72], [948, 66],
    [980, 75], [1006, 75], [1041, 64], [1066, 64], [1092, 56], [1115, 56], [1149, 72], [1224, 72],
  ]);
  // Prima si può imparare il tempo del salto sul terreno piano. Poi c'è la gola fra due querce.
  c.fork('bounce', 35, [[53, 44], [83, 44], [116, 33], [145, 33]]);
  c.trail([[29, 52], [32, 50], [35, 52], [39, 48], [43, 45]]);
  swing(c, 150, 33, 3);
  c.island([[173, 33], [204, 47], [234, 47]]);
  c.o.addBridge(234 * T, 47 * T, 20);
  c.row(237, 47, 7);
  c.island([[254, 47], [276, 41], [291, 41]]);
  c.prize(284, 41, 'shoes');
  c.plugin('vine-hammock', 158, 53, { width: 64, power: 140 });
  c.deck(132, 161, 54);
  c.row(137, 54, 6);
  c.patrol(106, 219, 407, 514, 793, 992);
  sentry(c, 70, 44);
  sentry(c, 153, 65);
  c.pad(260);

  // La strada centrale si raggiunge lasciando cedere il tetto, oppure risalendo con due rimbalzi.
  c.fork('spring', 347, [[378, 30], [409, 30], [436, 21], [454, 21]]);
  c.crumble(454, 481, 21);
  c.island([[481, 21], [513, 31], [540, 31]], 5);
  c.deck(426, 504, 43);
  c.plugin('vine-hammock', 433, 42, { width: 56, power: 120 });
  c.signal(467, 21, true);
  c.trail([[466, 25], [466, 29], [466, 33], [466, 37], [466, 40]]);
  c.prize(455, 43, 'special');
  c.row(472, 43, 7);
  c.plugin('vine-hammock', 471, 63, { width: 64, power: 150 });
  c.prize(533, 31, 'lightning');
  c.o.addSwingingPlatform(551 * T, 24 * T, 8, 0.9, 0.032);
  swing(c, 563, 35, 2);
  c.deck(576, 594, 38);
  c.row(581, 38, 5);
  sentry(c, 583, 59);

  // La radice cede su un giro completo. Saltando dall'ultima asse si resta al livello delle foglie.
  c.fork('dive', 652, [[680, 49], [705, 49], [735, 37], [748, 37]]);
  c.loop(729, 9);
  c.pad(681, 49);
  swing(c, 754, 37, 2, 10);
  c.island([[771, 37], [795, 28], [822, 28]], 5);
  c.prize(814, 28, 'bubble');
  c.crumble(822, 835, 28);
  c.plugin('vine-hammock', 843, 51, { width: 64, power: 140 });
  c.deck(837, 848, 52);

  // L'ultima campata non ha pavimento. Le amache tese più in basso rilanciano verso la presa.
  c.fork('bounce', 860, [[882, 49], [909, 49], [933, 39], [960, 39]]);
  swing(c, 965, 39, 4);
  c.deck(959, 997, 55);
  c.plugin('vine-hammock', 970, 54, { width: 64, power: 150 });
  c.plugin('vine-hammock', 988, 54, { width: 64, power: 140 });
  c.row(975, 55, 4);
  c.island([[997, 39], [1026, 29], [1049, 29]], 4);
  c.prize(1041, 29, 'invincibility');
  sentry(c, 918, c.road(918));

  // La tavola finale permette di scegliere fra la corsa a valle e il salto dalle cime.
  c.fork('bounce', 1104, [[1120, 45], [1144, 45], [1172, 36]]);
  c.o.addBridge(1172 * T, 36 * T, 12);
  c.row(1174, 36, 4);
  return c.finish([333, 637, 1097]);
}

/** Le porte del tempio. Le due serrature richiedono rispettivamente tempismo e un ritorno sui propri passi. */
export function jungle2(): LevelData {
  const c = new Course('jungle2', [
    [0, 38], [42, 38], [72, 59], [111, 78], [145, 78], [173, 69], [196, 69], [223, 82],
    [258, 82], [306, 67], [344, 67], [397, 50], [434, 50], [461, 65], [490, 65], [520, 56],
    [551, 56], [588, 74], [638, 74], [656, 68], [687, 68], [709, 62], [733, 62], [767, 51],
    [812, 51], [852, 72], [888, 72], [913, 65], [935, 65], [963, 84], [1010, 84],
    [1029, 76], [1057, 76], [1089, 62], [1142, 62], [1178, 51], [1206, 51], [1242, 68], [1312, 68],
  ]);
  // Sotto la prima porta la caverna si allarga in tre vie. Se il ponte cede, una liana salva la corsa.
  c.fork('dive', 41, [[70, 38], [105, 38], [128, 29], [149, 29]]);
  c.lock(82, 38, 17, 1, 2);
  c.row(86, 38, 5);
  c.crumble(149, 166, 29);
  swing(c, 172, 29, 3, 10);
  c.deck(122, 202, 49);
  c.plugin('vine-hammock', 175, 48, { width: 64, power: 150 });
  c.row(143, 49, 6);
  c.island([[199, 29], [236, 46], [263, 46]], 5);
  c.prize(255, 46, 'shoes');
  c.o.addSwingingPlatform(274 * T, 38 * T, 8, 0.95, 0.03);
  c.patrol(127, 243, 413, 538, 871, 1128);
  sentry(c, 182, 69);
  sentry(c, 229, c.road(229));

  // Il cortile in salita. La molla scavalca i gradoni, le amache permettono di risalire dalla strada centrale.
  c.fork('spring', 333, [[362, 38], [384, 38], [421, 21], [449, 21]]);
  c.o.addBridge(449 * T, 21 * T, 19);
  c.island([[468, 21], [489, 28], [505, 28]]);
  c.prize(499, 28, 'lightning');
  c.deck(456, 509, 43);
  c.plugin('vine-hammock', 478, 42, { power: 150, width: 64 });
  c.row(487, 43, 6);
  swing(c, 511, 28, 2);
  sentry(c, 381, 38);

  // Il tamburo. Tre rimbalzi verticali raggiungono il balcone con l'interruttore a destra della porta.
  c.fork('bounce', 620, [[642, 63], [663, 57], [685, 48], [705, 48]]);
  c.deck(573, 612, 44);
  c.deck(631, 666, 44);
  c.o.addBridge(612 * T, 44 * T, 19);
  c.plugin('switch', 646, 43.5, { channel: 2, mode: 0 });
  c.plugin('door', 594, 43, { channel: 2, height: 6, speed: 5 });
  c.prize(583, 44, 'special');
  c.trail([[620, 69], [620, 65], [620, 61], [620, 56], [620, 50], [620, 46]]);
  c.row(635, 44, 5);
  c.signal(639, 44, true);
  c.reserve(658, 8);
  c.crumble(705, 722, 48);
  c.plugin('vine-hammock', 731, 61, { width: 64, power: 140 });

  // Il ponte dei pendoli. Una catena di tre piattaforme attraversa la gola sotto le liane.
  c.fork('dive', 811, [[842, 51], [858, 51], [892, 35], [908, 35]]);
  c.o.addBridge(908 * T, 35 * T, 15);
  swing(c, 930, 35, 4);
  for (const [i, x] of [928, 941, 954].entries()) {
    c.o.addSwingingPlatform(x * T, 45 * T, 7, 0.9, 0.038, Math.PI * i);
    c.row(x - 2, 51, 3);
  }
  c.island([[965, 35], [983, 35], [1008, 45], [1041, 45]]);
  c.crumble(1041, 1059, 45);
  c.prize(1027, 45, 'invincibility');
  sentry(c, 980, 35);
  c.pad(848, 51);

  // Il sentiero sotto il santuario si chiude con il giro. La seconda uscita porta a un tetto che si sbriciola.
  c.loop(987, 10);
  c.fork('bounce', 1110, [[1134, 50], [1161, 37], [1198, 24]], 'flame');
  c.crumble(1198, 1236, 24);
  swing(c, 1241, 24, 2);
  c.deck(1232, 1266, 43);
  c.row(1246, 43, 6);
  c.plugin('vine-hammock', 1238, 42, { width: 64, power: 120 });
  return c.finish([315, 790, 1096]);
}
