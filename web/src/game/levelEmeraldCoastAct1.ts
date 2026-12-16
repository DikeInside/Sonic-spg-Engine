import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import type { EnemyObj, MonitorKind } from './objectTypes';
import { LevelObjects } from './objects';
import type { LevelData, LoopPlacement } from './levelEmeraldCoast';
import { kiteRouteConfig } from './zoneGimmicks';

/**
 * Emerald Coast Act 1 — «il vento di mare», il livello pilota della Milestone 7 (seconda versione, disegno approvato il
 * 15/12/2026; la pagina del disegno sta in `.claude/design/emerald-act1-v2.html`, fuori dal repository).
 *
 * Idea dell'Act: un gimmick della Zona, l'aquilone, collega le strade, e salire è una scelta. Tre strati vicini:
 * - la scogliera (`cliff`, riga 34), 7 tile sopra la spiaggia: masse di roccia piene, spesse, con la spiaggia che ci
 *   passa sotto in galleria; dall'alto si vede la strada di sotto;
 * - la spiaggia (`beach`, riga 41), la strada principale: gallerie, una valle, la cala con il ponte di assi, l'isolotto
 *   e il pontile;
 * - il mare (`sea`, riga 44), 3 tile sotto la spiaggia, con il fondale alla riga 54: pesci solo sotto ponti e pontili,
 *   cascate solo dalla scogliera al mare, bolle d'aria, una corrente che spinge avanti e una molla per uscire.
 * Nessuna piattaforma fissa sospesa nel vuoto: sotto la roccia c'è una parete di fondo, un pilastro o il mare.
 *
 * L'Act racconta l'idea in quattro tempi (`EMERALD_ACT1.beats`):
 * 1. presentazione: il promontorio, la discesa al primo loop, la laguna, il primo Gabbiadrone sulla spiaggia aperta,
 *    il primo aquilone (dove sbagliare non costa nulla) sulla prima scogliera, la mensola che crolla, il trampolino;
 * 2. sviluppo: tre strade vicine (scogliera, spiaggia in galleria, mare): la valle con il secondo Gabbiadrone,
 *    la mensola spessa con la conca e il loop grande, la cala con il ponte di assi che crolla e l'aquilone che porta
 *    all'anello gigante;
 * 3. svolta: la costa si rompe in faraglioni; si passa saltando, sui ponti che crollano e con gli aquiloni, che qui
 *    portano giù e di traverso; sotto, il fondale con la corrente; in fondo la scogliera alta con il cavatappi;
 * 4. chiusura: il promontorio dove le strade si riuniscono, la lunga discesa, l'ultimo loop, il faro con l'ultimo
 *    aquilone o i gradini che crollano, il boss.
 * I Gabbiadroni li mette la campagna (`CAMPAIGN_BADNIKS.act1` in campaignBadniks.ts), nei posti pensati qui.
 */

const T = TILE_SIZE;
const W = 932;
const H = 64;
const CLIFF = 34;
const BEACH = 41;
const SEA = 44;
const SEABED = 54;
const LIGHTHOUSE = 27;
/** Ultima riga di roccia delle scogliere sopra una galleria (la galleria va dalla riga 37 alla 40). */
const CLIFF_BOTTOM = 36;
/** Ultima riga piena dei faraglioni: sotto, fino al fondale, l'arco pieno di mare. */
const STACK_BOTTOM = 48;

/** Una rotta d'aquilone: palo (colonna e riga del pavimento) e tratti in tile, ognuno dal punto prima. */
export interface KitePlace {
  tx: number;
  floor: number;
  route: readonly (readonly [number, number])[];
  speed?: number;
}

/** Misure del livello, in tile, e posti che usano la campagna e i test. */
export const EMERALD_ACT1 = {
  width: W,
  height: H,
  cliff: CLIFF,
  beach: BEACH,
  /** Superficie del mare (`waterLevelY` = riga 44). */
  sea: SEA,
  seabed: SEABED,
  lighthouse: LIGHTHOUSE,
  /** I quattro tempi: colonne di inizio e fine. */
  beats: [
    { name: 'presentazione', tx0: 0, tx1: 215 },
    { name: 'sviluppo', tx0: 216, tx1: 501 },
    { name: 'svolta', tx0: 502, tx1: 703 },
    { name: 'chiusura', tx0: 704, tx1: W - 1 },
  ],
  /** Scogliere sopra una galleria della spiaggia: [tx0, tx1] (roccia dalla cima alla riga 36). */
  cliffs: [
    [166, 199],
    [224, 253],
    [312, 369],
    [442, 501],
  ] as readonly (readonly [number, number])[],
  /** Il tratto di mare (fondale alla riga 54): laguna, cala, faraglioni. [tx0, tx1, riga del fondo]. */
  waters: [
    [98, 113, 52],
    [370, 441, SEABED],
    [502, 699, SEABED],
  ] as readonly (readonly [number, number, number])[],
  /** Faraglioni e isolotto: [tx0, tx1, riga della cima]. */
  stacks: [
    [394, 409, BEACH],
    [516, 529, BEACH],
    [536, 553, 39],
    [560, 563, 32],
    [568, 609, 40],
    [620, 631, 40],
  ] as readonly (readonly [number, number, number])[],
  /** Pontile su pali: colonne. */
  pier: [410, 441] as readonly [number, number],
  /** Scogliera alta del cavatappi (cima alla riga 28) con la galleria dentro. */
  highCliff: [638, 703] as readonly [number, number],
  /** Ponti di assi che crollano: [tx0, tx1, riga]. */
  plankBridges: [
    [370, 393, BEACH],
    [502, 515, BEACH],
    [610, 619, 40],
  ] as readonly (readonly [number, number, number])[],
  /** Mensole di roccia che crollano: [tx0, tx1, riga] (la mensola della prima scogliera e i tre gradini del faro). */
  rockLedges: [
    [200, 205, CLIFF],
    [884, 889, 37],
    [884, 889, 33],
    [884, 889, 29],
  ] as readonly (readonly [number, number, number])[],
  /** Gli otto aquiloni. */
  kites: [
    // 1: dalla spiaggia alla prima scogliera, dopo la presentazione del Gabbiadrone
    { tx: 152, floor: BEACH, route: [[4, -2], [4, -2.5], [4, -3], [4, 0], [4, 0]] },
    // 2: dalla valle alla mensola spessa, alto sopra il secondo Gabbiadrone
    { tx: 277, floor: BEACH, route: [[3, -5], [4, -4], [8, 0], [8, 0], [8, 0], [8, 1]], speed: 8 },
    // 3: attraverso la cala; al punto più alto, chi si lascia prende l'anello gigante
    { tx: 367, floor: CLIFF, route: [[6, -4], [8, -4], [11, -3], [12, 2], [22, 4], [22, 4]], speed: 8 },
    // 4: dal pontile alla scogliera della svolta
    { tx: 430, floor: BEACH, route: [[3, -3], [3, -3], [4, -1.5], [4, 0]], speed: 6 },
    // 5: dalla fine della scogliera della svolta, giù e di traverso sul primo faraglione
    { tx: 494, floor: CLIFF, route: [[4, -2.5], [4, 0], [6, 3], [6, 3], [6, 2.5]], speed: 6 },
    // 6: dal faraglione B, sopra il pinnacolo, al faraglione grande
    { tx: 548, floor: 39, route: [[4, -5], [4, -3], [8, 0], [5, 3], [5, 3], [3, 2]], speed: 6 },
    // 7: dal faraglione D, davanti alla cascata, sulla scogliera alta
    { tx: 626, floor: 40, route: [[3, -4], [3, -4], [4, -4.5], [4, -1], [6, 0]], speed: 6 },
    // 8: dalla spiaggia in cima al faro
    { tx: 880, floor: BEACH, route: [[2, -4], [2, -4], [2, -4], [3, -3], [5, 0], [6, 0]], speed: 6 },
  ] as readonly KitePlace[],
  /** Loop: in fondo alla discesa, sulla mensola spessa (raggio 12), dopo la lunga discesa. */
  loops: [
    { centerTx: 56, bottomFloorTy: BEACH, radiusTiles: 8 },
    { centerTx: 347, bottomFloorTy: CLIFF, radiusTiles: 12 },
    { centerTx: 812, bottomFloorTy: BEACH, radiusTiles: 8 },
  ] as readonly LoopPlacement[],
  /** Trampolino: la rampa a 26° sulla spiaggia, prima della seconda scogliera, che finisce nel vuoto. */
  trampolines: [[208, 215]] as readonly (readonly [number, number])[],
  /** Cavatappi sulla scogliera alta: prima colonna, giri, larghezza di un giro in tile. */
  corkscrew: { tx: 648, turns: 3, span: 13 },
  /** Anello gigante: lo prende chi si lascia dall'aquilone 3 al punto più alto. */
  giantRing: { x: 6392, y: 308 },
  /**
   * Uscite dal mare con una molla sul fondale (colonna, riga del fondo): solo dal fondale della svolta, dove la molla
   * sale nel pozzo chiuso dalla galleria. Dalla laguna e dalla cala si esce saltando i gradini: una molla in mare
   * aperto lancerebbe troppo in alto (uscendo dall'acqua la velocità raddoppia).
   */
  seaExits: [[697, SEABED]] as readonly (readonly [number, number])[],
};

export function buildEmeraldCoastAct1(): LevelData {
  const L = EMERALD_ACT1;
  const terrain = new TerrainMap(W, H);
  const objects = new LevelObjects();

  // ---------------------------------------------------------------------------------------------------------
  // Strumenti del terreno
  // ---------------------------------------------------------------------------------------------------------

  /** Quota del pavimento più basso percorribile per colonna (spiaggia, fondo della laguna, fondale). */
  const ground: number[] = new Array(W).fill(BEACH);
  /** Una colonna: il tile in cima e terra piena sotto, fino alla riga `bottom`. */
  const column = (tx: number, top: number, tile: number = TILE.GRASS_FLAT, bottom = H - 1) => {
    if (tx < 0 || tx >= W) return;
    terrain.setTile(tx, top, tile, 'solid');
    for (let ty = top + 1; ty <= bottom; ty++) terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
  };
  const UP14 = [TILE.SLOPE_14_UP_1, TILE.SLOPE_14_UP_2, TILE.SLOPE_14_UP_3, TILE.SLOPE_14_UP_4];
  const DOWN14 = [TILE.SLOPE_14_DOWN_1, TILE.SLOPE_14_DOWN_2, TILE.SLOPE_14_DOWN_3, TILE.SLOPE_14_DOWN_4];

  /**
   * Un profilo da sinistra a destra: colonna `cx`, quota `cy`, terra piena fino alla riga `bottom`. Le salite e le
   * discese usano i tile di pendenza (14°: un tile di quota ogni 4 colonne; 26°: ogni 2; 45°: ogni colonna).
   */
  class Profile {
    constructor(
      public cx: number,
      public cy: number,
      private readonly bottom = H - 1,
      private readonly onColumn?: (tx: number, top: number) => void
    ) {}
    private put(tile: number): void {
      column(this.cx, this.cy, tile, this.bottom);
      this.onColumn?.(this.cx, this.cy);
      this.cx++;
    }
    flat(toTx: number): this {
      while (this.cx <= toTx) this.put(TILE.GRASS_FLAT);
      return this;
    }
    down14(rows: number): this {
      for (let i = 0; i < rows; i++) {
        for (const t of DOWN14) this.put(t);
        this.cy++;
      }
      return this;
    }
    up14(rows: number): this {
      for (let i = 0; i < rows; i++) {
        this.cy--;
        for (const t of UP14) this.put(t);
      }
      return this;
    }
    down26(rows: number): this {
      for (let i = 0; i < rows; i++) {
        this.put(TILE.SLOPE_26_DOWN_A);
        this.put(TILE.SLOPE_26_DOWN_B);
        this.cy++;
      }
      return this;
    }
    up26(rows: number): this {
      for (let i = 0; i < rows; i++) {
        this.cy--;
        this.put(TILE.SLOPE_26_UP_A);
        this.put(TILE.SLOPE_26_UP_B);
      }
      return this;
    }
    down45(rows: number): this {
      for (let i = 0; i < rows; i++) {
        this.put(TILE.SLOPE_45_DOWN);
        this.cy++;
      }
      return this;
    }
    up45(rows: number): this {
      for (let i = 0; i < rows; i++) {
        this.cy--;
        this.put(TILE.SLOPE_45_UP);
      }
      return this;
    }
    /** Onda di un tile a 14°: in su (`dir` -1) o in giù (1), con `top` colonne in cima (o in fondo). */
    wave(top: number, dir: -1 | 1 = -1): this {
      if (dir < 0) this.up14(1);
      else this.down14(1);
      this.flat(this.cx + top - 1);
      if (dir < 0) this.down14(1);
      else this.up14(1);
      return this;
    }
    /** Salta a una nuova colonna e quota (i tratti di mare stanno in mezzo). */
    at(cx: number, cy: number): this {
      this.cx = cx;
      this.cy = cy;
      return this;
    }
  }

  /** Profilo della strada principale: la spiaggia, chiusa fino in fondo alla mappa. */
  const main = new Profile(0, 30, H - 1, (tx, top) => {
    ground[tx] = top;
  });
  /** Scogliera sopra una galleria: roccia dalla cima alla riga 36. */
  const cliff = (tx: number, ty: number) => new Profile(tx, ty, CLIFF_BOTTOM);
  /** Tratto di mare: fondale (o fondo della laguna) pieno fino in fondo. */
  const seabed = (tx0: number, tx1: number, ty: number) => {
    for (let tx = tx0; tx <= tx1; tx++) {
      column(tx, ty);
      ground[tx] = ty;
    }
  };
  /** Faraglione: roccia dalla cima alla riga 48; sotto, l'arco pieno di mare fino al fondale. */
  const stack = (tx0: number, tx1: number, top: number) => {
    for (let tx = tx0; tx <= tx1; tx++) column(tx, top, TILE.GRASS_FLAT, STACK_BOTTOM);
    backWall(tx0, STACK_BOTTOM + 1, tx1, SEABED - 1);
  };
  /** Parete di fondo (si vede, non si tocca) dalla colonna/riga in alto a sinistra a quella in basso a destra. */
  const backWall = (tx0: number, ty0: number, tx1: number, ty1: number) =>
    objects.addBackWall(tx0 * T, ty0 * T, (tx1 - tx0 + 1) * T, (ty1 - ty0 + 1) * T);
  /** Galleria della spiaggia sotto una scogliera: la parete di fondo dalla riga 37 alla 40. */
  const tunnel = (tx0: number, tx1: number) => backWall(tx0, CLIFF_BOTTOM + 1, tx1, BEACH - 1);
  const empty = (tx: number, ty0: number, ty1: number) => {
    for (let ty = ty0; ty <= ty1; ty++) terrain.setTile(tx, ty, TILE.EMPTY, 'solid');
  };

  // ---------------------------------------------------------------------------------------------------------
  // Oggetti
  // ---------------------------------------------------------------------------------------------------------

  /** Pavimento della strada principale alla colonna, in px. */
  const fl = (tx: number) => ground[Math.floor(tx)] * T;
  const enemy = (kind: EnemyObj['kind'], x: number, y: number, vx = 0, patrolRange = 0, extra: Partial<EnemyObj> = {}) => {
    objects.enemies.push({ x, y, startX: x, startY: y, vx, patrolRange, kind, alive: true, phase: 0, ...extra });
  };
  const motobug = (tx: number, fy: number, patrol = 48) => enemy('motobug', tx * T, fy - 14, -0.9, patrol);
  const crabmeat = (tx: number, fy: number, patrol = 36) => enemy('crabmeat', tx * T, fy - 15, -0.65, patrol);
  const buzzbomber = (tx: number, fy: number) => enemy('buzzbomber', tx * T, fy - 96, -1.1, 48);
  /** Pesce che salta dall'acqua: parte 24 px sotto la superficie, sotto un ponte o un pontile (regole in waterRules.ts). */
  const fish = (tx: number) => enemy('chopper', tx * T + 8, SEA * T + 24, 0, 0, { vy: -7 });
  const monitor = (tx: number, fy: number, kind: MonitorKind) => objects.monitors.push({ x: tx * T, y: fy, kind, broken: false });
  const spring = (tx: number, fy: number, color: 'yellow' | 'red' = 'yellow') =>
    objects.springs.push({ x: tx * T, y: fy, dir: 'up', color, animTimer: 0 });
  const checkpoint = (tx: number, fy: number) => objects.checkpoints.push({ x: tx * T, y: fy, activated: false });
  const dashPad = (tx: number, fy: number) => objects.dashPads.push({ x: tx * T, y: fy, dir: 1, cooldown: 0 });
  const bubbler = (tx: number, timer: number) => objects.airBubblers.push({ x: tx * T, y: SEABED * T, timer });
  /** Anelli in fila su un pavimento piano `fy`. */
  const rings = (tx: number, fy: number, count: number, lift = 24, dx = 22) => objects.addRingLine(tx * T, fy - lift, count, dx, 0);
  /** Anelli in fila che seguono il pavimento della strada principale. */
  const along = (tx: number, count: number, lift = 24, dx = 22) => {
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
  const prop = (tx: number, fy: number, kind: 'palm' | 'sunflower_ghz' | 'purple_flower') =>
    objects.scenery.push({ x: tx * T, y: fy, kind });
  /** Piattaforma che crolla: ponte di assi o mensola di roccia, dalla colonna tx0 alla tx1, con il piano alla riga `ty`. */
  const crumble = (tx0: number, tx1: number, ty: number, style: 'planks' | 'cliff') => {
    const w = (tx1 - tx0 + 1) * T;
    objects.addCollapsingLedge(tx0 * T + w / 2, ty * T, w, style);
  };
  /** Aquilone: il palo al centro della colonna, sul pavimento. */
  const kite = (k: KitePlace) => objects.addPluginGimmick('sea-kite', k.tx * T + 8, k.floor * T - 16, kiteRouteConfig(k.route, k.speed));
  /** Anelli lungo la rotta di un aquilone (all'altezza di chi è appeso), uno ogni due tile di rotta. */
  const kiteRings = (k: KitePlace, every = 2) => {
    let x = k.tx * T + 8;
    let y = k.floor * T - 36 + 16;
    for (const [dx, dy] of k.route) {
      const n = Math.max(1, Math.round(Math.hypot(dx, dy) / every));
      for (let i = 1; i <= n; i++) objects.addRing(x + (dx * T * i) / n, y + (dy * T * i) / n);
      x += dx * T;
      y += dy * T;
    }
  };

  // ---------------------------------------------------------------------------------------------------------
  // La spiaggia (strada principale), da sinistra a destra. Le onde tengono i tratti piani entro 24 tile; nelle
  // gallerie scendono invece di salire, così chi salta non sbatte la testa.
  // ---------------------------------------------------------------------------------------------------------
  main.flat(15); // il promontorio di partenza
  main.down14(2).down26(4).down45(3).down26(2); // la discesa al primo loop: 14°, 26°, 45°, 26°
  main.flat(83); // il primo loop (raggio 8) e il Motobug in piano
  main.wave(3, 1); // la conca con il monitor
  main.flat(97);
  // La laguna sotto il ponte di tronchi, con quattro gradini da 2 tile per uscire saltando (anche Knuckles). L'ultimo è
  // a filo dell'acqua: un gradino appena sotto la superficie terrebbe l'eroe a metà, e il salto partirebbe dall'acqua.
  seabed(98, 105, 52);
  seabed(106, 107, 50);
  seabed(108, 109, 48);
  seabed(110, 111, 46);
  seabed(112, 113, 44);
  main.at(114, BEACH).wave(0, 1); // un avvallamento appena dopo il ponte: chi arriva veloce atterra prima del Gabbiadrone
  main.flat(143); // la presentazione del Gabbiadrone (tx 140), in piano
  main.wave(0, 1);
  main.flat(157); // il primo aquilone (tx 152)
  main.wave(4, 1); // sotto la prima scogliera, in galleria
  main.flat(193);
  main.wave(4, 1); // sotto la mensola che crolla
  main.flat(207);
  main.up26(4); // il trampolino: chi arriva dall'acceleratore vola sulla scogliera dello sviluppo
  main.at(216, BEACH).flat(227);
  main.wave(4, 1); // in galleria sotto la scogliera dello sviluppo
  main.flat(263);
  main.wave(4); // la valle a cielo aperto
  main.flat(279);
  main.wave(4, 1);
  main.flat(311); // il secondo Gabbiadrone (tx 302)
  main.wave(4, 1); // in galleria sotto la mensola spessa
  main.flat(347);
  main.wave(4, 1);
  main.flat(369);
  seabed(370, 431, SEABED); // la cala: il ponte di assi, l'isolotto, il pontile
  // In fondo alla cala cinque gradini da 2 tile, sotto la fine del pontile, fino a filo dell'acqua
  for (let i = 0; i < 5; i++) seabed(432 + 2 * i, 433 + 2 * i, SEABED - 2 - 2 * i);
  main.at(442, BEACH).flat(461); // in galleria sotto la scogliera della svolta
  main.wave(4, 1);
  main.flat(485);
  main.wave(2, 1);
  main.flat(501);
  seabed(502, 699, SEABED); // i faraglioni e la scogliera alta, sopra il fondale
  // Il promontorio dove le strade si riuniscono
  main.at(704, CLIFF).flat(711);
  main.wave(4);
  main.flat(731);
  main.wave(4, 1); // lo scudo, in una conca
  main.flat(767); // il quinto Gabbiadrone (tx 760)
  main.wave(0);
  main.down14(2).down26(2).down45(2).down26(1); // la lunga discesa: 14°, 26°, 45°, 26°
  main.flat(831); // l'ultimo loop
  main.wave(3, 1); // una conca con un monitor
  main.flat(866); // il Motobug e il sesto Gabbiadrone (tx 862)
  main.wave(2);
  main.flat(889); // l'ultimo aquilone (tx 880) e, contro il faro, i gradini che crollano
  // Il faro: in cima il segnapunti e l'arena del boss
  for (let tx = 890; tx < W; tx++) {
    column(tx, LIGHTHOUSE);
    ground[tx] = LIGHTHOUSE;
  }

  // ---------------------------------------------------------------------------------------------------------
  // Scogliere sopra le gallerie, faraglioni, scogliera alta
  // ---------------------------------------------------------------------------------------------------------
  // 1. La prima scogliera (ci porta il primo aquilone), piena, sopra la galleria della spiaggia
  cliff(166, CLIFF).flat(199);
  tunnel(166, 199);
  // 2. La scogliera dello sviluppo: ondulazioni a 26° e 45° (ci si arriva dal trampolino)
  // Chi arriva dal trampolino la sorvola e atterra in piano, poi scende verso la valle senza perdere velocità
  cliff(224, 35).flat(225).up26(1).flat(241).down26(1).flat(247).down45(1).flat(253);
  tunnel(224, 253);
  // 3. La mensola spessa: una conca, l'acceleratore, il loop grande, retta da pilastri di fondo
  cliff(312, CLIFF).flat(317).wave(2, 1).flat(369);
  for (const tx of [314, 330, 346, 362]) backWall(tx, CLIFF_BOTTOM + 1, tx + 1, BEACH - 1);
  // 4. La scogliera della svolta: un dosso a 45°, il terzo Gabbiadrone, in fondo l'aquilone sul mare
  cliff(442, CLIFF).flat(449).up45(1).flat(455).down45(1).flat(501);
  tunnel(442, 501);

  // La cala: l'isolotto con l'arco, il pontile su pali, il fondale
  stack(394, 409, BEACH);
  for (let tx = L.pier[0]; tx <= L.pier[1]; tx++) terrain.setTile(tx, BEACH, TILE.BRIDGE_LOG, 'solid');
  for (const tx of [414, 422, 430, 438]) backWall(tx, BEACH + 1, tx, SEABED - 1);
  // I faraglioni della svolta
  for (const [tx0, tx1, top] of L.stacks.slice(1)) stack(tx0, tx1, top);

  // La scogliera alta: cima alla riga 28, dentro una galleria che sale dalla riga 40 alla 34, sotto l'arco del fondale
  const [hc0, hc1] = L.highCliff;
  /** Pavimento della galleria per colonna. */
  const tunnelFloor = (tx: number) => (tx < 662 ? 40 : tx < 674 ? 40 - Math.floor((tx - 662) / 2) - 1 : 34);
  for (let tx = hc0; tx <= hc1; tx++) column(tx, 28, TILE.GRASS_FLAT, STACK_BOTTOM);
  const inner = new Profile(hc0, 40, STACK_BOTTOM);
  inner.flat(661).up26(6).flat(hc1);
  for (let tx = hc0; tx <= hc1; tx++) {
    const f = tunnelFloor(tx);
    empty(tx, f - 4, f - 1);
  }
  backWall(hc0, 36, hc1, 39);
  backWall(662, 30, hc1, 35);
  // L'arco del fondale sotto la scogliera alta finisce contro la roccia (colonna 700); il pozzo della molla sale alla galleria
  backWall(hc0, STACK_BOTTOM + 1, 699, SEABED - 1);
  for (let tx = 700; tx <= hc1; tx++) {
    column(tx, 35, TILE.DIRT_FULL);
    ground[tx] = 34;
  }
  for (let tx = 696; tx <= 698; tx++) {
    empty(tx, 35, STACK_BOTTOM);
    terrain.setTile(tx, 34, TILE.PLATFORM_GRASS, 'solid');
  }
  backWall(696, 35, 698, STACK_BOTTOM);

  // ---------------------------------------------------------------------------------------------------------
  // 1. PRESENTAZIONE (tx 0..217)
  // ---------------------------------------------------------------------------------------------------------
  prop(4, fl(4), 'palm');
  rings(7, fl(7), 5);
  prop(13, fl(13), 'sunflower_ghz');
  // La discesa: anelli che la seguono, poi il primo loop
  along(18, 8, 24, 24);
  objects.addRingArc(56 * T, fl(56) - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);
  // Il Motobug in piano, che si vede già dall'uscita del loop; la conca con il monitor
  along(68, 5);
  motobug(76, fl(76));
  monitor(89, fl(89), 'ring');
  ringArc(84, fl(84), 94, fl(94), 24, 4);
  // La laguna: il ponte di tronchi non crolla, sotto il primo pesce; chi ci cade risale saltando sui quattro gradini
  objects.addBridge(98 * T, BEACH * T, 16);
  ringArc(98, BEACH * T, 113, BEACH * T, 56, 6);
  fish(105);
  // La spiaggia aperta: la presentazione del Gabbiadrone (campagna: tx 140), che si incontra in piano; niente davanti
  // che faccia saltare
  along(115, 4);
  prop(127, fl(127), 'palm');
  along(134, 5, 24, 24);
  // Il primo aquilone: sale sulla prima scogliera, dove c'è uno scudo; chi lo lascia ricade sulla spiaggia
  kite(L.kites[0]);
  kiteRings(L.kites[0], 3);
  // La prima scogliera: lo scudo, il segnapunti, la mensola che crolla in fondo
  rings(175, CLIFF * T, 4);
  checkpoint(183, CLIFF * T);
  monitor(190, CLIFF * T, 'flame');
  buzzbomber(195, CLIFF * T);
  crumble(200, 205, CLIFF, 'cliff');
  rings(200, CLIFF * T, 4, 24, 20);
  // Sotto, in galleria: anelli, un Crabmeat e il segnapunti della spiaggia
  along(160, 5);
  crabmeat(174, fl(174));
  checkpoint(181, fl(181));
  along(184, 3);
  monitor(192, fl(192), 'ring');
  prop(203, fl(203), 'sunflower_ghz');
  // L'acceleratore e il trampolino: chi ci passa vola sulla scogliera dello sviluppo; chi salta o arriva piano
  // ricade sulla spiaggia ed entra in galleria. Dalla prima scogliera, chi salta in fondo alla mensola ci arriva lo stesso.
  dashPad(206, fl(206));
  ringArc(207, CLIFF * T, 230, CLIFF * T, 64, 7);

  // ---------------------------------------------------------------------------------------------------------
  // 2. SVILUPPO (tx 218..501): scogliera, spiaggia in galleria, mare
  // ---------------------------------------------------------------------------------------------------------
  // La scogliera dello sviluppo: gli anelli lungo il volo dal trampolino, l'acceleratore dove si atterra, poi il volo
  // nella valle fino al secondo aquilone
  ringArc(226, CLIFF * T, 238, CLIFF * T, 40, 5);
  buzzbomber(240, CLIFF * T);
  dashPad(245, 35 * T);
  rings(247, 35 * T, 3, 24, 20);
  ringArc(253, 36 * T, 274, 40 * T, 24, 6);
  // Sotto, la galleria
  along(219, 6);
  along(232, 6);
  along(244, 6, 24, 20);
  // La valle a cielo aperto: il segnapunti, il secondo aquilone, poi il secondo Gabbiadrone (campagna: tx 302)
  checkpoint(260, fl(260));
  prop(256, fl(256), 'palm');
  along(262, 6);
  kite(L.kites[1]);
  kiteRings(L.kites[1], 3);
  prop(292, fl(292), 'purple_flower');
  // La mensola spessa: dove si atterra dall'aquilone, la conca, l'acceleratore, il loop grande
  rings(314, CLIFF * T, 3);
  ringArc(318, CLIFF * T, 327, CLIFF * T, 16, 4);
  dashPad(329, CLIFF * T);
  objects.addRingArc(347 * T, CLIFF * T - 176, 140, -Math.PI * 0.85, -Math.PI * 0.15, 11);
  // Sotto, in galleria: il Crabmeat e un monitor
  along(314, 5);
  crabmeat(330, fl(330));
  monitor(340, fl(340), 'ring');
  along(352, 6, 24, 20);
  // La cala. Il terzo aquilone parte dalla fine della mensola: al punto più alto l'anello gigante, in fondo la scogliera
  // della svolta. Dalla mensola scende la cascata in mare.
  kite(L.kites[2]);
  objects.giantRings.push({ x: L.giantRing.x, y: L.giantRing.y, collected: false, flashTimer: 0 });
  objects.scenery.push({ x: 371 * T + 8, y: CLIFF * T, kind: 'waterfall' });
  // La spiaggia attraversa la cala sul ponte di assi che crolla (senza pesci: chi viene colpito ricadrebbe sulle assi
  // già cadute); poi l'isolotto con la palma, dove ricade chi manca l'anello gigante, e il pontile su pali con un pesce
  crumble(...L.plankBridges[0], 'planks');
  rings(372, BEACH * T, 8, 24, 32);
  prop(401, BEACH * T, 'palm');
  rings(396, BEACH * T, 3);
  monitor(406, BEACH * T, 'ring');
  rings(412, BEACH * T, 6, 24, 40);
  fish(427);
  // Il mare: chi cade dal ponte prosegue sul fondale, sotto l'arco dell'isolotto (niente nemici: ci si cade senza
  // volerlo); bolle d'aria, lo scudo bolla, poi i gradini che risalgono alla spiaggia
  monitor(374, SEABED * T, 'bubble');
  rings(378, SEABED * T, 5, 24, 32);
  bubbler(392, 0);
  rings(400, SEABED * T, 4);
  rings(414, SEABED * T, 4, 24, 32);
  bubbler(430, 60);
  ringArc(432, (SEABED - 2) * T, 441, SEA * T, 24, 5);
  // Il quarto aquilone, dal pontile alla scogliera della svolta
  kite(L.kites[3]);
  kiteRings(L.kites[3]);
  // La scogliera della svolta: il terzo Gabbiadrone (campagna: tx 474), il segnapunti, l'aquilone in fondo
  rings(444, CLIFF * T, 4);
  rings(452, 33 * T, 4);
  rings(462, CLIFF * T, 4, 24, 32);
  checkpoint(488, CLIFF * T);
  rings(490, CLIFF * T, 3);
  // Sotto, in galleria: le scarpe veloci per chi è rimasto sulla spiaggia, il segnapunti
  along(444, 6);
  along(463, 5);
  monitor(476, fl(476), 'shoes');
  checkpoint(480, fl(480));
  along(484, 6, 24, 24);

  // ---------------------------------------------------------------------------------------------------------
  // 3. SVOLTA (tx 502..703): i faraglioni, il fondale con la corrente, la scogliera alta con il cavatappi
  // ---------------------------------------------------------------------------------------------------------
  // Il quinto aquilone parte dalla fine della scogliera e porta giù e di traverso, sul primo faraglione
  kite(L.kites[4]);
  kiteRings(L.kites[4]);
  // La spiaggia esce dalla galleria su un ponte di assi che crolla
  crumble(...L.plankBridges[1], 'planks');
  rings(503, BEACH * T, 6, 24, 32);
  // Faraglione A (dove si atterra dall'aquilone, con la rincorsa libera), il salto al faraglione B (più alto),
  // l'aquilone che passa sopra il pinnacolo
  rings(517, BEACH * T, 3);
  rings(521, BEACH * T, 4);
  ringArc(529, BEACH * T, 537, 39 * T, 40, 4);
  rings(539, 39 * T, 3);
  kite(L.kites[5]);
  kiteRings(L.kites[5]);
  // Il pinnacolo: ci arriva solo chi si lascia dall'aquilone al momento giusto
  monitor(561, 32 * T, 'lightning');
  // Il faraglione grande: il segnapunti dove si atterra, poi il quarto Gabbiadrone (campagna: tx 596, lontano dal ponte di assi)
  checkpoint(572, 40 * T);
  rings(576, 40 * T, 5);
  prop(586, 40 * T, 'palm');
  // Un ponte di assi che crolla e il faraglione D con il settimo aquilone
  crumble(...L.plankBridges[2], 'planks');
  rings(611, 40 * T, 4, 24, 32);
  rings(621, 40 * T, 3);
  kite(L.kites[6]);
  kiteRings(L.kites[6], 3);
  // La cascata dalla scogliera alta al mare, davanti all'aquilone
  objects.scenery.push({ x: 636 * T + 8, y: 28 * T, kind: 'waterfall' });
  // La scogliera alta: il cavatappi (chi è lento ci passa sotto), il segnapunti, poi il salto sul promontorio
  const cs = L.corkscrew;
  objects.addPluginGimmick('corkscrew', cs.tx * T, 28 * T - 8, { turns: cs.turns, span: cs.span, depth: 32, minSpeed: 5 });
  rings(640, 28 * T, 4);
  buzzbomber(676, 28 * T);
  checkpoint(692, 28 * T);
  rings(694, 28 * T, 4);
  // Dentro, la galleria che sale: chi salta l'aquilone sul faraglione D ci entra, con un Crabmeat; chi risale dal
  // fondale esce in cima
  rings(640, 40 * T, 6, 24, 28);
  crabmeat(652, 40 * T);
  ringArc(662, 40 * T, 674, 34 * T, 16, 5);
  monitor(680, 34 * T, 'ring');
  checkpoint(700, 34 * T);
  // Il fondale: la corrente spinge avanti sotto gli archi dei faraglioni, bolle d'aria ogni 40 tile circa
  // (niente nemici: la corrente porta lì chi cade), in fondo la molla rossa che risale dal pozzo nella galleria
  for (let tx = 520; tx < 696; tx += 32) {
    const w = Math.min(32, 696 - tx);
    objects.addPluginGimmick('water-current', (tx + w / 2) * T, 51 * T + 8, { width: w, height: 5, dir: 0, speed: 6 });
  }
  for (const [tx, timer] of [[536, 0], [576, 40], [616, 80], [656, 20]] as const) bubbler(tx, timer);
  rings(546, SEABED * T, 5, 24, 32);
  rings(626, SEABED * T, 5, 24, 32);
  spring(L.seaExits[0][0], L.seaExits[0][1] * T, 'red');

  // ---------------------------------------------------------------------------------------------------------
  // 4. CHIUSURA (tx 704..931): il promontorio, la lunga discesa, l'ultimo loop, il faro, il boss
  // ---------------------------------------------------------------------------------------------------------
  // Tutte le strade escono sul promontorio: il segnapunti, lo scudo, il quinto Gabbiadrone (campagna: tx 760)
  along(706, 5);
  along(714, 5, 24, 20);
  checkpoint(728, fl(728));
  monitor(737, fl(737), 'bubble');
  along(745, 5);
  // La lunga discesa: anelli che la seguono, l'ultimo loop, una conca con un monitor e un Motobug
  along(770, 10, 24, 24);
  buzzbomber(786, fl(786));
  objects.addRingArc(812 * T, fl(812) - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);
  along(824, 6);
  monitor(837, fl(837), 'ring');
  crabmeat(800, fl(800));
  motobug(846, fl(846));
  along(850, 4);
  prop(856, fl(856), 'palm');
  // Il faro: l'ultimo aquilone (anelli lungo la rotta) o i tre gradini che crollano uno dopo l'altro
  kite(L.kites[7]);
  kiteRings(L.kites[7], 2);
  for (const [tx0, tx1, ty] of L.rockLedges.slice(1)) {
    crumble(tx0, tx1, ty, 'cliff');
    rings(tx0 + 1, ty * T, 3, 24, 24);
  }
  checkpoint(896, LIGHTHOUSE * T);
  rings(892, LIGHTHOUSE * T, 3);

  // Arena del boss in cima al faro: l'ultima schermata (424 px)
  const arenaMaxX = W * T;
  const arenaMinX = arenaMaxX - 424;
  const homeX = arenaMinX + 212;
  const TOP_Y = LIGHTHOUSE * T;
  objects.boss = {
    name: 'EGGMOBILE WRECKER',
    kind: 'eggmobile',
    x: homeX + 48,
    y: TOP_Y - 200,
    homeX,
    homeY: TOP_Y - 118,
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
    ballY: TOP_Y - 34,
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
    y: TOP_Y - 200,
    groundY: TOP_Y,
    vy: 0,
    falling: false,
    hidden: true,
    triggered: false,
    spinTimer: 0,
  };

  const loops = L.loops.map((l) => ({ ...l }));
  for (const l of loops) terrain.stampLoop(l.centerTx, l.bottomFloorTy, l.radiusTiles);
  // Segnapunti da sinistra a destra (alcune strade hanno il loro)
  objects.checkpoints.sort((a, b) => a.x - b.x);

  return {
    name: 'EMERALD COAST ACT 1',
    zoneName: 'EMERALD COAST',
    actNumber: 1,
    theme: 'morning',
    waterLevelY: SEA * T,
    terrain,
    objects,
    loops,
    spawnX: 64,
    spawnY: 30 * T - 22,
  };
}
