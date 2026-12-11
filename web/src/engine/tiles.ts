import { TILE_SIZE, radToByteAngle } from './constants';

export type TileKind = 'empty' | 'solid' | 'top_only';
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
  private nextDynamicId = TILE.DYNAMIC_START;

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

  /**
   * Registers a custom 16x16 tile from an exact mask & byte angle (used for mathematically exact 360° loops and quarter-pipes).
   */
  registerCustomTile(
    mask: Uint8Array,
    angle: number,
    visual: TileVisualType = 'loop_curve',
    hasGrassTop = false,
    flagged = false
  ): number {
    const key = `${angle & 0xff}|${visual}|${hasGrassTop ? 1 : 0}|${flagged ? 1 : 0}|${mask.join('')}`;
    const known = this.customByContent.get(key);
    if (known !== undefined) return known;
    const id = this.nextDynamicId++;
    if (id > TILE_BASE_MASK) throw new Error(`troppe tile in un livello: l'id ${id} supera ${TILE_BASE_MASK}`);
    this.register(createTileFromMask(id, 'solid', visual, angle, mask, hasGrassTop, flagged));
    this.customByContent.set(key, id);
    return id;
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
