import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import { campaignBadnikConfig } from './campaignBadniks';
import type { LevelData, LoopPlacement } from './levelEmeraldCoast';
import type { EnemyObj, MonitorKind } from './objectTypes';
import { LevelObjects } from './objects';
import { kiteRouteConfig } from './zoneGimmicks';

/**
 * Il nuovo pilota di Emerald Coast, rifatto un pezzo alla volta (Milestone 7, dopo lo studio dei riferimenti in
 * `docs/RIFERIMENTI_LEVEL_DESIGN.md`). Finché non è finito non entra nella campagna: si gioca dall'editor, menu
 * TEMPLATE → LIVELLI DI PROVA, e si vede sulla pagina della mappa.
 *
 * Pezzo 1, «il bivio del vento» (presentazione). La costa è alta e piena: tre strade una sopra l'altra, 20 tile
 * l'una dall'altra, così chi è su una non vede le altre:
 * - ALTA (riga 28): le cime delle torri di roccia, unite dagli aquiloni;
 * - MEDIA (riga 48): la mensola della scogliera, in galleria sotto le torri; attraversa la baia su ponti di assi che
 *   crollano;
 * - BASSA (riga 68): la spiaggia, in galleria sotto la mensola; attraversa la baia su un ponte di tronchi sopra il mare.
 * Si parte in cima al promontorio (alla quota della strada alta), si scende al primo loop, si incontra il Gabbiadrone
 * dove sbagliare non costa; poi il bivio, in due tempi: la finestra è larga abbastanza che anche di corsa chi non salta
 * cade sulla spiaggia; dopo la finestra l'aquilone porta in alto chi lo tocca, chi lo salta resta sulla mensola. Le tre
 * strade passano la baia ognuna a modo suo e finiscono nella valle: dall'alto e dalla mensola ci si arriva di corsa,
 * dalla spiaggia si esce dal pozzo con la molla.
 * I due monitor stanno fuori dalla linea della corsa (premi per chi si lascia dall'aquilone al momento giusto e per chi
 * cade dalla finestra e si volta), e nessun nemico sta dove si atterra da un aquilone, da una molla o da un loop.
 * Nessuna roccia sospesa nel vuoto: sotto le torri e la mensola c'è la parete di fondo, sotto il faraglione l'arco.
 */

const T = TILE_SIZE;
const W = 374;
const H = 88;
const ALTA = 28;
const MEDIA = 48;
const BASSA = 68;
const VALLE = 58;
const SEA = 72;
const SEABED = 82;
/** Ultima riga di roccia delle torri (sotto, la galleria della strada media fino alla riga 47). */
const TOWER_BOTTOM = 33;
/** Ultima riga di roccia della mensola (sotto, la galleria della spiaggia fino alla riga 67). */
const SHELF_BOTTOM = 53;
/** Ultima riga di roccia del faraglione nella baia (sotto, l'arco fino al fondale). */
const STACK_BOTTOM = 57;

/** Una rotta d'aquilone: palo (colonna e riga del pavimento) e tratti in tile, ognuno dal punto prima. */
export interface PilotKite {
  tx: number;
  floor: number;
  route: readonly (readonly [number, number])[];
  speed: number;
}

/** Misure del pezzo, in tile, e posti che usano i test. */
export const COAST_PILOT = {
  width: W,
  height: H,
  alta: ALTA,
  media: MEDIA,
  bassa: BASSA,
  valle: VALLE,
  sea: SEA,
  seabed: SEABED,
  /** Il promontorio di partenza (alla quota della strada alta) e la discesa alla mensola. */
  start: [0, 17] as readonly [number, number],
  descent: [18, 53] as readonly [number, number],
  loop: { centerTx: 70, bottomFloorTy: MEDIA, radiusTiles: 8 } as LoopPlacement,
  /** La finestra: dalla mensola si cade sulla spiaggia, se non si salta (13 tile: anche a 10 px per frame). */
  window: [131, 143] as readonly [number, number],
  /** Le torri della strada alta. */
  towers: [
    [178, 222],
    [255, 304],
  ] as readonly (readonly [number, number])[],
  /** La mensola della strada media (prima e dopo la baia). */
  shelves: [
    [144, 222],
    [255, 316],
  ] as readonly (readonly [number, number])[],
  /** La spiaggia, dalla finestra al pozzo compreso. */
  beach: [131, 323] as readonly [number, number],
  /** La baia: il mare tra la prima e la seconda torre. */
  bay: [223, 254] as readonly [number, number],
  /** Ponti di assi che crollano sulla mensola, nella baia: [tx0, tx1]. */
  plankBridges: [
    [223, 238],
    [245, 254],
  ] as readonly (readonly [number, number])[],
  /**
   * Il ponte di tronchi della spiaggia, sopra il mare (24 tronchi, il massimo del formato); dopo c'è la riva. Sotto, il
   * fondale e tre gradini fino a filo dell'acqua.
   */
  logBridge: [223, 246] as readonly [number, number],
  /** Il faraglione in mezzo alla baia (cima alla riga della mensola). */
  stack: [239, 244] as readonly [number, number],
  /**
   * Dossi (-1) e conche (1) di una riga a 14°, sopra le strade: [prima colonna, riga del pavimento, verso, colonne in
   * cima o in fondo]. Occupano 8 colonne più quelle in cima.
   */
  waves: [
    [194, ALTA, -1, 6],
    [264, ALTA, 1, 8],
    [186, MEDIA, 1, 8],
    [271, MEDIA, -1, 8],
    [151, BASSA, 1, 8],
    [263, BASSA, -1, 6],
  ] as readonly (readonly [number, number, -1 | 1, number])[],
  /** Il varco nella seconda torre: chi ci arriva piano (dopo un colpo, o fermo) cade sulla mensola. */
  towerGap: [282, 285] as readonly [number, number],
  /** I due monitor, fuori dalla linea della corsa (colonne). */
  monitors: { flame: 182, bubble: 136 },
  /** Il pozzo in fondo alla spiaggia: si esce con la molla, contro la parete della valle (chi tiene a destra la tocca). */
  pit: [317, 323] as readonly [number, number],
  spring: 322,
  /** La valle, dove le tre strade si riuniscono. */
  valley: [324, W - 1] as readonly [number, number],
  checkpoint: 332,
  signpost: 362,
  kites: [
    // 1: dalla mensola, dopo la finestra, alla prima torre; chi si lascia ricade sulla mensola
    { tx: 168, floor: MEDIA, route: [[1, -6], [1, -6], [2, -6], [4, -6], [6, 0], [6, 0]], speed: 8 },
    // 2: dalla prima torre alla seconda, sopra la baia; chi si lascia ricade sui ponti o in mare
    { tx: 216, floor: ALTA, route: [[3, -3], [8, -1], [10, 0], [10, 2], [6, 1], [6, 0]], speed: 8 },
  ] as readonly PilotKite[],
};

export function buildCoastPilot(): LevelData {
  const P = COAST_PILOT;
  const terrain = new TerrainMap(W, H);
  const objects = new LevelObjects();

  // ---------------------------------------------------------------------------------------------------------
  // Strumenti del terreno
  // ---------------------------------------------------------------------------------------------------------

  /** Una colonna: il tile in cima e terra piena sotto, fino alla riga `bottom`. */
  const column = (tx: number, top: number, tile: number = TILE.GRASS_FLAT, bottom = H - 1) => {
    terrain.setTile(tx, top, tile, 'solid');
    for (let ty = top + 1; ty <= bottom; ty++) terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
  };
  /** Roccia piena dalla riga `top` alla `bottom`, dalla colonna tx0 alla tx1. */
  const block = (tx0: number, tx1: number, top: number, bottom = H - 1) => {
    for (let tx = tx0; tx <= tx1; tx++) column(tx, top, TILE.GRASS_FLAT, bottom);
  };
  const backWall = (tx0: number, ty0: number, tx1: number, ty1: number) =>
    objects.addBackWall(tx0 * T, ty0 * T, (tx1 - tx0 + 1) * T, (ty1 - ty0 + 1) * T);
  const DOWN14 = [TILE.SLOPE_14_DOWN_1, TILE.SLOPE_14_DOWN_2, TILE.SLOPE_14_DOWN_3, TILE.SLOPE_14_DOWN_4];

  /** La discesa dal promontorio alla mensola: 14°, 26°, 45°, 26°, venti righe in 36 colonne. */
  let cx = P.descent[0];
  let cy = ALTA;
  const put = (tile: number) => column(cx++, cy, tile);
  for (let i = 0; i < 2; i++, cy++) for (const t of DOWN14) put(t);
  for (let i = 0; i < 6; i++, cy++) {
    put(TILE.SLOPE_26_DOWN_A);
    put(TILE.SLOPE_26_DOWN_B);
  }
  for (let i = 0; i < 8; i++, cy++) put(TILE.SLOPE_45_DOWN);
  for (let i = 0; i < 4; i++, cy++) {
    put(TILE.SLOPE_26_DOWN_A);
    put(TILE.SLOPE_26_DOWN_B);
  }

  // Il promontorio e la mensola fino alla finestra: roccia piena fino in fondo
  block(P.start[0], P.start[1], ALTA);
  block(P.descent[1] + 1, P.window[0] - 1, MEDIA);
  // La spiaggia dalla finestra al pozzo, piena fino in fondo (nella baia c'è il mare)
  block(P.window[0], P.bay[0] - 1, BASSA);
  block(P.logBridge[1] + 1, P.pit[1], BASSA);
  // Le torri e la mensola, con la parete di fondo sotto (le gallerie della strada media e della spiaggia). Il varco
  // della seconda torre scende libero fino alla mensola.
  const [g0, g1] = P.towerGap;
  for (const [a, b] of P.towers) {
    block(a, b, ALTA, TOWER_BOTTOM);
    if (g0 > a && g1 < b) {
      backWall(a, TOWER_BOTTOM + 1, g0 - 1, MEDIA - 1);
      backWall(g1 + 1, TOWER_BOTTOM + 1, b, MEDIA - 1);
    } else backWall(a, TOWER_BOTTOM + 1, b, MEDIA - 1);
  }
  for (const [a, b] of P.shelves) {
    block(a, b, MEDIA, SHELF_BOTTOM);
    backWall(a, SHELF_BOTTOM + 1, b, BASSA - 1);
  }
  // La baia: il fondale, il faraglione con l'arco, i gradini che risalgono alla riva sotto il ponte di tronchi.
  // L'ultimo gradino è a filo dell'acqua: il salto non parte mai da sott'acqua.
  const [b0] = P.bay;
  const [l0, l1] = P.logBridge;
  block(l0, l1 - 6, SEABED);
  for (let i = 0; i < 3; i++) block(l1 - 5 + 2 * i, l1 - 4 + 2 * i, SEABED - 2 - 4 * i);
  block(P.stack[0], P.stack[1], MEDIA, STACK_BOTTOM);
  backWall(P.stack[0], STACK_BOTTOM + 1, P.stack[1], SEABED - 1);
  // La valle
  block(P.valley[0], P.valley[1], VALLE);

  // Dossi e conche: l'onda riscrive le colonne (pendenza a 14°, cima o fondo piano, pendenza al contrario)
  const UP14 = [TILE.SLOPE_14_UP_1, TILE.SLOPE_14_UP_2, TILE.SLOPE_14_UP_3, TILE.SLOPE_14_UP_4];
  for (const [tx, floor, dir, top] of P.waves) {
    const bottom = floor === ALTA ? TOWER_BOTTOM : floor === MEDIA ? SHELF_BOTTOM : H - 1;
    let x = tx;
    const at = (row: number, tile: number) => {
      for (let ty = row - 2; ty < row; ty++) terrain.setTile(x, ty, TILE.EMPTY, 'solid');
      column(x++, row, tile, bottom);
    };
    const low = floor + Math.max(0, dir);
    const high = floor + Math.min(0, dir);
    for (const t of dir < 0 ? UP14 : DOWN14) at(high, t);
    for (let i = 0; i < top; i++) at(dir < 0 ? high : low, TILE.GRASS_FLAT);
    for (const t of dir < 0 ? DOWN14 : UP14) at(high, t);
  }
  for (let tx = g0; tx <= g1; tx++) {
    for (let ty = ALTA; ty <= TOWER_BOTTOM; ty++) terrain.setTile(tx, ty, TILE.EMPTY, 'solid');
  }

  // ---------------------------------------------------------------------------------------------------------
  // Oggetti
  // ---------------------------------------------------------------------------------------------------------

  const enemy = (kind: EnemyObj['kind'], x: number, y: number, vx = 0, patrolRange = 0, extra: Partial<EnemyObj> = {}) => {
    objects.enemies.push({ x, y, startX: x, startY: y, vx, patrolRange, kind, alive: true, phase: 0, ...extra });
  };
  const motobug = (tx: number, floor: number, patrol = 48) => enemy('motobug', tx * T, floor * T - 14, -0.9, patrol);
  const crabmeat = (tx: number, floor: number, patrol = 36) => enemy('crabmeat', tx * T, floor * T - 15, -0.65, patrol);
  const buzzbomber = (tx: number, floor: number) => enemy('buzzbomber', tx * T, floor * T - 96, -1.1, 48);
  /** Pesce che salta dal mare sotto il ponte di tronchi (regole in waterRules.ts). */
  const fish = (tx: number) => enemy('chopper', tx * T + 8, SEA * T + 24, 0, 0, { vy: -7 });
  /** Gabbiadrone, 104 px sopra il pavimento (come nella campagna). */
  const skimmer = (tx: number, floor: number, tier: 'intro' | 'normal') => {
    const x = tx * T;
    const y = floor * T - 104;
    objects.addPluginBadnik('skimmer', x, y, campaignBadnikConfig({ kind: 'skimmer', x, y, tier, config: { patrol: 64 } }));
  };
  const monitor = (tx: number, floor: number, kind: MonitorKind) => objects.monitors.push({ x: tx * T, y: floor * T, kind, broken: false });
  const rings = (tx: number, floor: number, count: number, lift = 24, dx = 24) => objects.addRingLine(tx * T, floor * T - lift, count, dx, 0);
  /** Arco di anelli sopra un salto: da tx0 a tx1 sullo stesso pavimento, alto `rise` px. */
  const ringArc = (tx0: number, tx1: number, floor: number, rise: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const k = count === 1 ? 0.5 : i / (count - 1);
      objects.addRing((tx0 + (tx1 - tx0) * k) * T, floor * T - 24 - Math.sin(Math.PI * k) * rise);
    }
  };
  const prop = (tx: number, floor: number, kind: 'palm' | 'sunflower_ghz' | 'purple_flower') =>
    objects.scenery.push({ x: tx * T, y: floor * T, kind });
  const kite = (k: PilotKite) => objects.addPluginGimmick('sea-kite', k.tx * T + 8, k.floor * T - 16, kiteRouteConfig(k.route, k.speed));
  /** Anelli lungo la rotta di un aquilone, all'altezza di chi è appeso, uno ogni `every` tile di rotta. */
  const kiteRings = (k: PilotKite, every: number) => {
    let x = k.tx * T + 8;
    let y = k.floor * T - 20;
    for (const [dx, dy] of k.route) {
      const n = Math.max(1, Math.round(Math.hypot(dx, dy) / every));
      for (let i = 1; i <= n; i++) objects.addRing(x + (dx * T * i) / n, y + (dy * T * i) / n);
      x += dx * T;
      y += dy * T;
    }
  };

  // Il promontorio: tre anelli che indicano la strada e il primo nemico, un Motobug che si vede da fermi; poi la discesa
  // (anelli sul tratto a 45°) e il primo loop
  prop(3, ALTA, 'palm');
  rings(7, ALTA, 3);
  motobug(14, ALTA, 24);
  for (let i = 0; i < 4; i++) objects.addRing((39 + 2 * i) * T, (37 + 2 * i) * T - 20);
  objects.addRingArc(P.loop.centerTx * T, MEDIA * T - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 8);
  // La mensola: la presentazione del Gabbiadrone, in piano, dove un colpo non fa cadere da nessuna parte (nessun nemico
  // all'uscita del loop: si arriva a 10 px per frame)
  prop(98, MEDIA, 'sunflower_ghz');
  prop(102, MEDIA, 'purple_flower');
  skimmer(110, MEDIA, 'intro');
  prop(119, MEDIA, 'palm');
  // Il bivio: sopra la finestra un arco di anelli mostra il salto che tiene sulla mensola; dopo, l'aquilone sale alla
  // prima torre (chi lo salta resta sulla mensola). In fondo alla finestra, alle spalle di chi ci cade, lo scudo bolla:
  // si vede atterrando e si prende tornando indietro.
  const [k1, k2] = P.kites;
  ringArc(P.window[0] - 2, P.window[1] + 2, MEDIA, 40, 5);
  monitor(P.monitors.bubble, BASSA, 'bubble');
  // Chi salta la finestra atterra prima dell'aquilone (anche di corsa a 10 px per frame)
  rings(154, MEDIA, 3);
  prop(160, MEDIA, 'purple_flower');
  kite(k1);
  kiteRings(k1, 5);

  // Tre strade sotto la prima torre. In alto nessun nemico dove l'aquilone lascia l'eroe; lo scudo di fuoco sta appena
  // dopo la salita dell'aquilone: lo prende chi si lascia nell'ultimo tratto in salita, non chi resta appeso fino in fondo.
  monitor(P.monitors.flame, ALTA, 'flame');
  rings(204, ALTA - 1, 3);
  prop(212, ALTA, 'palm');
  rings(206, MEDIA, 3);
  crabmeat(194, MEDIA + 1, 32);
  rings(142, BASSA, 3);
  motobug(172, BASSA);
  prop(186, BASSA, 'sunflower_ghz');
  crabmeat(206, BASSA);

  // La baia: in alto l'aquilone, sulla mensola i ponti di assi che crollano e il faraglione, in basso il ponte di tronchi
  kite(k2);
  kiteRings(k2, 5);
  for (const [a, b] of P.plankBridges) {
    const w = (b - a + 1) * T;
    objects.addCollapsingLedge(a * T + w / 2, MEDIA * T, w, 'planks');
  }
  rings(P.plankBridges[0][0] + 2, MEDIA, 5, 24, 40);
  rings(P.stack[0] + 1, MEDIA, 3);
  rings(P.plankBridges[1][0] + 2, MEDIA, 3, 24, 40);
  objects.addBridge(l0 * T, BASSA * T, l1 - l0 + 1);
  ringArc(b0 + 2, b0 + 12, BASSA, 40, 5);
  // Il pesce salta sotto l'arco del faraglione, dove sopra non crolla niente
  fish(P.stack[0] + 1);

  // Tre strade sotto la seconda torre. In alto, prima del salto nella valle, un premio
  rings(266, ALTA + 1, 3);
  buzzbomber(278, ALTA);
  ringArc(P.towerGap[0] - 2, P.towerGap[1] + 2, ALTA, 24, 3);
  crabmeat(293, ALTA);
  for (let r = 0; r < 2; r++) objects.addRingLine(298 * T, ALTA * T - 24 - r * 24, 4, 24, 0);
  // Sulla mensola: un Buzzbomber in galleria, anelli dove la mensola esce all'aperto
  rings(260, MEDIA, 3);
  buzzbomber(280, MEDIA);
  rings(308, MEDIA, 3);
  // Sulla spiaggia: un Crabmeat e un Motobug prima del pozzo
  rings(260, BASSA, 3);
  crabmeat(290, BASSA);
  motobug(308, BASSA);
  // Il pozzo: la molla gialla riporta nella valle; tre anelli in colonna mostrano dove
  objects.springs.push({ x: P.spring * T + 8, y: BASSA * T, dir: 'up', color: 'yellow', animTimer: 0 });
  for (let i = 0; i < 3; i++) objects.addRing(P.spring * T + 8, (BASSA - 4 - 3 * i) * T);

  // La valle: il segnapunti, il secondo Gabbiadrone, il cartello di fine pezzo
  rings(327, VALLE, 3);
  objects.checkpoints.push({ x: P.checkpoint * T, y: VALLE * T, activated: false });
  prop(340, VALLE, 'palm');
  skimmer(350, VALLE, 'normal');
  rings(356, VALLE, 3);
  objects.signpost = {
    x: P.signpost * T,
    y: VALLE * T,
    groundY: VALLE * T,
    triggered: false,
    spinTimer: 0,
    hidden: false,
  };

  const loops = [{ ...P.loop }];
  for (const l of loops) terrain.stampLoop(l.centerTx, l.bottomFloorTy, l.radiusTiles);

  return {
    name: 'EMERALD COAST · PILOTA',
    zoneName: 'EMERALD COAST',
    actNumber: 1,
    theme: 'morning',
    waterLevelY: SEA * T,
    terrain,
    objects,
    loops,
    spawnX: 4 * T,
    spawnY: ALTA * T - 22,
  };
}
