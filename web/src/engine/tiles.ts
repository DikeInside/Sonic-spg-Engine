import { TILE_SIZE, radToByteAngle } from './constants';

/**
 * Solidità della tile (SPG, Solid Tiles):
 * - 'empty': aria
 * - 'solid': piena per tutti i sensori
 * - 'top_only': piena solo per i sensori verso il basso (piattaforme attraversabili)
 * - 'lrb_only': piena per sinistra, destra e soffitto, ignorata dai sensori verso il basso
 */
export type TileKind = 'empty' | 'solid' | 'top_only' | 'lrb_only';
export type NonEmptyTileKind = Exclude<TileKind, 'empty'>;
export const TILE_KINDS: readonly NonEmptyTileKind[] = ['solid', 'top_only', 'lrb_only'] as const;

export type TileVisualType =
  | 'empty'
  | 'grass_flat'
  | 'dirt_full'
  | 'grass_slope'
  | 'loop_curve'
  | 'bridge'
  | 'platform'
  | 'pillar'
  | 'checkered_wall';

export const TILE_VISUAL_TYPES: readonly TileVisualType[] = [
  'empty',
  'grass_flat',
  'dirt_full',
  'grass_slope',
  'loop_curve',
  'bridge',
  'platform',
  'pillar',
  'checkered_wall',
] as const;

export interface TileDef {
  id: number;
  kind: TileKind;
  visual: TileVisualType;
  angle: number; // 0..255 SPG byte angle
  /** 16x16 pixel solidity mask (row-major: y * 16 + x) */
  mask: Uint8Array;
  /** Height from bottom (0..16) for each column x (0..15) */
  heightFromBottom: Uint8Array;
  /** Height from top (0..16) for each column x (0..15) */
  heightFromTop: Uint8Array;
  /** Width from right (0..16) for each row y (0..15) */
  widthFromRight: Uint8Array;
  /** Width from left (0..16) for each row y (0..15) */
  widthFromLeft: Uint8Array;
  /**
   * Pieno che tocca ciascun bordo, per colonna (dal basso, dall'alto) o per riga (da destra, da sinistra): è quello che
   * vede un sensore che arretra dalla tile accanto, piena. La sagoma (`heightFromBottom` e le altre) conta dal primo pixel
   * pieno e può dire «piena» una riga che dal lato del bordo comune è vuota.
   */
  runFromBottom: Uint8Array;
  runFromTop: Uint8Array;
  runFromRight: Uint8Array;
  runFromLeft: Uint8Array;
  /** Optional grass top flag for renderer */
  hasGrassTop: boolean;
  /**
   * Angolo «segnalato» (SPG, Solid Tiles: angolo 255): chi tocca la tile usa il proprio angolo arrotondato a 90°. Nel
   * motore il sensore restituisce l'angolo cardinale della sua direzione, che è lo stesso perché la modalità segue
   * l'angolo (a terra) e in aria si atterra o si sbatte su superfici cardinali. Lo portano i blocchi pieni: così muri e
   * soffitti fatti di tile si percorrono.
   */
  flagged: boolean;
}

/** Bit dell'id di una tile posata: capovolta in orizzontale, in verticale; i bit restanti sono la tile di base. */
export const TILE_FLIP_H = 0x4000;
export const TILE_FLIP_V = 0x8000;
export const TILE_BASE_MASK = 0x3fff;

/** Id della tile `id` capovolta (i capovolgimenti si sommano: due volte nello stesso verso la rimettono dritta). */
export function flipTileId(id: number, horizontal: boolean, vertical: boolean): number {
  if ((id & TILE_BASE_MASK) === 0) return 0;
  return id ^ (horizontal ? TILE_FLIP_H : 0) ^ (vertical ? TILE_FLIP_V : 0);
}

/**
 * Angolo di una tile capovolta (SPG): in orizzontale 256 − a, in verticale 128 − a, in tutti e due 128 + a. Una
 * pendenza che sale a destra (32) capovolta in orizzontale scende a destra (224); in verticale diventa un soffitto
 * che scende a destra (96).
 */
export function flippedAngle(angle: number, horizontal: boolean, vertical: boolean): number {
  let a = angle & 0xff;
  if (horizontal) a = (256 - a) & 0xff;
  if (vertical) a = (128 - a) & 0xff;
  return a;
}

const TILE_MASK_HEX = /^[0-9a-fA-F]{64}$/;

/**
 * Codifica una maschera 16×16 (`0`/`1`, per righe) in 64 cifre esadecimali:
 * 16 righe da 4 cifre ciascuna, bit 15 = colonna x=0, bit 0 = colonna x=15.
 */
export function encodeTileMask(mask: Uint8Array): string {
  let out = '';
  for (let y = 0; y < TILE_SIZE; y++) {
    let row = 0;
    const base = y * TILE_SIZE;
    for (let x = 0; x < TILE_SIZE; x++) {
      if (mask[base + x]) row |= 1 << (15 - x);
    }
    out += row.toString(16).padStart(4, '0');
  }
  return out;
}

/** Decodifica 64 cifre esadecimali nella maschera 16×16 (`0`/`1`), oppure `null` se la stringa non è valida. */
export function decodeTileMask(hex: string): Uint8Array | null {
  if (typeof hex !== 'string' || !TILE_MASK_HEX.test(hex)) return null;
  const mask = new Uint8Array(TILE_SIZE * TILE_SIZE);
  for (let y = 0; y < TILE_SIZE; y++) {
    const row = parseInt(hex.slice(y * 4, y * 4 + 4), 16);
    const base = y * TILE_SIZE;
    for (let x = 0; x < TILE_SIZE; x++) {
      mask[base + x] = (row >>> (15 - x)) & 1;
    }
  }
  return mask;
}

function buildArraysFromMask(mask: Uint8Array) {
  const heightFromBottom = new Uint8Array(TILE_SIZE);
  const heightFromTop = new Uint8Array(TILE_SIZE);
  const widthFromRight = new Uint8Array(TILE_SIZE);
  const widthFromLeft = new Uint8Array(TILE_SIZE);

  for (let x = 0; x < TILE_SIZE; x++) {
    // From bottom up: find highest solid pixel connected or present
    let hBot = 0;
    for (let y = 0; y < TILE_SIZE; y++) {
      if (mask[y * TILE_SIZE + x]) {
        hBot = TILE_SIZE - y;
        break;
      }
    }
    heightFromBottom[x] = hBot;

    // From top down: find lowest solid pixel
    let hTop = 0;
    for (let y = TILE_SIZE - 1; y >= 0; y--) {
      if (mask[y * TILE_SIZE + x]) {
        hTop = y + 1;
        break;
      }
    }
    heightFromTop[x] = hTop;
  }

  for (let y = 0; y < TILE_SIZE; y++) {
    // From right to left: find leftmost solid pixel
    let wRight = 0;
    for (let x = 0; x < TILE_SIZE; x++) {
      if (mask[y * TILE_SIZE + x]) {
        wRight = TILE_SIZE - x;
        break;
      }
    }
    widthFromRight[y] = wRight;

    // From left to right: find rightmost solid pixel
    let wLeft = 0;
    for (let x = TILE_SIZE - 1; x >= 0; x--) {
      if (mask[y * TILE_SIZE + x]) {
        wLeft = x + 1;
        break;
      }
    }
    widthFromLeft[y] = wLeft;
  }

  const runFromBottom = new Uint8Array(TILE_SIZE);
  const runFromTop = new Uint8Array(TILE_SIZE);
  const runFromRight = new Uint8Array(TILE_SIZE);
  const runFromLeft = new Uint8Array(TILE_SIZE);
  const at = (x: number, y: number) => mask[y * TILE_SIZE + x] === 1;
  for (let i = 0; i < TILE_SIZE; i++) {
    let n = 0;
    while (n < TILE_SIZE && at(i, TILE_SIZE - 1 - n)) n++;
    runFromBottom[i] = n;
    n = 0;
    while (n < TILE_SIZE && at(i, n)) n++;
    runFromTop[i] = n;
    n = 0;
    while (n < TILE_SIZE && at(TILE_SIZE - 1 - n, i)) n++;
    runFromRight[i] = n;
    n = 0;
    while (n < TILE_SIZE && at(n, i)) n++;
    runFromLeft[i] = n;
  }

  return { heightFromBottom, heightFromTop, widthFromRight, widthFromLeft, runFromBottom, runFromTop, runFromRight, runFromLeft };
}

function createTileFromMask(
  id: number,
  kind: TileKind,
  visual: TileVisualType,
  angle: number,
  mask: Uint8Array,
  hasGrassTop = false,
  flagged = false
): TileDef {
  const arrays = buildArraysFromMask(mask);
  return {
    id,
    kind,
    visual,
    angle: angle & 0xff,
    mask,
    ...arrays,
    hasGrassTop,
    flagged,
  };
}

/** La sagoma capovolta: in orizzontale le colonne, in verticale le righe. */
function flipMask(mask: Uint8Array, horizontal: boolean, vertical: boolean): Uint8Array {
  const out = new Uint8Array(TILE_SIZE * TILE_SIZE);
  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const sx = horizontal ? TILE_SIZE - 1 - x : x;
      const sy = vertical ? TILE_SIZE - 1 - y : y;
      out[y * TILE_SIZE + x] = mask[sy * TILE_SIZE + sx];
    }
  }
  return out;
}

function makeFullMask(): Uint8Array {
  const m = new Uint8Array(256);
  m.fill(1);
  return m;
}

function makeSlopeMask(leftH: number, rightH: number): Uint8Array {
  const m = new Uint8Array(256);
  for (let x = 0; x < 16; x++) {
    const t = (x + 0.5) / 16;
    const h = Math.round(leftH + (rightH - leftH) * t);
    const clamped = Math.max(0, Math.min(16, h));
    for (let y = 16 - clamped; y < 16; y++) {
      m[y * 16 + x] = 1;
    }
  }
  return m;
}

function makePlatformMask(thickness: number): Uint8Array {
  const m = new Uint8Array(256);
  for (let y = 0; y < thickness; y++) {
    for (let x = 0; x < 16; x++) {
      m[y * 16 + x] = 1;
    }
  }
  return m;
}

// Well-known tile IDs
export const TILE = {
  EMPTY: 0,
  GRASS_FLAT: 1,
  DIRT_FULL: 2,
  // 45-degree slopes
  SLOPE_45_UP: 3,      // left 0 -> right 16 (angle 32)
  SLOPE_45_DOWN: 4,    // left 16 -> right 0 (angle 224)
  // 26.5-degree (2:1) gentle slopes
  SLOPE_26_UP_A: 5,    // left 0 -> right 8 (angle 19)
  SLOPE_26_UP_B: 6,    // left 8 -> right 16 (angle 19)
  SLOPE_26_DOWN_A: 7,  // left 16 -> right 8 (angle 237)
  SLOPE_26_DOWN_B: 8,  // left 8 -> right 0 (angle 237)
  // 14-degree (4:1) very gentle hill slopes
  SLOPE_14_UP_1: 9,    // 0 -> 4
  SLOPE_14_UP_2: 10,   // 4 -> 8
  SLOPE_14_UP_3: 11,   // 8 -> 12
  SLOPE_14_UP_4: 12,   // 12 -> 16
  SLOPE_14_DOWN_1: 13, // 16 -> 12
  SLOPE_14_DOWN_2: 14, // 12 -> 8
  SLOPE_14_DOWN_3: 15, // 8 -> 4
  SLOPE_14_DOWN_4: 16, // 4 -> 0
  // One-way platforms & bridges
  PLATFORM_GRASS: 17,
  BRIDGE_LOG: 18,
  CHECKERED_WALL: 19,
  // Dynamic loop / curve tiles start at ID 32
  DYNAMIC_START: 32,
} as const;

export class TileRegistry {
  private tiles = new Map<number, TileDef>();
  private nextDynamicId: number = TILE.DYNAMIC_START;

  constructor() {
    this.registerBuiltins();
  }

  private registerBuiltins(): void {
    // 0: Empty
    this.register(createTileFromMask(TILE.EMPTY, 'empty', 'empty', 0, new Uint8Array(256), false));
    // 1: Flat grass (blocco pieno, angolo segnalato)
    this.register(createTileFromMask(TILE.GRASS_FLAT, 'solid', 'grass_flat', 0, makeFullMask(), true, true));
    // 2: Full checkered dirt (blocco pieno, angolo segnalato)
    this.register(createTileFromMask(TILE.DIRT_FULL, 'solid', 'dirt_full', 0, makeFullMask(), false, true));

    // 45° slopes (angle 32 up, 224 down)
    this.register(createTileFromMask(TILE.SLOPE_45_UP, 'solid', 'grass_slope', 32, makeSlopeMask(0, 16), true));
    this.register(createTileFromMask(TILE.SLOPE_45_DOWN, 'solid', 'grass_slope', 224, makeSlopeMask(16, 0), true));

    // 26.5° (2:1) slopes (atan(0.5) = 26.56° -> byte angle ~19, down ~237)
    const ang26 = radToByteAngle(Math.atan2(8, 16));
    const ang26Down = (256 - ang26) & 0xff;
    this.register(createTileFromMask(TILE.SLOPE_26_UP_A, 'solid', 'grass_slope', ang26, makeSlopeMask(0, 8), true));
    this.register(createTileFromMask(TILE.SLOPE_26_UP_B, 'solid', 'grass_slope', ang26, makeSlopeMask(8, 16), true));
    this.register(createTileFromMask(TILE.SLOPE_26_DOWN_A, 'solid', 'grass_slope', ang26Down, makeSlopeMask(16, 8), true));
    this.register(createTileFromMask(TILE.SLOPE_26_DOWN_B, 'solid', 'grass_slope', ang26Down, makeSlopeMask(8, 0), true));

    // 14° (4:1) slopes (atan(0.25) = 14.04° -> byte angle ~10, down ~246)
    const ang14 = radToByteAngle(Math.atan2(4, 16));
    const ang14Down = (256 - ang14) & 0xff;
    this.register(createTileFromMask(TILE.SLOPE_14_UP_1, 'solid', 'grass_slope', ang14, makeSlopeMask(0, 4), true));
    this.register(createTileFromMask(TILE.SLOPE_14_UP_2, 'solid', 'grass_slope', ang14, makeSlopeMask(4, 8), true));
    this.register(createTileFromMask(TILE.SLOPE_14_UP_3, 'solid', 'grass_slope', ang14, makeSlopeMask(8, 12), true));
    this.register(createTileFromMask(TILE.SLOPE_14_UP_4, 'solid', 'grass_slope', ang14, makeSlopeMask(12, 16), true));
    this.register(createTileFromMask(TILE.SLOPE_14_DOWN_1, 'solid', 'grass_slope', ang14Down, makeSlopeMask(16, 12), true));
    this.register(createTileFromMask(TILE.SLOPE_14_DOWN_2, 'solid', 'grass_slope', ang14Down, makeSlopeMask(12, 8), true));
    this.register(createTileFromMask(TILE.SLOPE_14_DOWN_3, 'solid', 'grass_slope', ang14Down, makeSlopeMask(8, 4), true));
    this.register(createTileFromMask(TILE.SLOPE_14_DOWN_4, 'solid', 'grass_slope', ang14Down, makeSlopeMask(4, 0), true));

    // One-way platform & bridge
    this.register(createTileFromMask(TILE.PLATFORM_GRASS, 'top_only', 'platform', 0, makePlatformMask(8), true));
    this.register(createTileFromMask(TILE.BRIDGE_LOG, 'top_only', 'bridge', 0, makePlatformMask(10), false));
    this.register(createTileFromMask(TILE.CHECKERED_WALL, 'solid', 'checkered_wall', 0, makeFullMask(), false, true));
  }

  register(def: TileDef): void {
    this.tiles.set(def.id, def);
  }

  /** Tile capovolte già costruite, per id con i bit dei capovolgimenti. */
  private flipped = new Map<number, TileDef>();
  /**
   * Tile dinamiche per contenuto: una tile identica riusa l'id. L'editor ristampa tutti i loop a ogni modifica, e senza
   * questo gli id crescerebbero fino al limite.
   */
  private customByContent = new Map<string, number>();

  private customContentKey(
    kind: NonEmptyTileKind,
    angle: number,
    visual: TileVisualType,
    hasGrassTop: boolean,
    flagged: boolean,
    maskHex: string
  ): string {
    return `${kind}|${angle & 0xff}|${visual}|${hasGrassTop ? 1 : 0}|${flagged ? 1 : 0}|${maskHex}`;
  }

  private normalizeMask(mask: Uint8Array): Uint8Array {
    const copy = new Uint8Array(TILE_SIZE * TILE_SIZE);
    const len = Math.min(copy.length, mask.length);
    for (let i = 0; i < len; i++) copy[i] = mask[i] ? 1 : 0;
    return copy;
  }

  /** Trova il primo id libero in `DYNAMIC_START..TILE_BASE_MASK` (con wrap), così un id alto da JSON (es. 16383) non blocca i loop. */
  private allocDynamicId(): number {
    const min = TILE.DYNAMIC_START;
    const span = TILE_BASE_MASK - min + 1;
    const start = Math.max(min, Math.min(TILE_BASE_MASK, this.nextDynamicId));
    for (let i = 0; i < span; i++) {
      const candidate = min + ((start - min + i) % span);
      if (!this.tiles.has(candidate)) {
        this.nextDynamicId = candidate + 1 > TILE_BASE_MASK ? min : candidate + 1;
        return candidate;
      }
    }
    throw new Error(`troppe tile in un livello: tutti gli id ${min}..${TILE_BASE_MASK} sono occupati`);
  }

  /**
   * Registers a custom 16x16 tile from an exact mask & byte angle (used for mathematically exact 360° loops, curves and custom JSON tiles).
   */
  registerCustomTile(
    mask: Uint8Array,
    angle: number,
    visual: TileVisualType = 'loop_curve',
    hasGrassTop = false,
    flagged = false,
    kind: NonEmptyTileKind = 'solid'
  ): number {
    const clean = this.normalizeMask(mask);
    const key = this.customContentKey(kind, angle, visual, hasGrassTop, flagged, encodeTileMask(clean));
    const known = this.customByContent.get(key);
    if (known !== undefined) return known;
    const id = this.allocDynamicId();
    this.register(createTileFromMask(id, kind, visual, angle, clean, hasGrassTop, flagged));
    this.customByContent.set(key, id);
    return id;
  }

  /**
   * Registra una tile con maschera propria a un id fissato (`32..16383`), usato al caricamento di un livello JSON.
   * Aggiorna il contatore degli id dinamici così le tile generate dopo (loop, curve) non sovrascrivono mai l'id.
   */
  registerCustomTileWithId(
    id: number,
    mask: Uint8Array,
    angle: number,
    visual: TileVisualType = 'loop_curve',
    hasGrassTop = false,
    flagged = false,
    kind: NonEmptyTileKind = 'solid'
  ): TileDef {
    if (!Number.isInteger(id) || id < TILE.DYNAMIC_START || id > TILE_BASE_MASK) {
      throw new Error(`id tile custom fuori intervallo: ${id} (atteso ${TILE.DYNAMIC_START}..${TILE_BASE_MASK})`);
    }
    const clean = this.normalizeMask(mask);
    const def = createTileFromMask(id, kind, visual, angle, clean, hasGrassTop, flagged);
    this.register(def);
    this.flipped.delete(id | TILE_FLIP_H);
    this.flipped.delete(id | TILE_FLIP_V);
    this.flipped.delete(id | TILE_FLIP_H | TILE_FLIP_V);
    if (id >= this.nextDynamicId) {
      this.nextDynamicId = id + 1 > TILE_BASE_MASK ? TILE.DYNAMIC_START : id + 1;
    }
    const key = this.customContentKey(kind, angle, visual, hasGrassTop, flagged, encodeTileMask(clean));
    if (!this.customByContent.has(key)) this.customByContent.set(key, id);
    return def;
  }

  /** Le tile di serie, dritte e capovolte, per contenuto. */
  private stockByContent: Map<string, number> | null = null;

  /**
   * Id della stessa tile con l'angolo segnalato (`flagged`) o senza. Togliendo il segno a una copia di una tile di serie
   * si torna alla tile di serie con quella sagoma e quell'angolo, invece di lasciare nel livello una copia inutile.
   */
  withFlag(id: number, flagged: boolean): number {
    const def = this.get(id);
    if (def.kind === 'empty' || def.flagged === flagged) return id;
    if (!this.stockByContent) {
      this.stockByContent = new Map();
      for (const flip of [0, TILE_FLIP_H, TILE_FLIP_V, TILE_FLIP_H | TILE_FLIP_V]) {
        for (let base = 1; base < TILE.DYNAMIC_START; base++) {
          if (!this.tiles.has(base)) continue;
          const d = this.get(base | flip);
          if (d.kind === 'empty') continue;
          const key = this.customContentKey(d.kind, d.angle, d.visual, d.hasGrassTop, d.flagged, encodeTileMask(d.mask));
          if (!this.stockByContent.has(key)) this.stockByContent.set(key, base | flip);
        }
      }
    }
    const key = this.customContentKey(def.kind, def.angle, def.visual, def.hasGrassTop, flagged, encodeTileMask(def.mask));
    return this.stockByContent.get(key) ?? this.registerCustomTile(def.mask, def.angle, def.visual, def.hasGrassTop, flagged, def.kind);
  }

  /** Tutte le tile custom registrate (`id >= TILE.DYNAMIC_START`), ordinate per id. */
  getCustomTiles(): TileDef[] {
    const out: TileDef[] = [];
    for (const def of this.tiles.values()) {
      if (def.id >= TILE.DYNAMIC_START && def.id <= TILE_BASE_MASK) out.push(def);
    }
    out.sort((a, b) => a.id - b.id);
    return out;
  }

  get(id: number): TileDef {
    const direct = this.tiles.get(id);
    if (direct) return direct;
    if (id & (TILE_FLIP_H | TILE_FLIP_V)) return this.getFlipped(id);
    return this.tiles.get(TILE.EMPTY)!;
  }

  /**
   * Una tile capovolta: sagoma e angolo capovolti, stessa solidità e stesso segno; l'erba resta solo in cima. Le
   * piattaforme attraversabili si capovolgono solo in orizzontale: reggono soltanto chi arriva da sopra.
   */
  private getFlipped(id: number): TileDef {
    const cached = this.flipped.get(id);
    if (cached) return cached;
    const base = this.tiles.get(id & TILE_BASE_MASK);
    if (!base || base.kind === 'empty') return this.tiles.get(TILE.EMPTY)!;
    const h = (id & TILE_FLIP_H) !== 0;
    const v = base.kind !== 'top_only' && (id & TILE_FLIP_V) !== 0;
    const def = createTileFromMask(
      id,
      base.kind,
      base.visual,
      flippedAngle(base.angle, h, v),
      flipMask(base.mask, h, v),
      base.hasGrassTop && !v,
      base.flagged
    );
    this.flipped.set(id, def);
    return def;
  }

  all(): TileDef[] {
    return Array.from(this.tiles.values());
  }
}
