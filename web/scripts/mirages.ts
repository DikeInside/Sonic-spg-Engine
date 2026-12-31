import { TILE_SIZE as T } from '../src/engine/constants';
import { flat } from '../src/engine/rockCanvas';
import type { LevelData } from '../src/game/levelEmeraldCoast';
import { QUICKSAND_PIT_DEPTH } from '../src/game/objectTypes';
import { Course } from './course';

/** Scavo nel piano. L'arco di anelli mostra dove staccare, anche arrivando dal ramo alto. */
function sand(c: Course, x: number, width: number) {
  const y = c.road(x);
  c.rock.carve(x, x + width, flat(y), flat(y + QUICKSAND_PIT_DEPTH / T));
  c.o.addQuicksand((x + width / 2) * T, y * T, width * T);
  c.reserve(x + width / 2, width / 2 + 3);
  c.signal(x - 2, y);
  c.o.addRingArc((x + width / 2) * T, (y - 1) * T, width * T / 2, Math.PI, 2 * Math.PI, 7);
}

/** I punti sono gli spigoli dei due moli, anche per la traversata da destra a sinistra. */
function ferry(c: Course, from: number, to: number, y: number) {
  const dir = Math.sign(to - from);
  const reach = Math.abs(to - from) - 3;
  c.plugin('sand-skiff', from + dir * 1.5, y + .25, { distance: reach * T, speed: 180, dir: dir < 0 ? 1 : 0 });
  c.signal(from - 3 * dir, y);
  for (let d = 3; d < reach; d += 3) c.trail([[from + dir * d, y - 1.5]]);
}

/** Le vele gemelle. La seconda traversata è controvento, sopra la prima fila di tetti. */
export function desert(): LevelData {
  const c = new Course('desert', [
    [0, 47], [24, 47], [48, 56], [66, 56], [93, 68], [125, 68], [151, 59], [177, 65],
    [202, 65], [234, 51], [247, 51], [271, 60], [304, 60], [318, 66], [330, 66], [345, 72], [376, 72],
    [409, 57], [432, 57], [464, 68], [492, 68], [533, 51], [556, 51], [582, 60], [610, 60],
    [650, 78], [698, 78], [727, 64], [760, 64], [786, 72], [805, 72], [843, 55],
    [865, 55], [895, 67], [929, 67], [950, 59], [980, 59], [1012, 72], [1049, 72],
    [1083, 56], [1103, 56], [1136, 43], [1157, 43], [1180, 51], [1248, 51],
  ]);

  // Molo scuola. Una duna sotto la passerella e due sbarchi diversi oltre le sabbie.
  c.fork('pipe', 55, [[79, 33], [110, 33], [135, 26], [148, 26]]);
  ferry(c, 148, 177, 26);
  c.island([[177, 26], [204, 26], [226, 33], [246, 33]]);
  c.prize(188, 26, 'shoes');
  c.pad(183);
  c.crumble(246, 266, 33);
  c.deck(263, 271, 39);
  c.row(265, 39, 3);
  sand(c, 101, 12);
  c.prize(241, 51, 'flame');

  // Contrabbando in quota. L'imbocco sopra il secondo molo porta indietro al faro.
  c.fork('spring', 323, [[342, 41], [369, 41], [394, 30], [421, 30], [444, 37], [501, 37]], 'diamond');
  c.lock(348, 41, 16, 1);
  c.pipe(479, 33, [[6, 0], [0, -21], [-15, 0]], 8);
  c.trail([[472, 35], [474, 34], [476, 33]]);
  c.deck(452, 476, 14);
  ferry(c, 452, 419, 14);
  c.island([[376, 14], [419, 14]], 4);
  c.signal(383, 14, true);
  c.prize(394, 14, 'special');
  c.row(403, 14, 5);
  c.pipe(380, 10, [[0, -4], [52, 0], [56, 0], [14, 14], [10, 0]]);
  sand(c, 352, 16);
  c.pad(425);
  sand(c, 471, 14);

  // L'anello della cava ha una strada panoramica sopra la chiave di volta.
  c.fork('arc', 546, [[565, 40], [588, 40], [622, 26], [644, 26], [675, 39], [704, 39]], 'lightning');
  c.loop(674, 9);
  c.crumble(704, 720, 39);
  c.island([[720, 39], [744, 39], [761, 45], [778, 45]], 5);
  c.pad(733, 39);
  c.pad(801);
  c.prize(769, 45, 'diamond');
  c.o.addRingLine(613 * T, 54 * T, 5, 2 * T, -2 * T);
  c.deck(613, 641, 51);
  c.spring(606, 60);

  // Il canale: due tratte separano i tetti. Da terra si può risalire al secondo scalo.
  c.fork('pipe', 852, [[876, 28], [902, 28], [920, 21], [936, 21]]);
  ferry(c, 936, 968, 21);
  c.island([[968, 21], [997, 21], [1028, 34], [1040, 34]]);
  c.prize(984, 21, 'invincibility');
  c.spring(960, 59, true);
  c.deck(947, 966, 35);
  c.spring(962, 35);
  c.crumble(1040, 1058, 34);
  c.island([[1058, 34], [1072, 34], [1090, 26], [1113, 26]]);
  c.prize(1102, 26, 'shoes');
  sand(c, 912, 13);
  sand(c, 1018, 20);
  c.pad(1096);

  // Ultima rampa sopra la sella, con spinta libera verso l'arena.
  c.fork('spring', 1141, [[1152, 22], [1162, 22], [1174, 30], [1190, 30]], 'diamond');
  c.landing([158, 171], [286, 304], [355, 369], [505, 560], [781, 839], [996, 1016]);
  c.patrol(193, 418, 741, 859, 1042);
  return c.finish([288, 538, 902]);
}

/** Le chiuse della clessidra. Si può correre sulla cresta o naufragare in una delle conche. */
export function desert2(): LevelData {
  const c = new Course('desert2', [
    [0, 39], [25, 39], [74, 61], [115, 61], [152, 77], [197, 77], [224, 65], [248, 65],
    [287, 48], [325, 48], [359, 63], [395, 63], [419, 55], [432, 55], [468, 71],
    [498, 71], [530, 83], [559, 83], [595, 66], [625, 66], [653, 54], [680, 54],
    [718, 71], [742, 71], [774, 57], [796, 57], [820, 42], [856, 42], [886, 55],
    [906, 55], [930, 47], [961, 47], [1006, 68], [1034, 68], [1066, 81], [1114, 81],
    [1150, 65], [1179, 65], [1211, 52], [1231, 52], [1255, 62], [1320, 62],
  ]);

  // Il pulsante della prima chiusa mette in moto anche l’ascensore oltre la porta.
  c.fork('spring', 21, [[43, 21], [59, 21], [92, 34], [130, 34]]);
  c.lock(97, 34, 25, 1);
  c.plugin('path-platform', 133, 34.375, { dx1: 12, dy1: -10, dx2: 12, dy2: 0, width: 6, speed: 3.5, channel: 1 });
  c.trail([[136, 30], [139, 27], [142, 24], [147, 22], [151, 22]]);
  c.island([[160, 24], [177, 24], [217, 40], [236, 40], [259, 31], [276, 31]]);
  c.prize(169, 24, 'shoes');
  c.crumble(276, 291, 31);
  c.loop(174, 8);
  c.pad(168);
  c.pad(80);
  sand(c, 89, 17);
  c.prize(238, 65, 'bubble');

  // Le due bocche: al primo bivio si prende la barca, al secondo si può recuperarla dal basso.
  c.fork('pipe', 317, [[339, 22], [361, 22], [383, 31], [404, 31]], 'diamond');
  ferry(c, 404, 446, 31);
  c.island([[446, 31], [467, 31], [489, 23], [509, 23], [542, 36], [570, 36]]);
  c.spring(425, 55, true);
  c.deck(430, 440, 40);
  c.spring(437, 40);
  c.lock(450, 31, 13, 2, 3);
  c.prize(497, 23, 'lightning');
  sand(c, 366, 19);
  c.o.addBridge(506 * T, 61 * T, 24);
  c.deck(530, 547, 61);
  c.row(512, 61, 6);
  c.row(532, 61, 6);
  c.spring(492, 71);
  c.deck(497, 506, 61);
  c.prize(544, 61, 'flame');
  sand(c, 535, 16);

  // La serratura a tempo e il secondo albero della clessidra.
  c.fork('pipe', 622, [[641, 36], [647, 36], [661, 29], [698, 29], [719, 34], [765, 34]], 'invincibility');
  c.lock(664, 29, 29, 3, 3);
  c.pad(671, 29);
  c.crumble(765, 781, 34);
  c.deck(781, 797, 34);
  c.pipe(789, 30, [[6, 0], [0, -17], [-18, 0]], 8);
  c.trail([[782, 32], [784, 31], [786, 30]]);
  c.island([[706, 13], [731, 13], [745, 18], [782, 18]], 4);
  c.prize(716, 13, 'special');
  c.signal(726, 13, true);
  c.plugin('switch', 764, 17.5, { channel: 4, mode: 0 });
  c.plugin('door', 749, 17, { channel: 4, height: 7, speed: 5 });
  // Le due cisterne sono sovrapposte: la via di ritorno scende all'uscita dello scavo.
  c.pipe(710, 9, [[-6, 0], [0, 17], [54, 0], [48, 0], [12, 7]], 14);
  sand(c, 721, 14);
  c.deck(714, 740, 63);
  c.row(719, 63, 7);
  c.deck(685, 700, 48);
  c.row(686, 48, 5);
  c.spring(675, 54);

  // Galleria bassa, poi la distesa di sabbia con la barca a pelo di duna.
  c.fork('spring', 837, [[851, 17], [876, 17], [901, 27], [938, 27], [956, 20], [977, 20]]);
  c.pad(907, 27);
  c.crumble(977, 993, 20);
  c.island([[993, 20], [1008, 20], [1040, 34], [1068, 34]]);
  c.prize(1001, 20, 'diamond');
  c.lock(1044, 34, 18, 5, 4);
  c.pad(1050, 34);
  sand(c, 889, 13);
  sand(c, 1075, 20);
  c.deck(1067, 1074, 78);
  c.deck(1097, 1111, 78);
  ferry(c, 1074, 1097, 78);
  c.row(1101, 78, 4);

  // Ultima chiusa sospesa. Se manca la vela si atterra sulla rincorsa per il boss.
  c.fork('pipe', 1110, [[1134, 44], [1152, 44], [1184, 31], [1197, 31]]);
  ferry(c, 1197, 1222, 31);
  c.island([[1222, 31], [1241, 31], [1260, 39]], 4);
  c.prize(1232, 31, 'shoes');
  c.pad(1173);
  c.pad(1218);
  c.landing([94, 102], [155, 194], [353, 370], [456, 477], [808, 832], [1040, 1051], [1126, 1146], [1184, 1216]);
  c.patrol(110, 231, 390, 478, 660, 788, 1023, 1157);
  return c.finish([302, 610, 828]);
}

/** Ogni lampada è in ritardo rispetto a quella alla sua sinistra. Il buio apre una via di recupero. */
function pulse(c: Course, x: number, heights: number[], beat = 20) {
  heights.forEach((y, i) => {
    const at = x + i * 8 + 4;
    c.o.addNeonPlatform(at * T, y * T, 8 * T, 180, 118, (180 - i * beat) % 180);
    c.trail([[at - 1, y - 1.5], [at + 1, y - 1.5]]);
  });
}

function bank(c: Course, ...targets: [number, number][]) {
  for (const [x, y] of targets) c.o.addBumper(x * T, y * T);
}

/** Una doppia elica nel vuoto tra due cornicioni. I corridori lenti sfilano sotto. */
function rail(c: Course, x: number, y: number, turns: number, span: number) {
  c.pad(x - 6, y);
  c.plugin('corkscrew', x, y - .5, { turns, span, depth: 40, minSpeed: 5 });
  for (let i = 0; i < turns; i++) {
    const a = x + span * i;
    c.trail([[a + span * .25, y - 3.5], [a + span * .5, y - 5.5], [a + span * .75, y - 3.5]]);
  }
}

/** Il flipper a cielo aperto. Dal primo tabellone si vede la ferrovia veloce fra le antenne. */
export function neon(): LevelData {
  const c = new Course('neon', [
    [0, 46], [31, 46], [60, 59], [82, 59], [109, 71], [140, 71], [172, 56], [199, 56],
    [232, 68], [262, 68], [287, 57], [310, 57], [344, 73], [366, 73], [394, 64],
    [442, 64], [476, 49], [498, 49], [532, 64], [568, 64], [597, 77], [623, 77],
    [665, 58], [697, 58], [722, 68], [741, 68], [784, 49], [815, 49], [856, 68],
    [877, 68], [906, 56], [930, 56], [950, 65], [968, 65], [983, 72], [999, 72], [1036, 55], [1068, 55],
    [1103, 70], [1127, 70], [1161, 55], [1224, 55],
  ]);

  // Tre ingressi alla stessa ferrovia. Dal marciapiede si può tirare dritto o mirare tra i respingenti.
  c.fork('arc', 23, [[45, 35], [74, 35], [92, 27], [108, 27]]);
  pulse(c, 108, [27, 29, 30, 30]);
  c.island([[140, 30], [171, 30]]);
  rail(c, 171, 30, 2, 15);
  c.island([[201, 30], [223, 30], [245, 39], [267, 39]]);
  c.prize(214, 30, 'shoes');
  c.signal(256, 39, true);
  bank(c, [103, 59], [110, 54], [117, 59], [127, 49], [134, 54]);
  c.trail([[104, 54], [107, 51], [110, 48], [113, 51], [116, 54]]);
  c.plugin('boost-hoop', 99, 62, { angle: 45, sweep: 45, speed: 14, size: 18 });
  c.deck(114, 137, 45);
  c.row(118, 45, 5);
  c.spring(130, 45);
  c.plugin('boost-hoop', 178, 52, { angle: 45, speed: 15, size: 18 });
  c.deck(190, 201, 41);
  c.spring(197, 41);
  c.pad(245);

  // Il pozzo del jackpot. Il giro inferiore resta acceso sotto il ponte intermittente.
  c.fork('spring', 348, [[368, 45], [385, 45], [413, 29], [430, 29]]);
  pulse(c, 430, [29, 32, 30, 28, 26], 26);
  c.island([[470, 26], [497, 26], [520, 34], [536, 34]]);
  c.prize(482, 26, 'lightning');
  c.loop(418);
  bank(c, [392, 53], [397, 58], [402, 51], [442, 41], [450, 44], [458, 40]);
  c.o.addRingArc(450 * T, 43 * T, 6 * T, Math.PI, 2 * Math.PI, 7);
  c.plugin('boost-hoop', 458, 48, { angle: 45, sweep: 45, speed: 16, size: 20 });
  c.crumble(536, 550, 34);

  // Il tubo di servizio immette sulla balconata. Un tiro verso sinistra riporta sul tetto del locale.
  c.fork('pipe', 562, [[586, 31], [608, 31], [635, 42], [654, 42], [681, 31], [735, 31]], 'diamond');
  c.lock(588, 31, 16, 1, 4);
  c.pad(643, 42);
  c.plugin('boost-hoop', 720, 27, { angle: 135, speed: 16, size: 20 });
  c.trail([[714, 22], [710, 19], [706, 17], [702, 15], [698, 13], [694, 12]]);
  c.island([[637, 12], [656, 12], [671, 18], [691, 18]], 4);
  c.prize(646, 12, 'special');
  c.signal(655, 12, true);
  c.pipe(641, 8, [[-8, 0], [0, 16], [57, 0], [58, 0], [13, 13]], 13);
  c.deck(742, 765, 39);
  c.row(751, 39, 6);
  bank(c, [603, 65], [608, 60], [613, 65], [633, 54], [640, 58], [647, 54]);
  pulse(c, 593, [69, 67, 65]);
  c.prize(675, 58, 'flame');

  // Le frecce a tempo lasciano scegliere fra la metropolitana e il serpente di luce.
  c.fork('arc', 805, [[827, 38], [851, 38], [874, 28], [897, 28]], 'invincibility');
  rail(c, 897, 28, 3, 12);
  c.island([[933, 28], [959, 28], [990, 40], [1013, 40]]);
  c.signal(943, 28, true);
  c.prize(1002, 40, 'diamond');
  c.plugin('boost-hoop', 861, 66.5, { angle: 0, sweep: 45, speed: 14, size: 18 });
  pulse(c, 871, [56, 54, 52, 50, 48], 16);
  bank(c, [885, 43], [893, 40], [901, 43], [920, 49], [929, 45]);
  c.pad(976);

  // Ultimo rimbalzo sulle insegne.
  c.fork('spring', 1058, [[1075, 29], [1098, 29], [1122, 39], [1134, 39]]);
  pulse(c, 1134, [39, 37, 35]);
  c.island([[1158, 35], [1175, 35]], 4);
  c.prize(1167, 35, 'shoes');
  c.plugin('spring-8', 1109, 69.5, { dir: 45, power: 12 });
  bank(c, [1120, 58], [1126, 53], [1132, 58]);
  c.landing([90, 106], [146, 166], [385, 403], [706, 726], [774, 823], [945, 969], [981, 1017]);
  c.patrol(66, 124, 186, 256, 359, 486, 685, 731, 914, 1042, 1118);
  return c.finish([296, 552, 960]);
}

/** Radio Notturna. Scambio dei binari, pozzo delle antenne e discesa in due tempi. */
export function neon2(): LevelData {
  const c = new Course('neon2', [
    [0, 57], [28, 57], [49, 47], [71, 47], [116, 68], [165, 68], [194, 55], [220, 55],
    [255, 71], [288, 71], [318, 58], [349, 58], [386, 75], [415, 75], [443, 63],
    [464, 63], [484, 71], [519, 71], [547, 58], [564, 58], [580, 51], [589, 51], [622, 64], [653, 64],
    [690, 47], [721, 47], [765, 67], [796, 67], [832, 83], [882, 83], [916, 68],
    [950, 68], [990, 50], [1021, 50], [1052, 64], [1086, 64], [1126, 46],
    [1151, 46], [1174, 56], [1204, 56], [1235, 42], [1258, 42], [1274, 48], [1330, 48],
  ]);

  // Lo scambio. Sopra si chiama il treno, sotto ci si lancia sulla tripla elica.
  c.fork('pipe', 61, [[85, 26], [109, 26], [128, 34], [153, 34]]);
  c.plugin('switch', 142, 33.5, { channel: 1, mode: 0 });
  c.plugin('path-platform', 156, 34.375, { dx1: 12, dy1: -10, dx2: 16, dy2: 0, width: 6, speed: 5, channel: 1 });
  c.trail([[159, 30], [162, 27], [165, 24], [168, 22], [174, 22], [180, 22]]);
  c.island([[187, 24], [215, 24], [249, 38], [276, 38]]);
  c.signal(195, 24, true);
  c.prize(207, 24, 'lightning');
  c.plugin('boost-hoop', 245, 32, { angle: 0, sweep: 45, speed: 13, size: 18 });
  pulse(c, 276, [38, 36, 34, 32]);
  rail(c, 127, 68, 3, 11);
  c.reserve(143, 19);
  bank(c, [208, 48], [214, 43], [220, 48], [262, 64], [269, 59], [276, 54]);
  c.o.addRingArc(214 * T, 44 * T, 6 * T, Math.PI, 2 * Math.PI, 7);
  c.plugin('spring-8', 263, 70.5, { dir: 45, power: 10 });

  // Il pozzo dei ripetitori. Il tubo al secondo trampolino torna al terrazzo sopra l'altra sponda.
  // Chi ha toccato il pulsante accanto al premio può passare dalla porta al ritorno.
  c.fork('spring', 340, [[365, 35], [398, 35], [424, 46], [453, 46]], 'diamond');
  pulse(c, 453, [46, 43, 40, 37, 34, 31], 25);
  c.island([[501, 31], [526, 31], [549, 21], [564, 21]]);
  c.prize(555, 21, 'diamond');
  c.plugin('boost-hoop', 496, 39, { angle: 90, speed: 12, size: 18 });
  c.pipe(514, 27, [[0, -15], [-46, 0], [-45, 0]], 10);
  c.trail([[507, 29], [509, 28], [511, 27]]);
  c.island([[374, 16], [408, 16], [427, 23], [451, 23]], 4);
  c.signal(406, 16, true);
  c.plugin('switch', 392, 15.5, { channel: 2, mode: 0 });
  c.plugin('door', 431, 22, { channel: 2, height: 5, speed: 5 });
  c.prize(382, 16, 'special');
  c.plugin('boost-hoop', 398, 12, { angle: 45, speed: 10, size: 16 });
  c.deck(457, 484, 22);
  c.row(460, 22, 6);
  c.pad(480, 22);
  bank(c, [392, 63], [401, 56], [410, 63], [458, 57], [471, 60], [485, 56], [498, 49]);
  c.spring(401, 75);
  pulse(c, 380, [68, 66, 64], 40);
  c.trail([[393, 57], [396, 54], [399, 51], [402, 51], [405, 54], [408, 57]]);
  c.prize(454, 63, 'bubble');
  c.pad(505);

  // La discesa del segnale attraversa tre piani. Il doppio ponte offre un salvataggio
  // se il primo si spegne, prima di perdere il treno per la torre.
  c.fork('arc', 584, [[605, 38], [637, 38], [673, 22], [692, 22]], 'shoes');
  pulse(c, 692, [22, 23, 24, 25, 26]);
  pulse(c, 700, [35, 35, 35], 38);
  c.deck(724, 741, 35);
  c.spring(727, 35);
  c.island([[732, 26], [754, 26], [785, 39], [809, 39]]);
  c.prize(800, 39, 'invincibility');
  c.o.addConveyor(622 * T, 38 * T, 12 * T, 3);
  c.plugin('boost-hoop', 644, 62.5, { angle: 0, sweep: 45, speed: 15, size: 18 });
  c.deck(653, 669, 51);
  c.row(655, 51, 6);
  bank(c, [620, 54], [627, 49], [634, 54], [706, 42], [716, 42], [753, 46], [762, 42]);

  // Dalla cima del grande anello si vede il secondo treno, due piani più in alto.
  c.fork('pipe', 783, [[807, 50], [829, 50], [850, 42], [874, 42]]);
  rail(c, 874, 42, 3, 14);
  c.island([[916, 42], [938, 42], [965, 30], [981, 30]]);
  c.prize(929, 42, 'shoes');
  c.loop(857, 10);
  c.plugin('boost-hoop', 910, 62, { angle: 45, speed: 15, size: 20 });
  c.deck(923, 944, 55);
  c.row(925, 55, 6);
  c.spring(939, 55);
  bank(c, [893, 67], [900, 60], [907, 67]);

  // Due colpi di sponda per la torre, poi la corsa a tempo verso l'ultima frequenza.
  c.fork('spring', 1012, [[1032, 25], [1054, 25], [1080, 35], [1103, 35]]);
  c.lock(1083, 35, 16, 3, 3);
  pulse(c, 1103, [35, 33, 31, 29]);
  c.island([[1135, 29], [1173, 29], [1194, 20], [1214, 20]]);
  c.prize(1143, 29, 'diamond');
  c.plugin('boost-hoop', 1163, 25, { angle: 45, speed: 12, size: 20 });
  c.signal(1203, 20, true);
  c.crumble(1214, 1236, 20);
  c.deck(1236, 1257, 20);
  c.prize(1249, 20, 'lightning');
  c.plugin('spring-8', 1058, 63.5, { dir: 45, power: 11 });
  bank(c, [1068, 50], [1076, 46], [1084, 50], [1184, 47], [1191, 42], [1198, 47]);
  c.plugin('boost-hoop', 1183, 54.5, { angle: 0, sweep: 45, speed: 14, size: 20 });
  c.pad(1246);
  c.landing([235, 248], [264, 324], [540, 590], [611, 660], [852, 888], [1111, 1135], [1172, 1232]);
  c.patrol(200, 389, 490, 698, 770, 942, 1079, 1200);
  return c.finish([332, 555, 1000]);
}
