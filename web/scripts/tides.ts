import { Course } from './course';
import { kiteRouteConfig } from '../src/game/zoneGimmicks';
import { TILE_SIZE as T } from '../src/engine/constants';
import { flat, steps, straightRoad } from '../src/engine/rockCanvas';

/**
 * Grotta delle maree. Il fondo del molo è un bivio: a destra la risacca
 * restituisce alla spiaggia, a sinistra si passa dietro la cascata.
 * La strada e il volo di precisione passano sopra la stessa camera.
 */
function tideCave(c: Course) {
  const { rock, o } = c;
  // Le assi tremano solo sotto i piedi. Si può frenare e guardare il fondale
  // anche dopo il crollo: la corrente inizia soltanto sotto la banchina destra.
  c.reserve(397, 44);
  c.landing([411, 416], [449, 455], [546, 560]);
  rock.carve(406, 441, flat(66), straightRoad([[406, 77], [430, 77], [441, 66]]));
  c.crumble(406, 424, 66);
  c.deck(424, 441, 66);
  c.foe('chopper', 424.5, 72.25);
  c.prop(407, 67, 'waterfall');
  c.prop(405, 66, 'tide_coral');
  c.prop(419, 77, 'tide_shell');
  c.current(429, 74, 16, 6);
  c.trail([[419, 68], [416, 70], [413, 72], [410, 74], [407, 75], [404, 75]]);

  // La secca emerge nel mezzo della sala. Si può saltarci dal labbro est
  // oppure passare sotto l'arco e trovare la nicchia oltre il getto.
  const roof = steps([[344, 62], [348, 60], [354, 58], [359, 60], [362, 55],
    [376, 63], [381, 62], [386, 63], [393, 65], [397, 68], [402, 70]]);
  // Pendenza massima 1:8. Anche ripartendo da fermi con l'accelerazione
  // dimezzata dall'acqua si può tornare al molo semplicemente andando a destra.
  const bed = straightRoad([[344, 80], [353, 80], [361, 81], [372, 81], [404, 77], [406, 77]]);
  rock.carve(344, 406, roof, bed);
  rock.fill(376, 387, straightRoad([[376, 71], [379, 69], [384, 69], [387, 71]], 1),
    steps([[376, 73], [378, 74], [381, 75], [384, 74], [386, 72]]));
  o.addBackWall(343 * T, 55 * T, 5 * T, 28 * T);
  o.addBackWall(348 * T, 69 * T, 11 * T, 14 * T);
  // Il cielo visibile tra le due spalle di roccia segnala dove si sale.
  o.addBackWall(359 * T, 69 * T, 5 * T, 14 * T);
  o.addBackWall(364 * T, 74 * T, 9 * T, 9 * T);
  o.addBackWall(373 * T, 55 * T, 4 * T, 28 * T);
  o.addBackWall(385 * T, 60 * T, 21 * T, 28 * T);
  o.addBackWall(376 * T, 76 * T, 10 * T, 7 * T);
  c.prop(401, bed(401), 'tide_shell');
  c.deck(388, 399, 74);
  c.prop(395, 74, 'tide_coral');
  c.prop(382, 69, 'tide_shell');
  c.prop(377, bed(377), 'tide_coral');
  c.prop(372, 81, 'tide_shell');
  c.prize(378, 69.5, 'diamond');
  c.prop(353, 80, 'tide_coral');
  // La corrente minore porta alla finestra sul mare. Da qui si vede
  // di lato la sorgente che, in fondo, si poteva attraversare da sotto.
  c.plugin('water-current', 348, 76, { width: 8, height: 10, dir: 90, speed: 6 });
  c.deck(344, 360, 68);
  c.prop(347.5, 68, 'tide_shell');
  c.prop(358, 68, 'tide_coral');
  c.prize(352, 68, 'bubble');
  c.trail([[354, 78], [351, 76], [349, 73], [349, 70], [355, 66], [359, 66], [363, 66]]);
  c.trail([[398, 73], [395, 72], [392, 70], [389, 68], [386, 67], [383, 66],
    [396, 76], [392, 77], [388, 77], [384, 77], [380, 78], [374, 79], [370, 79], [366, 79], [362, 79], [358, 79]]);
  for (const [x, y] of [[416, 77], [399, 77], [378, 80]]) {
    o.airBubblers.push({ x: x * T, y: (y - .5) * T, timer: 0 });
  }

  // La sorgente lascia un varco sotto di sé. Un salto dal fondo basta
  // per farsi sollevare fino alle terrazze, attraverso la strada principale.
  c.deck(362, 376, 55);
  c.plugin('water-current', 369, 67, { width: 14, height: 20, dir: 90, speed: 12 });
  c.trail([[367, 76], [367, 73], [367, 70], [367, 66], [367, 62], [367, 58],
    [367, 52], [367, 49], [367, 46]]);
  // Se si lascia correre il getto fino in fondo, una balconata raccoglie
  // il volo sotto al belvedere. Frenando in aria si può salire ancora.
  c.deck(355, 416, 42);
  c.deck(373, 388, 38);
  c.deck(366, 386, 35);
  c.prop(404, 42, 'tide_coral');
  c.trail([[434, 43], [437, 41], [440, 39], [443, 39], [446, 40]]);
  c.trail([[393, 40], [396, 40], [399, 40], [402, 40], [410, 40], [414, 41]]);
  c.prop(358, 42, 'tide_coral');
  c.trail([[365, 40], [369, 39], [373, 36], [377, 33], [381, 29]]);
}

/** I moli sospesi. Il primo aquilone plana sul ponte. Al secondo si può lasciare
 * la corda al rombo di anelli e tagliare il promontorio dall'alto. */
export function act1() {
  const c = new Course('act1', [
    [0, 47], [25, 47], [46, 54], [66, 54], [94, 66], [146, 66], [174, 55], [196, 55], [223, 64], [284, 64],
    [315, 52], [354, 52], [360, 55], [376, 55], [402, 66], [448, 66], [473, 64], [506, 64], [555, 46], [583, 46], [612, 59],
    [638, 59], [660, 66], [730, 66], [760, 57], [788, 57], [834, 72], [868, 72], [923, 51], [954, 51],
    [988, 62], [1046, 62], [1068, 56], [1136, 56],
  ], 70);
  c.fork('kite', 55, [[92, 35], [114, 35], [138, 41], [156, 41], [181, 33], [215, 33]], 'shoes');
  c.inlet(100);
  c.crumble(215, 228, 33);
  c.island([[228, 33], [253, 33], [275, 41]]);
  c.loop(251);
  // Disegno la scia a mano per lasciare vuoto il centro del rombo ed
  // evitare che gli anelli finiscano sul bordo delle due balconate.
  c.plugin('sea-kite', 338, 51, kiteRouteConfig([[11, -9], [11, -8], [11, -3], [12, 11], [14, 17], [7, 4]], 7));
  c.trail([[343.5, 46.5], [349, 42], [354.5, 38], [359, 32], [357, 34], [361, 34], [359, 36],
    [365.5, 32.5], [371, 29.75], [377, 36.5], [383, 40.75], [390, 50.5], [397, 59], [400.5, 61], [404, 63]]);
  c.deck(369, 388, 31);
  c.island([[388, 31], [407, 31], [444, 21], [466, 21]]);
  c.prize(457, 21, 'special');
  c.island([[416, 46], [429, 46], [470, 37], [501, 37]]);
  c.crumble(501, 516, 37);
  c.island([[516, 37], [539, 37]]);
  c.boost(454, c.road(454));
  c.deck(475, 494, 55);
  c.row(479, 55, 6);
  c.fork('arc', 575, [[598, 35], [630, 35], [657, 28], [708, 28], [736, 40], [769, 40]], 'lightning');
  tideCave(c);
  c.pad(671);
  c.plugin('corkscrew', 683, 65.5, { turns: 3, span: 13, depth: 32, minSpeed: 5 });
  c.reserve(702, 31);
  c.fork('kite', 780, [[822, 30], [863, 30], [908, 18], [930, 18]], 'invincibility');
  c.o.addBridge(930 * T, 18 * T, 16);
  c.island([[946, 18], [969, 18], [1008, 32], [1043, 32]]);
  c.kite(858, 72, [[16, -11], [13, -6], [22, 0]], 8);
  // Il pontile si ferma dove comincia la salita: dentro la roccia aprirebbe una tasca in cui ci si incastra.
  c.deck(889, 910, 55);
  c.loop(1017, 9);
  c.patrol(141, 209, 443, 493, 621, 847, 1039);
  return c.finish([320, 564, 941]);
}

/** Le tre vele. Dal secondo gancio si può rimbalzare fino al faro
 * oppure farsi portare nel passaggio fra il molo e la bassa marea. */
export function act2() {
  const c = new Course('act2', [
    [0, 40], [38, 40], [90, 64], [152, 64], [184, 52], [205, 52], [257, 72], [292, 72], [325, 64],
    [389, 64], [423, 50], [454, 50], [502, 68], [526, 68], [558, 56], [594, 56], [630, 70], [701, 70],
    [734, 61], [772, 61], [806, 72], [870, 72], [927, 49], [966, 49], [999, 64], [1064, 64], [1109, 49],
    [1134, 49], [1164, 57], [1240, 57],
  ], 68);
  c.fork('arc', 33, [[55, 29], [72, 29], [103, 39], [129, 39]]);
  c.crumble(129, 146, 39);
  c.island([[146, 39], [174, 32], [189, 32]]);
  c.inlet(102, true);
  Object.assign(c.o.enemies[0], { phase: 1, vy: -6.8 });
  c.foe('newtron', 637, 69);
  c.o.enemies[1].cloakAlpha = .25;
  c.fork('kite', 196, [[235, 26], [279, 26], [305, 33], [354, 33]], 'bubble');
  c.kite(265, 26, [[8, -6], [15, -4], [14, 2], [9, 5]], 6);
  c.deck(294, 316, 15);
  c.row(298, 15, 6);
  c.inlet(341);
  c.fork('pipe', 440, [[466, 24], [485, 24], [524, 35], [543, 35], [577, 22], [604, 22]], 'special');
  c.kite(517, 68, [[20, -10], [17, -3], [14, -7], [12, -3]]);
  c.deck(542, 579, 48);
  c.kite(587, 56, [[14, -11], [12, -8], [14, 0], [16, 8], [9, 0]]);
  c.island([[648, 45], [672, 45], [710, 32], [747, 32]]);
  c.kite(674, 45, [[15, -13], [9, -7], [12, -1], [11, 1]]);
  c.deck(711, 730, 25);
  c.prize(721, 25, 'shoes');
  c.loop(667, 10);
  c.fork('spring', 758, [[775, 36], [834, 36], [865, 24], [909, 24]]);
  c.o.addBridge(909 * T, 24 * T, 14);
  c.island([[923, 24], [950, 24]]);
  c.pad(930, 24);
  c.plugin('corkscrew', 940, 23.5, { turns: 2, span: 11, depth: 24, minSpeed: 5 });
  c.island([[950, 24], [980, 24], [1016, 36], [1070, 36]], 6);
  c.inlet(1009, true);
  c.fork('kite', 1121, [[1150, 30], [1191, 30]], 'lightning');
  c.landing([379, 437], [509, 565]);
  c.pad(383);
  c.patrol(145, 281, 380, 491, 691, 816, 859, 1055, 1175);
  return c.finish([332, 746, 1116]);
}

/** Bacini d'aria lungo il letto sommerso, a distanza di una nuotata corta. */
function lungs(c: Course, ...xs: number[]) {
  xs.forEach((x, i) => c.o.airBubblers.push({ x: x * T, y: Math.round((c.road(x) - .5) * T), timer: (i * 37) % 105 }));
}

/** La risacca spinge verso riva lungo le salite sommerse. Con l'accelerazione dimezzata dall'acqua,
 * una rampa oltre 1:8 non si risale da fermi: chi ci arriva piano o viene colpito resterebbe sul posto.
 * Si aggiunge dopo `finish`, così non toglie anelli e nemici già distribuiti sulla salita. */
function undertow(c: Course, ...ramps: [number, number][]) {
  for (const [x0, x1] of ramps) {
    const parts = Math.ceil((x1 - x0) / 20), w = (x1 - x0) / parts;
    for (let i = 0; i < parts; i++) {
      const a = x0 + i * w, top = c.road(a + w) - 4, bottom = c.road(a);
      c.current(a + w / 2, (top + bottom) / 2, Math.ceil(w), Math.ceil(bottom - top));
    }
  }
}

/** La ruota delle chiuse. Tre salite in corrente, con atterraggi sempre più stretti.
 * La deviazione subacquea ha bolle e una scorciatoia che torna sull'acquedotto. */
export function ruins() {
  const c = new Course('ruins', [
    [0, 42], [41, 42], [78, 57], [152, 57], [192, 74], [247, 74], [296, 53], [337, 53], [390, 76], [470, 76],
    [497, 68], [520, 68], [550, 55], [610, 55], [664, 79], [710, 79], [750, 65], [782, 65], [825, 48], [849, 48],
    [880, 57], [947, 57], [986, 71], [1016, 71], [1053, 56], [1111, 56], [1130, 49], [1192, 49],
  ], 61);
  c.inlet(86);
  c.fork('jet', 135, [[151, 35], [191, 35], [215, 27], [247, 27], [279, 38], [306, 38]], 'shoes');
  c.lock(162, 35, 20, 1);
  c.pad(187, 35);
  c.current(206, 71, 30, 6);
  c.deck(224, 248, 62);
  c.row(227, 62, 7);
  c.fork('pipe', 330, [[356, 28], [402, 28], [447, 42], [495, 42], [533, 30], [564, 30]], 'special');
  c.current(399, 73, 28, 5);
  c.current(437, 65, 8, 24, 90);
  c.deck(442, 467, 57);
  c.prize(456, 57, 'bubble');
  c.pipe(467, 55, [[9, -5], [4, -9], [10, -5], [9, 0]]);
  c.fork('jet', 596, [[611, 31], [645, 31], [683, 42], [716, 42]]);
  c.crumble(716, 733, 42);
  c.island([[733, 42], [762, 42], [805, 29], [831, 29]]);
  c.current(678, 75, 26, 7);
  c.current(708, 69, 6, 22, 90);
  c.deck(711, 730, 61);
  c.row(715, 61, 6);
  c.inlet(892, true);
  c.fork('arc', 844, [[868, 37], [908, 37], [956, 22], [986, 22]], 'lightning');
  c.fork('jet', 1004, [[1017, 45], [1031, 45], [1077, 23], [1120, 23]], 'invincibility');
  c.loop(1081);
  lungs(c, 182, 214, 242, 365, 393, 428, 463, 505, 643, 673, 703, 749, 776, 967, 991, 1014);
  c.landing([716, 757], [1032, 1065]);
  c.row(754, 65, 5);
  c.patrol(121, 306, 564, 768, 934, 1109);
  const level = c.finish([318, [543, 30], 822]);
  undertow(c, [245, 278], [468, 498], [518, 538], [713, 751], [780, 793], [1014, 1043]);
  return level;
}

/** Le cisterne comunicanti. I sifoni si imboccano in salto. La seconda bocca
 * inverte la direzione e passa dietro l'arco prima di tornare verso il boss. */
export function ruins2() {
  const c = new Course('ruins2', [
    [0, 49], [35, 49], [93, 75], [136, 75], [178, 56], [250, 56], [276, 46], [309, 46], [352, 62], [385, 62],
    [428, 82], [505, 82], [565, 56], [622, 56], [656, 44], [698, 44], [751, 67], [786, 67], [823, 80], [875, 80],
    [929, 56], [1008, 56], [1048, 39], [1088, 39], [1139, 60], [1165, 60], [1204, 49], [1280, 49],
  ], 60);
  c.fork('pipe', 28, [[57, 25], [81, 25], [121, 37], [169, 37], [201, 28], [234, 28]], 'bubble');
  c.current(107, 72, 28, 5);
  c.current(143, 62, 7, 21, 90);
  c.deck(147, 171, 51);
  c.inlet(204);
  c.fork('arc', 301, [[326, 35], [348, 35], [390, 17], [417, 17]]);
  c.lock(396, 17, 14, 2, 2);
  c.crumble(417, 435, 17);
  c.island([[435, 17], [461, 17], [505, 35], [558, 35]]);
  c.prize(444, 17, 'special');
  c.current(443, 78, 27, 6);
  c.current(473, 78, 27, 6);
  c.pipe(497, 77, [[10, -8], [-14, -11], [26, -4], [12, -8], [10, 0]]);
  c.island([[442, 58], [478, 58], [518, 49], [543, 49]]);
  c.row(482, 57, 4);
  c.inlet(578, true);
  c.fork('jet', 683, [[699, 21], [727, 21], [769, 36], [800, 36], [838, 26], [860, 26]], 'shoes');
  c.o.addBridge(860 * T, 26 * T, 22);
  c.island([[882, 26], [936, 26], [952, 20], [970, 20], [1008, 37], [1021, 37]]);
  c.lock(891, 26, 41, 3, 3);
  c.current(750, 62, 27, 6);
  c.current(845, 76, 30, 6);
  c.current(870, 67, 7, 28, 90);
  c.deck(873, 897, 54);
  c.pipe(888, 50, [[0, -15], [11, -12], [10, 0]]);
  c.loop(960, 10);
  c.fork('pipe', 1075, [[1098, 19], [1132, 19], [1181, 33], [1220, 33]], 'lightning');
  c.o.addBridge(1154 * T, 46 * T, 18);
  c.prize(1162, 46, 'invincibility');
  c.current(1148, 53, 8, 14, 90);
  lungs(c, 71, 103, 133, 354, 383, 414, 444, 474, 503, 531, 751, 785, 813, 842, 875, 900);
  c.landing([124, 194]);
  c.row(180, 56, 6);
  c.patrol(246, 364, 615, 938, 995, 1056, 1216);
  const level = c.finish([282, 671, 1066]);
  undertow(c, [128, 139], [147, 171], [503, 557], [874, 921]);
  return level;
}
