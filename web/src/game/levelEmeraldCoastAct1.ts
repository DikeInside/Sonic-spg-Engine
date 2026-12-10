import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import type { EnemyObj, MonitorKind } from './objectTypes';
import { LevelObjects } from './objects';
import type { LevelData, LoopPlacement } from './levelEmeraldCoast';

/**
 * Emerald Coast Act 1 — livello pilota della Milestone 7 (disegno approvato il 10/12/2026).
 *
 * Idea dell'Act: salire e restare in alto. Le strade sono a strati:
 * - la strada alta sulle scogliere (isole e ponti di `EMERALD_ACT1`), dal primo al terzo tempo senza mai scendere: ci
 *   si arriva con una molla in fondo a un piedistallo, che va raggiunto con un salto; è la strada degli acceleratori,
 *   del loop alto e dell'anello gigante;
 * - la spiaggia (`beach`), la strada principale, sorvegliata dal Gabbiadrone; nel terzo tempo scende nella caletta;
 * - nel secondo tempo, sotto la spiaggia, le grotte (pavimento a `grotto`): lente, con anelli e segreti, si esce con
 *   una molla in fondo.
 * Chi sbaglia scende di uno strato e non muore: sotto ogni isola c'è la spiaggia, sotto ogni buco della spiaggia
 * c'è una grotta. Nel quarto tempo le strade si riuniscono in cima alla collina.
 *
 * L'Act racconta un'idea in quattro tempi (`EMERALD_ACT1.beats`):
 * 1. presentazione: partenza, il primo loop in fondo a una conca, il primo Gabbiadrone sulla spiaggia in piano
 *    (sopra di lui passa chi ha preso la molla);
 * 2. sviluppo: i tre strati insieme, mensole che crollano, il loop della strada alta, l'anello gigante per chi
 *    non è mai sceso;
 * 3. svolta: la scogliera si rompe in altalene sopra la caletta, e un Gabbiadrone pattuglia anche la strada alta;
 * 4. chiusura: l'ultimo Gabbiadrone ai piedi della collina (chi è in alto ci passa sopra su un ponte), la lunga
 *    discesa, l'ultimo loop, una conca e un colle con una sporgenza per chi salta, una breve pausa prima del boss.
 * I Gabbiadroni li mette la campagna (`CAMPAIGN_BADNIKS.act1` in campaignBadniks.ts), nei posti pensati qui.
 */

const T = TILE_SIZE;
const BEACH = 42;
const HIGH = 31;

/** Misure del livello, in tile, e posti che usano la campagna e i test. */
export const EMERALD_ACT1 = {
  width: 886,
  height: 64,
  /** Spiaggia: la strada principale (con onde di un tile e avvallamenti). */
  beach: BEACH,
  /** Caletta del terzo tempo, un tile sotto la spiaggia. */
  cove: 43,
  /** Strada alta: il pavimento delle isole più basse (11 tile sopra la spiaggia, una molla gialla ci arriva). */
  high: HIGH,
  /** Sporgenza del cielo con l'anello gigante. */
  sky: 18,
  /** Piedistallo delle molle della spiaggia: 3 tile sopra la sabbia, chi corre ci passa sotto. */
  pedestal: BEACH - 3,
  /**
   * Pavimento delle grotte, 13 tile sotto la spiaggia (una molla gialla riporta su); il soffitto è l'ultima
   * riga della spiaggia (`roof`): 9 tile d'aria, si salta senza sbattere la testa.
   */
  grotto: 55,
  roof: 45,
  /** I quattro tempi: colonne di inizio e fine. */
  beats: [
    { name: 'presentazione', tx0: 0, tx1: 214 },
    { name: 'sviluppo', tx0: 215, tx1: 439 },
    { name: 'svolta', tx0: 440, tx1: 645 },
    { name: 'chiusura', tx0: 646, tx1: 885 },
  ],
  /**
   * Grotte: colonne, il buco da cui si cade, la molla in fondo (contro il muro: chi ci arriva, di corsa o piano, viene
   * lanciato) e la lastra attraversabile dal basso sopra di lei, fino all'ultima colonna.
   */
  grottoes: [
    { tx0: 228, tx1: 300, pit: [232, 235], spring: 299.5, slab: [292, 300] },
    { tx0: 344, tx1: 421, pit: [346, 349], spring: 420.5, slab: [413, 421] },
  ],
  /** Isole della strada alta: [tx0, tx1, riga del pavimento]. Fra un'isola e l'altra varchi da saltare o altalene. */
  islands: [
    [129, 190, HIGH],
    [223, 246, HIGH],
    [252, 275, HIGH - 2],
    [284, 330, HIGH],
    [336, 358, HIGH - 2],
    [367, 392, HIGH - 4],
    [400, 412, HIGH],
    [450, 471, HIGH],
    [475, 496, HIGH],
    [518, 570, HIGH],
    [580, 600, HIGH],
    [612, 648, HIGH],
  ] as readonly (readonly [number, number, number])[],
  /**
   * Ponti della strada alta (sporgenze attraversabili dal basso, a quota `high`): la tengono unita dal primo piedistallo
   * alla collina, anche dove la spiaggia ha il suo segnapunti.
   */
  bridges: [
    [120, 128],
    [191, 222],
    [413, 449],
    [649, 668],
  ] as readonly (readonly [number, number])[],
  /** Molle della spiaggia verso la strada alta, in fondo ai piedistalli (colonna della molla). */
  pedestals: [123, 216, 444] as readonly number[],
  /** Pozze della caletta, coperte da un ponte di tronchi. */
  pools: [
    [466, 473],
    [585, 592],
    [618, 625],
  ] as readonly (readonly [number, number])[],
};

export function buildEmeraldCoastAct1(): LevelData {
  const L = EMERALD_ACT1;
  const W = L.width;
  const H = L.height;
  const B = L.beach;
  const HI = L.high;
  const terrain = new TerrainMap(W, H);
  const objects = new LevelObjects();

  // ---------------------------------------------------------------------------------------------------------
  // Strumenti
  // ---------------------------------------------------------------------------------------------------------

  /** Quota della spiaggia (riga del pavimento) per colonna. */
  const surf: number[] = new Array(W).fill(B);
  const column = (tx: number, top: number, tile: number = TILE.GRASS_FLAT) => {
    if (tx < 0 || tx >= W) return;
    terrain.setTile(tx, top, tile, 'solid');
    for (let ty = top + 1; ty < H; ty++) terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
    surf[tx] = top;
  };
  // Cursore della spiaggia: colonna e quota
  let cx = 0;
  let cy = B;
  const UP14 = [TILE.SLOPE_14_UP_1, TILE.SLOPE_14_UP_2, TILE.SLOPE_14_UP_3, TILE.SLOPE_14_UP_4];
  const DOWN14 = [TILE.SLOPE_14_DOWN_1, TILE.SLOPE_14_DOWN_2, TILE.SLOPE_14_DOWN_3, TILE.SLOPE_14_DOWN_4];
  const flatTo = (tx1: number) => {
    for (; cx <= tx1; cx++) column(cx, cy);
  };
  /** Salita (o discesa) a 14°: un tile di quota ogni 4 colonne. */
  const up14 = (rows: number) => {
    for (let i = 0; i < rows; i++) {
      cy--;
      for (const tile of UP14) column(cx++, cy, tile);
    }
  };
  const down14 = (rows: number) => {
    for (let i = 0; i < rows; i++) {
      for (const tile of DOWN14) column(cx++, cy, tile);
      cy++;
    }
  };
  /** Salita (o discesa) a 26°: un tile di quota ogni 2 colonne. */
  const down26 = (steps: number) => {
    for (let i = 0; i < steps; i++) {
      column(cx++, cy, TILE.SLOPE_26_DOWN_A);
      column(cx++, cy, TILE.SLOPE_26_DOWN_B);
      cy++;
    }
  };
  const up26 = (steps: number) => {
    for (let i = 0; i < steps; i++) {
      cy--;
      column(cx++, cy, TILE.SLOPE_26_UP_A);
      column(cx++, cy, TILE.SLOPE_26_UP_B);
    }
  };
  /** Onda della spiaggia: sale (o scende, con `dir` 1) di un tile a 14°, resta `top` colonne, torna giù. */
  const wave = (top: number, dir: -1 | 1 = -1) => {
    if (dir < 0) up14(1);
    else down14(1);
    flatTo(cx + top - 1);
    if (dir < 0) down14(1);
    else up14(1);
  };

  /** Isola della strada alta: erba in cima, uno strato di terra sotto (lo spessore lascia passare chi salta sotto). */
  const island = (tx0: number, tx1: number, ty: number) => {
    for (let tx = tx0; tx <= tx1; tx++) {
      terrain.setTile(tx, ty, TILE.GRASS_FLAT, 'solid');
      terrain.setTile(tx, ty + 1, TILE.DIRT_FULL, 'solid');
    }
  };
  /** Dosso su un'isola (pavimento `ty`): 4 colonne di salita a 14°, `top` in cima, 4 di discesa; sotto non cambia. */
  const hump = (tx: number, ty: number, top = 5) => {
    const set = (c: number, tile: number) => {
      terrain.setTile(c, ty - 1, tile, 'solid');
      terrain.setTile(c, ty, TILE.DIRT_FULL, 'solid');
    };
    UP14.forEach((tile, i) => set(tx + i, tile));
    for (let i = 0; i < top; i++) set(tx + 4 + i, TILE.GRASS_FLAT);
    DOWN14.forEach((tile, i) => set(tx + 4 + top + i, tile));
  };
  /**
   * Botola: colonne di un'isola attraversabili dal basso, dalla molla della caletta fino alla fine dell'isola. Chi
   * prende la molla da fermo atterra sull'isola, chi la prende di corsa sale in diagonale e atterra sulla successiva.
   */
  const hatch = (tx0: number, tx1: number, ty = HI) => {
    for (let tx = tx0; tx <= tx1; tx++) {
      terrain.setTile(tx, ty, TILE.PLATFORM_GRASS, 'solid');
      terrain.setTile(tx, ty + 1, TILE.EMPTY, 'solid');
    }
  };
  /** Sporgenza attraversabile dal basso (ci si arriva con una molla e ci si atterra sopra). */
  const ledge = (tx0: number, tx1: number, ty = HI) => {
    for (let tx = tx0; tx <= tx1; tx++) terrain.setTile(tx, ty, TILE.PLATFORM_GRASS, 'solid');
  };
  /** Grotta sotto la spiaggia: vuoto dalla riga sotto il soffitto fino al pavimento. */
  const carveGrotto = (tx0: number, tx1: number) => {
    for (let tx = tx0; tx <= tx1; tx++) {
      for (let ty = L.roof + 1; ty < L.grotto; ty++) terrain.setTile(tx, ty, TILE.EMPTY, 'solid');
      terrain.setTile(tx, L.grotto, TILE.GRASS_FLAT, 'solid');
    }
  };
  /** Buco nella spiaggia: si cade nella grotta. */
  const pit = (tx0: number, tx1: number) => {
    for (let tx = tx0; tx <= tx1; tx++) for (let ty = surf[tx]; ty <= L.roof; ty++) terrain.setTile(tx, ty, TILE.EMPTY, 'solid');
  };
  /** Lastra: la spiaggia diventa attraversabile dal basso, così la molla della grotta riporta su. */
  const slab = (tx0: number, tx1: number) => {
    for (let tx = tx0; tx <= tx1; tx++) {
      for (let ty = surf[tx]; ty <= L.roof; ty++) terrain.setTile(tx, ty, TILE.EMPTY, 'solid');
      terrain.setTile(tx, surf[tx], TILE.PLATFORM_GRASS, 'solid');
    }
  };
  /** Pozza nella caletta (fondo 4 tile più giù), coperta da un ponte di tronchi. */
  const pool = (tx0: number, tx1: number) => {
    const top = surf[tx0];
    for (let tx = tx0; tx <= tx1; tx++) {
      for (let ty = top; ty < top + 4; ty++) terrain.setTile(tx, ty, TILE.EMPTY, 'solid');
      terrain.setTile(tx, top + 4, TILE.GRASS_FLAT, 'solid');
    }
    objects.addBridge(tx0 * T, top * T, tx1 - tx0 + 1);
  };

  /** Pavimento della spiaggia (o della caletta, della collina) alla colonna, in px. */
  const fl = (tx: number) => surf[Math.floor(tx)] * T;
  const enemy = (kind: EnemyObj['kind'], x: number, y: number, vx = 0, patrolRange = 0, extra: Partial<EnemyObj> = {}) => {
    objects.enemies.push({ x, y, startX: x, startY: y, vx, patrolRange, kind, alive: true, phase: 0, ...extra });
  };
  /** Nemici a terra o in volo, sopra il pavimento `fy` (px). */
  const motobug = (tx: number, fy: number, patrol = 48) => enemy('motobug', tx * T, fy - 14, -0.9, patrol);
  const crabmeat = (tx: number, fy: number, patrol = 36) => enemy('crabmeat', tx * T, fy - 15, -0.65, patrol);
  const buzzbomber = (tx: number, fy: number) => enemy('buzzbomber', tx * T, fy - 96, -1.1, 48);
  /** La scimmia sta in alto sulla palma: nella parte bassa della sua corsa passa ancora sopra un eroe in piedi. */
  const coconuts = (tx: number, fy: number) => {
    objects.scenery.push({ x: tx * T, y: fy, kind: 'palm' });
    enemy('coconuts', tx * T, fy - 100, 0, 26, { vy: 0.75 });
  };
  const newtron = (tx: number, fy: number) => enemy('newtron', tx * T, fy - 19, 0, 0, { cloakAlpha: 0.25 });
  const chopper = (tx: number, poolFloorY: number, jump: number, phase = 0) =>
    enemy('chopper', tx * T, poolFloorY - 16, 0, 0, { vy: -jump, phase });
  const monitor = (tx: number, fy: number, kind: MonitorKind) => objects.monitors.push({ x: tx * T, y: fy, kind, broken: false });
  const spring = (tx: number, fy: number) => objects.springs.push({ x: tx * T, y: fy, dir: 'up', color: 'yellow', animTimer: 0 });
  /**
   * Molla della spiaggia in fondo a un piedistallo (8 colonne, 3 tile sopra la sabbia) sotto un ponte della strada alta:
   * chi tiene destra ci passa sotto; chi vuole salire ci salta sopra, anche di corsa, e corre fino alla molla.
   */
  const pedestalSpring = (tx: number) => {
    ledge(tx - 6, tx + 1, L.pedestal);
    spring(tx, L.pedestal * T);
    objects.addRingLine(tx * T, L.pedestal * T - 48, 3, 0, -32);
  };
  const checkpoint = (tx: number, fy: number) => objects.checkpoints.push({ x: tx * T, y: fy, activated: false });
  const dashPad = (tx: number, fy: number) => objects.dashPads.push({ x: tx * T, y: fy, dir: 1, cooldown: 0 });
  /** Anelli in fila su un pavimento piano `fy`. */
  const rings = (tx: number, fy: number, count: number, lift = 24, dx = 22) => objects.addRingLine(tx * T, fy - lift, count, dx, 0);
  /** Anelli in fila che seguono il pavimento della spiaggia (onde, salite, discese). */
  const ground = (tx: number, count: number, lift = 24, dx = 22) => {
    for (let i = 0; i < count; i++) {
      const x = tx * T + i * dx;
      objects.addRing(x, fl(x / T) - lift);
    }
  };
  /** Arco di anelli sopra un salto: da tx0 (pavimento fy0) a tx1 (pavimento fy1), alto `rise` px. */
  const ringArc = (tx0: number, fy0: number, tx1: number, fy1: number, rise: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const k = count === 1 ? 0.5 : i / (count - 1);
      objects.addRing((tx0 + (tx1 - tx0) * k) * T, fy0 + (fy1 - fy0) * k - 24 - Math.sin(Math.PI * k) * rise);
    }
  };
  const prop = (tx: number, fy: number, kind: 'palm' | 'sunflower_ghz' | 'purple_flower' | 'waterfall') =>
    objects.scenery.push({ x: tx * T, y: fy, kind });
  /** Altalena con la piattaforma, nel punto più basso, all'altezza del pavimento `fy`. */
  const swing = (tx: number, fy: number, phase: number, links = 5) =>
    objects.addSwingingPlatform(tx * T, fy - links * 16 + 8, links, 1.0, 0.032, phase);

  // ---------------------------------------------------------------------------------------------------------
  // Spiaggia: il profilo da sinistra a destra. Le onde stanno lontane dai Gabbiadroni (che vogliono 5 tile piani
  // per parte) e, sotto le isole basse, scendono invece di salire: chi salta da sotto non sbatte la testa.
  // ---------------------------------------------------------------------------------------------------------
  cy = B - 2;
  flatTo(21); // partenza, su un promontorio
  down26(2);
  flatTo(33);
  down26(4); // discesa nella conca (quota 46)
  flatTo(71); // il primo loop è in fondo alla conca: ci si entra con la velocità della discesa
  up26(4); // risalita
  flatTo(99);
  up14(2); // un dosso
  flatTo(109);
  down14(2);
  flatTo(125); // il piedistallo della prima molla (sopra la discesa e la spiaggia, 117-124)
  down26(2); // sotto le scogliere la spiaggia scende in due avvallamenti
  flatTo(140);
  up26(2);
  flatTo(145);
  wave(3, 1);
  flatTo(181); // presentazione del Gabbiadrone, in piano
  down26(2);
  flatTo(195);
  up26(2);
  flatTo(246); // il buco della prima grotta
  wave(4); // onda sotto il varco fra le isole (la seconda è più alta)
  flatTo(275); // Gabbiadrone della spiaggia (tx 268)
  wave(3, 1); // avvallamento sotto le mensole che crollano
  flatTo(301); // la lastra della prima grotta
  down14(3); // fra le due grotte, sotto il loop della strada alta
  flatTo(318);
  up14(3);
  flatTo(355); // segnapunti e buco della seconda grotta
  wave(2);
  flatTo(392); // Gabbiadrone della spiaggia (tx 386): chi cade dalla strada alta atterra prima di incontrarlo
  wave(8, 1);
  flatTo(425); // la lastra della seconda grotta
  wave(4, 1); // un avvallamento: un dosso lancerebbe chi corre forte sopra il piedistallo
  flatTo(447); // il piedistallo della molla della svolta
  down26(1); // caletta (quota 43)
  flatTo(475); // la prima pozza
  wave(8);
  flatTo(520);
  wave(6);
  flatTo(561); // Gabbiadrone della caletta (tx 548)
  wave(4);
  flatTo(601); // la seconda pozza
  wave(4);
  flatTo(640); // la terza pozza
  up26(1);
  flatTo(659); // l'ultimo Gabbiadrone (tx 650), ai piedi della collina
  up26(11); // la collina dove tutti si riuniscono
  flatTo(697);
  down26(11); // lunga discesa, sempre a terra
  flatTo(767); // ultimo loop
  down26(2); // una conca e un colle prima del boss
  flatTo(775);
  up26(3);
  flatTo(797);
  down26(1);
  flatTo(813);
  wave(6);
  flatTo(W - 1); // pausa e arena del boss

  const B_Y = B * T;
  const HI_Y = HI * T;
  const G_Y = L.grotto * T;

  for (const [tx0, tx1, ty] of L.islands) island(tx0, tx1, ty);
  for (const [tx0, tx1] of L.bridges) ledge(tx0, tx1);
  for (const tx of L.pedestals) pedestalSpring(tx);

  // ---------------------------------------------------------------------------------------------------------
  // 1. PRESENTAZIONE (tx 0..214)
  // ---------------------------------------------------------------------------------------------------------
  prop(5, fl(5), 'palm');
  prop(9, fl(9), 'sunflower_ghz');
  rings(10, fl(10), 5);
  prop(26, fl(26), 'purple_flower');
  objects.rocks.push({ x: 28 * T, y: fl(28) });
  monitor(32, fl(32), 'ring');
  // La conca: il primo nemico si vede da lontano, in basso; chi scende rotolando lo travolge
  rings(43, fl(43), 5);
  motobug(45, fl(45));
  prop(42, fl(42), 'sunflower_ghz');
  // Primo loop, in fondo alla conca, senza acceleratori
  objects.addRingArc(62 * T, fl(62) - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);
  // Dopo il loop, in piano e ben visibili, un Crabmeat e la scimmia sulla palma
  crabmeat(83, fl(83));
  coconuts(90, fl(90));
  prop(97, fl(97), 'palm');
  ground(100, 6);
  prop(112, fl(112), 'sunflower_ghz');
  // La molla per la scogliera (tx 123) è in fondo a un piedistallo: chi corre resta sulla spiaggia e incontra il
  // Gabbiadrone. Strada alta: la scogliera passa sopra il primo Gabbiadrone (campagna: x 163) e ha un acceleratore
  rings(137, HI_Y, 4);
  monitor(144, HI_Y, 'lightning');
  hump(155, HI);
  rings(158, HI_Y - 16, 5);
  dashPad(171, HI_Y);
  objects.checkpoints.push({ x: 177 * T, y: HI_Y, activated: false });
  rings(180, HI_Y, 4);
  // Il Buzz Bomber dopo l'acceleratore, lontano da dove si atterra dalla molla
  buzzbomber(184, HI_Y);
  prop(188, HI_Y, 'palm');
  // La spiaggia: chi la segue passa sotto il Gabbiadrone in piano
  ground(131, 5);
  crabmeat(136, fl(136));
  prop(146, fl(146), 'purple_flower');
  ground(172, 4);
  ground(187, 4);
  // In fondo all'avvallamento un Newtron: si vede scendendo, e qui non cade nessuno dall'alto (sopra c'è il ponte)
  newtron(193, fl(193));
  // Dalla scogliera un ponte porta alla strada alta dello sviluppo; sotto, la spiaggia arriva al primo segnapunti
  rings(195, HI_Y, 6, 24, 32);
  prop(200, fl(200), 'sunflower_ghz');
  checkpoint(209, fl(209));
  prop(206, fl(206), 'palm');

  // ---------------------------------------------------------------------------------------------------------
  // 2. SVILUPPO (tx 215..439): strada alta, spiaggia, grotte
  // ---------------------------------------------------------------------------------------------------------
  // Strada alta (sotto il ponte, la molla sul piedistallo a tx 216)
  rings(225, HI_Y, 4);
  hump(229, HI);
  ringArc(246, HI_Y, 252, HI_Y - 32, 56, 5);
  monitor(262, HI_Y - 32, 'flame');
  coconuts(270, HI_Y - 32);
  // Mensole che crollano: chi resta fermo cade sulla spiaggia
  objects.addCollapsingLedge(278 * T, HI_Y, 64);
  objects.addCollapsingLedge(282 * T, HI_Y, 64);
  rings(277, HI_Y, 4, 32);
  // Il loop della strada alta
  dashPad(290, HI_Y);
  objects.addRingArc(307 * T, HI_Y - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);
  ringArc(330, HI_Y, 336, HI_Y - 32, 56, 5);
  // La strada alta ha il suo segnapunti, all'uscita del loop alto: chi ci resta passa sopra quello della spiaggia
  // (tx 338)
  objects.checkpoints.push({ x: 325 * T, y: HI_Y, activated: false });
  hump(346, HI - 2);
  rings(347, HI_Y - 48, 6);
  monitor(352, HI_Y - 48, 'ring');
  ringArc(358, HI_Y - 32, 367, HI_Y - 64, 48, 5);
  buzzbomber(378, HI_Y - 64);
  rings(370, HI_Y - 64, 5);
  // L'anello gigante resta a chi non è mai sceso: dalla strada alta una molla gialla porta sulla sporgenza
  // del cielo, che dalla spiaggia non si raggiunge
  spring(389, HI_Y - 64);
  ledge(388, 420, L.sky);
  objects.giantRings.push({ x: 395 * T, y: L.sky * T - 34, collected: false, flashTimer: 0 });
  rings(390, L.sky * T, 3);
  rings(402, HI_Y, 5);
  // Un ponte porta la strada alta fino alla svolta
  rings(416, HI_Y, 8, 24, 32);

  // Spiaggia
  ground(222, 4);
  // Primo buco: gli anelli in arco dicono di saltare
  ringArc(230, B_Y, 237, B_Y, 48, 5);
  ground(240, 6);
  prop(250, fl(250), 'palm');
  // Gabbiadrone della spiaggia (campagna: x 268), poi la lastra da cui esce chi è caduto nella grotta
  ground(279, 3);
  ground(287, 4);
  prop(302, fl(302), 'sunflower_ghz');
  ground(305, 5, 24, 20);
  motobug(316, fl(316));
  ground(322, 6, 24, 20);
  checkpoint(338, fl(338));
  ringArc(344, B_Y, 351, B_Y, 48, 5);
  ground(356, 5);
  // Gabbiadrone della spiaggia (campagna: x 386)
  prop(382, fl(382), 'palm');
  ground(398, 5);
  monitor(410, fl(410), 'shoes');
  ground(415, 4);
  prop(424, fl(424), 'purple_flower');
  ground(427, 4);

  // Grotte: lente, con anelli, un monitor e una molla in fondo per risalire
  for (const g of L.grottoes) carveGrotto(g.tx0, g.tx1);
  for (const g of L.grottoes) {
    pit(g.pit[0], g.pit[1]);
    slab(g.slab[0], g.slab[1]);
    spring(g.spring, G_Y);
    objects.addRingLine(g.spring * T, G_Y - 72, 4, 0, -40);
  }
  // Grotta 1: anelli, un Motobug, un muro che si rompe rotolando, con dietro un monitor di invincibilità e le spine
  rings(238, G_Y, 6);
  motobug(248, G_Y);
  rings(254, G_Y, 6, 40);
  crabmeat(262, G_Y);
  monitor(268, G_Y, 'ring');
  objects.breakableWalls.push({ x: 276 * T, y: G_Y, broken: false });
  monitor(281, G_Y, 'invincibility');
  objects.spikes.push({ x: 285 * T, y: G_Y });
  rings(290, G_Y, 4);
  // Grotta 2: spine, i respingenti, un altro monitor
  rings(352, G_Y, 5);
  objects.spikes.push({ x: 360 * T, y: G_Y });
  motobug(368, G_Y);
  rings(376, G_Y, 6);
  crabmeat(388, G_Y);
  objects.addBumper(396 * T, G_Y - 56);
  objects.addBumper(401 * T, G_Y - 80);
  monitor(406, G_Y, 'ring');
  rings(410, G_Y, 4, 40);

  // ---------------------------------------------------------------------------------------------------------
  // 3. SVOLTA (tx 440..645): la scogliera si rompe in altalene sopra la caletta
  // ---------------------------------------------------------------------------------------------------------
  checkpoint(440, fl(440));
  // Strada alta: arriva dal ponte dello sviluppo, o dalla molla sul piedistallo (tx 444)
  objects.checkpoints.push({ x: 453 * T, y: HI_Y, activated: false });
  rings(457, HI_Y, 4);
  rings(464, HI_Y, 4);
  ringArc(471, HI_Y, 476, HI_Y, 40, 4);
  // Il Gabbiadrone della strada alta (campagna: x 490): sull'isola ferma, prima delle altalene
  rings(478, HI_Y, 4);
  prop(482, HI_Y, 'palm');
  swing(507, HI_Y, 0.4);
  swing(514, HI_Y, 2.2);
  ringArc(497, HI_Y, 517, HI_Y, 64, 7);
  // L'isola lunga copre il Gabbiadrone della caletta (campagna: x 548): chi cade dalle altalene atterra lontano da lui
  rings(521, HI_Y, 4);
  rings(534, HI_Y, 6, 24, 32);
  monitor(555, HI_Y, 'bubble');
  rings(560, HI_Y, 4);
  objects.addCollapsingLedge(573 * T, HI_Y, 64);
  objects.addCollapsingLedge(577 * T, HI_Y, 64);
  rings(582, HI_Y, 5);
  swing(606, HI_Y, 1.0);
  monitor(617, HI_Y, 'shoes');
  hump(619, HI);
  rings(622, HI_Y - 16, 5);
  // Le due strade della svolta non si incontrano: segnapunti per ciascuna. Sulle scogliere uno per chi arriva dal ponte
  // (tx 453; chi sale dalla molla del piedistallo di solito lo sorvola) e uno dopo l'acceleratore (tx 645), dove passano a
  // terra tutti quelli che stanno in alto; nella caletta uno prima della prima molla (tx 482) e uno alla fine.
  // L'acceleratore è il premio di chi è rimasto in alto
  dashPad(638, HI_Y);
  objects.checkpoints.push({ x: 645 * T, y: HI_Y, activated: false });
  rings(641, HI_Y, 4, 24, 32);
  // Le cascate scendono da sotto le isole fino alla caletta
  for (const tx of [456, 486, 524, 562, 592, 630]) prop(tx, (HI + 2) * T, 'waterfall');

  // Caletta: lenta ma sicura, con tre molle per risalire
  ground(452, 4);
  for (const [tx0, tx1] of L.pools) pool(tx0, tx1);
  // Il Chopper sta nella prima pozza: chi cade dal varco 472-474 la supera. Vicino alle altre due atterra chi cade dalle
  // mensole e dall'ultima altalena, e lì un pesce che salta non si vedrebbe arrivare
  chopper(469, fl(469) + 4 * T, 6.2, 1.5);
  ringArc(466, fl(466), 473, fl(473), 32, 4);
  checkpoint(482, fl(482));
  crabmeat(494, fl(494));
  spring(519, fl(519));
  hatch(518, 532);
  ground(508, 4);
  ground(523, 5);
  // Gabbiadrone della caletta (campagna: x 548)
  spring(558, fl(558));
  hatch(556, 570);
  monitor(567, fl(567), 'ring');
  ground(575, 4);
  ringArc(585, fl(585), 592, fl(592), 32, 4);
  spring(582, fl(582));
  hatch(580, 600);
  ground(604, 5);
  ringArc(618, fl(618), 625, fl(625), 32, 4);
  ground(628, 3);
  // Chi cade dalle ultime isole finisce la svolta qui sotto: anche la caletta ha il suo segnapunti finale, prima del
  // monitor (chi lo rompe rimbalza in avanti)
  checkpoint(632, fl(632));
  monitor(637, fl(637), 'ring');

  // ---------------------------------------------------------------------------------------------------------
  // 4. CHIUSURA (tx 646..885): l'ultimo Gabbiadrone, la collina, la lunga discesa, l'ultimo loop, il boss
  // ---------------------------------------------------------------------------------------------------------
  // L'ultimo Gabbiadrone (campagna: x 650) è sulla spiaggia ai piedi della collina; chi è in alto prosegue su un ponte
  // e gli passa sopra
  rings(651, HI_Y, 6, 24, 32);
  ground(662, 6, 32, 30);
  // Il Buzz Bomber vola sopra la cima della collina, più in alto di chi arriva dal ponte
  buzzbomber(678, fl(678));
  // In cima alla collina le strade sono una sola: il segnapunti (chi salta dalla fine del ponte a piena velocità lo
  // sorvola: il prossimo è all'uscita dell'ultimo loop), poi l'acceleratore della discesa (niente monitor sulla cresta:
  // chi lo salta in velocità vola sopra la discesa)
  prop(684, fl(684), 'palm');
  rings(686, fl(686), 3);
  checkpoint(691, fl(691));
  dashPad(695, fl(695));
  objects.addRingLine(700 * T, fl(700) - 24, 9, 32, 16);
  objects.addRingArc(748 * T, fl(748) - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);
  prop(732, fl(732), 'palm');
  // L'ultimo segnapunti è all'uscita del loop: ci passano tutti, a terra
  checkpoint(762, fl(762));
  // Una conca e un colle: sul colle un Crabmeat e, per chi salta, una sporgenza con anelli e un monitor
  ringArc(768, fl(768), 781, fl(781), 40, 7);
  crabmeat(785, fl(785));
  ledge(788, 804, 37);
  rings(789, 37 * T, 6, 24, 32);
  monitor(802, 37 * T, 'ring');
  ground(806, 6);
  ground(816, 6);
  // Pausa: un Motobug, due monitor e anelli prima del boss
  motobug(832, fl(832));
  monitor(838, fl(838), 'ring');
  monitor(842, fl(842), 'lightning');
  objects.addRingArc(846 * T, fl(846) - 40, 40, -Math.PI * 0.9, -Math.PI * 0.1, 7);
  prop(850, fl(850), 'palm');

  // Arena del boss: una schermata (424 px)
  const homeX = 866 * T;
  const arenaMinX = homeX - 212;
  const arenaMaxX = arenaMinX + 424;
  objects.boss = {
    name: 'EGGMOBILE WRECKER',
    kind: 'eggmobile',
    x: homeX + 48,
    y: B_Y - 200,
    homeX,
    homeY: B_Y - 118,
    arenaMinX,
    arenaMaxX,
    triggerX: arenaMinX + 56,
    hp: 6,
    maxHp: 6,
    spikeCount: 0,
    spikeOrbitAngle: 0,
    chainLinks: 4,
    ballAngle: 0,
    ballX: homeX + 64,
    ballY: B_Y - 34,
    facing: -1,
    enraged: false,
    phase: 0,
    state: 'sleeping',
    hurtTimer: 0,
    attackTimer: 0,
    diveTimer: 0,
    defeatTimer: 0,
    dropSignpostOnDefeat: true,
  };
  objects.signpost = {
    x: homeX + 48,
    y: B_Y - 200,
    groundY: B_Y,
    vy: 0,
    falling: false,
    hidden: true,
    triggered: false,
    spinTimer: 0,
  };

  // Loop: uno in fondo alla conca, uno sulla strada alta, uno dopo la discesa
  const loops: LoopPlacement[] = [
    { centerTx: 62, bottomFloorTy: 46, radiusTiles: 8 },
    { centerTx: 307, bottomFloorTy: HI, radiusTiles: 8 },
    { centerTx: 748, bottomFloorTy: B, radiusTiles: 8 },
  ];
  for (const l of loops) terrain.stampLoop(l.centerTx, l.bottomFloorTy, l.radiusTiles);
  // Segnapunti da sinistra a destra (alcune strade hanno il loro)
  objects.checkpoints.sort((a, b) => a.x - b.x);

  return {
    name: 'EMERALD COAST ACT 1',
    zoneName: 'EMERALD COAST',
    actNumber: 1,
    theme: 'morning',
    terrain,
    objects,
    loops,
    spawnX: 64,
    spawnY: (B - 2) * T - 22,
  };

}
