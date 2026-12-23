import { TILE_SIZE } from './constants';
import type { PlaneSwitcher, TerrainLayerTarget, TerrainMap } from './terrain';
import {
  NonEmptyTileKind,
  TILE,
  TILE_BASE_MASK,
  TILE_FLIP_H,
  TILE_FLIP_V,
  TILE_KINDS,
  TILE_VISUAL_TYPES,
  TileVisualType,
  decodeTileMask,
  encodeTileMask,
  flipTileId,
} from './tiles';

/** Misura massima in tile (larghezza o altezza) di un blocco riusabile. */
export const TILE_BLOCK_MAX_DIM = 64;
/** Numero massimo di definizioni di tile custom in un singolo blocco. */
export const TILE_BLOCK_MAX_CUSTOM_TILES = 512;
/** Numero massimo di cambi di strato A/B in un singolo blocco. */
export const TILE_BLOCK_MAX_SWITCHERS = 32;
/** Numero massimo di blocchi in una libreria serializzata. */
export const TILE_BLOCK_MAX_LIBRARY_SIZE = 64;

const VALID_KINDS = new Set<string>(TILE_KINDS);
const VALID_VISUALS = new Set<string>(TILE_VISUAL_TYPES);
const BLOCK_ID_RE = /^[a-z0-9_-]{1,40}$/;

/** Definizione portabile di una tile con maschera propria salvata dentro un blocco. */
export interface TileBlockCustomTile {
  id: number;
  angle: number;
  /** Maschera 16×16 codificata in 64 cifre esadecimali (bit 15 = x=0). */
  mask: string;
  kind?: NonEmptyTileKind;
  visual?: TileVisualType;
  flagged?: boolean;
  hasGrassTop?: boolean;
}

/** Cambio di strato A/B con coordinate in pixel relative all'angolo in alto a sinistra del blocco. */
export interface TileBlockSwitcher {
  x: number;
  y: number;
  w: number;
  h: number;
  targetLayerRight: 0 | 1;
  targetLayerLeft: 0 | 1;
  axis?: 'x' | 'y';
  mode?: 'cross' | 'set';
  targetLayerDown?: 0 | 1;
  targetLayerUp?: 0 | 1;
  groundedOnly?: boolean;
}

/**
 * Gruppo rettangolare di tile riusabile (chunk/blocco), autonomo rispetto al livello da cui è nato:
 * porta con sé le definizioni delle tile custom usate (`customTiles`), eventuali strati manuali A/B/FG
 * e i cambi di strato relativi. Zero dipendenze DOM.
 */
export interface TileBlock {
  version: 1;
  id: string;
  name: string;
  width: number;
  height: number;
  /** Griglia row-major `width * height` dello strato solid (`0` = vuoto/trasparente). */
  solid: number[];
  /** Strati manuali opzionali (`width * height`, omessi se vuoti). */
  planeA?: number[];
  planeB?: number[];
  fg?: number[];
  /** Definizioni delle tile custom (`id >= 32`) riferite dalle griglie del blocco. */
  customTiles?: TileBlockCustomTile[];
  /**
   * Oggetti (gli elenchi del formato dei livelli, posizioni in pixel dall'angolo del blocco) e loop. Il motore non li
   * guarda: li controlla e li posa l'editor (`blockLibrary.ts`).
   */
  objects?: Record<string, Array<Record<string, unknown>>>;
  loops?: TileBlockLoop[];
  /** Cambi di strato A/B relativi all'angolo in alto a sinistra del blocco. */
  switchers?: TileBlockSwitcher[];
}

/** Loop di un blocco, in tile dall'angolo in alto a sinistra. */
export interface TileBlockLoop {
  centerTx: number;
  bottomFloorTy: number;
  radiusTiles: number;
}

export interface TileBlockLibraryJSON {
  version: 1;
  blocks: TileBlock[];
}

export interface CaptureBlockOptions {
  /** Se true include anche le tile/switcher generati da `stampLoop` (default false: solo geometria manuale). */
  includeLoopTiles?: boolean;
}

export interface StampBlockOptions {
  /** Specchia il blocco in orizzontale (griglia, bit di capovolgimento delle tile e cambi di strato). */
  flipH?: boolean;
  /** Specchia il blocco in verticale (griglia, bit di capovolgimento delle tile e cambi di strato). */
  flipV?: boolean;
  /** Se true sovrascrive anche con le celle vuote (`0`) del blocco; default false (modalità timbro). */
  overwriteEmpty?: boolean;
}

export interface StampBlockResult {
  placedTiles: number;
  placedSwitchers: number;
}

function cleanBlockId(raw: unknown, fallback = 'block'): string {
  if (typeof raw !== 'string') return fallback;
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return slug && BLOCK_ID_RE.test(slug) ? slug : fallback;
}

function cleanBlockName(raw: unknown, fallback = 'BLOCCO'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40);
  return trimmed || fallback;
}

function hasAnyNonEmpty(grid: readonly number[] | undefined): boolean {
  if (!grid) return false;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== TILE.EMPTY) return true;
  }
  return false;
}

/** true se il blocco non contiene nessuna tile piena (su nessuno strato) né cambi di strato. */
export function isTileBlockEmpty(block: TileBlock): boolean {
  if (hasAnyNonEmpty(block.solid)) return false;
  if (hasAnyNonEmpty(block.planeA)) return false;
  if (hasAnyNonEmpty(block.planeB)) return false;
  if (hasAnyNonEmpty(block.fg)) return false;
  return (block.switchers?.length ?? 0) === 0;
}

/** Chiave di deduplica per contenuto di una tile custom (coerente con `TileRegistry`). */
export function tileBlockCustomKey(ct: TileBlockCustomTile): string {
  const kind = ct.kind ?? 'solid';
  const angle = ct.angle & 0xff;
  const visual = ct.visual ?? 'loop_curve';
  const grass = ct.hasGrassTop ? 1 : 0;
  const flagged = ct.flagged ? 1 : 0;
  return `${kind}|${angle}|${visual}|${grass}|${flagged}|${ct.mask.toLowerCase()}`;
}

function remapGridIds(grid: number[], remap: ReadonlyMap<number, number>): void {
  for (let i = 0; i < grid.length; i++) {
    const raw = grid[i];
    if (raw === TILE.EMPTY) continue;
    const base = raw & TILE_BASE_MASK;
    if (base < TILE.DYNAMIC_START) continue;
    const mapped = remap.get(base);
    if (mapped === undefined) {
      grid[i] = TILE.EMPTY;
    } else {
      grid[i] = mapped | (raw & (TILE_FLIP_H | TILE_FLIP_V));
    }
  }
}

/**
 * Cattura un gruppo rettangolare di tile da un `TerrainMap` come `TileBlock` autonomo.
 * Le tile custom riferite (`id >= 32`) vengono salvate nel blocco con id locali canonici a partire da `32`
 * (conservando i bit di capovolgimento H/V sulle celle).
 */
export function captureTileBlock(
  terrain: TerrainMap,
  rect: { tx: number; ty: number; w: number; h: number },
  meta: { id: string; name: string },
  opts: CaptureBlockOptions = {}
): TileBlock {
  const width = Math.max(1, Math.min(TILE_BLOCK_MAX_DIM, Math.floor(rect.w)));
  const height = Math.max(1, Math.min(TILE_BLOCK_MAX_DIM, Math.floor(rect.h)));
  const tx0 = Math.floor(rect.tx);
  const ty0 = Math.floor(rect.ty);
  const includeLoop = opts.includeLoopTiles === true;
  const len = width * height;

  const solid = new Array<number>(len).fill(TILE.EMPTY);
  const planeA = new Array<number>(len).fill(TILE.EMPTY);
  const planeB = new Array<number>(len).fill(TILE.EMPTY);
  const fg = new Array<number>(len).fill(TILE.EMPTY);

  const referencedCustom = new Set<number>();
  let anyA = false;
  let anyB = false;
  let anyFg = false;

  const track = (id: number): void => {
    const base = id & TILE_BASE_MASK;
    if (base >= TILE.DYNAMIC_START) referencedCustom.add(base);
  };

  for (let y = 0; y < height; y++) {
    const wy = ty0 + y;
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const wx = tx0 + x;
      if (!terrain.inBounds(wx, wy)) continue;
      const dst = rowOff + x;

      const s = terrain.getLayerTileId(wx, wy, 'solid');
      if (s !== TILE.EMPTY) {
        solid[dst] = s;
        track(s);
      }

      if (includeLoop || !terrain.isLoopOwned(wx, wy, 'planeA')) {
        const a = terrain.getLayerTileId(wx, wy, 'planeA');
        if (a !== TILE.EMPTY) {
          planeA[dst] = a;
          anyA = true;
          track(a);
        }
      }

      if (includeLoop || !terrain.isLoopOwned(wx, wy, 'planeB')) {
        const b = terrain.getLayerTileId(wx, wy, 'planeB');
        if (b !== TILE.EMPTY) {
          planeB[dst] = b;
          anyB = true;
          track(b);
        }
      }

      if (includeLoop || !terrain.isLoopOwned(wx, wy, 'fg')) {
        const f = terrain.getLayerTileId(wx, wy, 'fg');
        if (f !== TILE.EMPTY) {
          fg[dst] = f;
          anyFg = true;
          track(f);
        }
      }
    }
  }

  // Rimappa gli id dinamici in id locali canonici 32, 33, ... così il blocco è portabile e deduplicato.
  const customTiles: TileBlockCustomTile[] = [];
  const remap = new Map<number, number>();
  const sortedBase = Array.from(referencedCustom).sort((a, b) => a - b);
  const byContent = new Map<string, number>();
  let nextLocalId: number = TILE.DYNAMIC_START;

  for (const oldId of sortedBase) {
    const def = terrain.registry.get(oldId);
    if (def.kind === 'empty' || def.id !== oldId) continue;
    const entry: TileBlockCustomTile = {
      id: nextLocalId,
      angle: def.angle & 0xff,
      mask: encodeTileMask(def.mask),
    };
    if (def.kind !== 'solid') entry.kind = def.kind;
    if (def.visual !== 'loop_curve') entry.visual = def.visual;
    if (def.flagged) entry.flagged = true;
    if (def.hasGrassTop) entry.hasGrassTop = true;

    const key = tileBlockCustomKey(entry);
    const existing = byContent.get(key);
    if (existing !== undefined) {
      remap.set(oldId, existing);
      continue;
    }
    if (customTiles.length >= TILE_BLOCK_MAX_CUSTOM_TILES) continue;
    byContent.set(key, nextLocalId);
    remap.set(oldId, nextLocalId);
    customTiles.push(entry);
    nextLocalId++;
  }

  if (referencedCustom.size > 0) {
    remapGridIds(solid, remap);
    if (anyA) remapGridIds(planeA, remap);
    if (anyB) remapGridIds(planeB, remap);
    if (anyFg) remapGridIds(fg, remap);
  }
  anyA = anyA && hasAnyNonEmpty(planeA);
  anyB = anyB && hasAnyNonEmpty(planeB);
  anyFg = anyFg && hasAnyNonEmpty(fg);

  // Cattura i cambi di strato il cui centro cade nel rettangolo in pixel del blocco.
  const px0 = tx0 * TILE_SIZE;
  const py0 = ty0 * TILE_SIZE;
  const px1 = (tx0 + width) * TILE_SIZE;
  const py1 = (ty0 + height) * TILE_SIZE;
  const switchers: TileBlockSwitcher[] = [];

  for (const sw of terrain.switchers) {
    if (!includeLoop && sw.fromLoop) continue;
    const cx = sw.x + sw.w * 0.5;
    const cy = sw.y + sw.h * 0.5;
    if (cx < px0 || cx >= px1 || cy < py0 || cy >= py1) continue;
    if (switchers.length >= TILE_BLOCK_MAX_SWITCHERS) break;
    const item: TileBlockSwitcher = {
      x: Math.round(sw.x - px0),
      y: Math.round(sw.y - py0),
      w: Math.round(sw.w),
      h: Math.round(sw.h),
      targetLayerRight: sw.targetLayerRight === 1 ? 1 : 0,
      targetLayerLeft: sw.targetLayerLeft === 1 ? 1 : 0,
    };
    if (sw.axis === 'y') item.axis = 'y';
    if (sw.mode === 'set') item.mode = 'set';
    if (sw.targetLayerDown !== undefined) item.targetLayerDown = sw.targetLayerDown === 1 ? 1 : 0;
    if (sw.targetLayerUp !== undefined) item.targetLayerUp = sw.targetLayerUp === 1 ? 1 : 0;
    if (sw.groundedOnly) item.groundedOnly = true;
    switchers.push(item);
  }

  return {
    version: 1,
    id: cleanBlockId(meta.id),
    name: cleanBlockName(meta.name),
    width,
    height,
    solid,
    ...(anyA ? { planeA } : {}),
    ...(anyB ? { planeB } : {}),
    ...(anyFg ? { fg } : {}),
    ...(customTiles.length > 0 ? { customTiles } : {}),
    ...(switchers.length > 0 ? { switchers } : {}),
  };
}

function transformGrid(
  src: readonly number[],
  width: number,
  height: number,
  flipH: boolean,
  flipV: boolean,
  topOnlyCustomIds: ReadonlySet<number>
): number[] {
  const out = new Array<number>(width * height).fill(TILE.EMPTY);
  for (let y = 0; y < height; y++) {
    const dy = flipV ? height - 1 - y : y;
    const srcRow = y * width;
    const dstRow = dy * width;
    for (let x = 0; x < width; x++) {
      const id = src[srcRow + x];
      if (id === TILE.EMPTY) continue;
      const dx = flipH ? width - 1 - x : x;
      const base = id & TILE_BASE_MASK;
      // Le piattaforme attraversabili (top_only) si capovolgono solo in orizzontale (SPG / tiles.ts).
      const isTopOnly =
        base === TILE.PLATFORM_GRASS || base === TILE.BRIDGE_LOG || topOnlyCustomIds.has(base);
      out[dstRow + dx] = flipTileId(id, flipH, flipV && !isTopOnly);
    }
  }
  return out;
}

function transformSwitcher(
  sw: TileBlockSwitcher,
  blockWpx: number,
  blockHpx: number,
  flipH: boolean,
  flipV: boolean
): TileBlockSwitcher {
  const out: TileBlockSwitcher = { ...sw };
  if (flipH) {
    out.x = Math.round(blockWpx - (sw.x + sw.w));
    if (out.mode !== 'set' && (out.axis ?? 'x') === 'x') {
      const prevR = out.targetLayerRight;
      out.targetLayerRight = out.targetLayerLeft;
      out.targetLayerLeft = prevR;
    }
  }
  if (flipV) {
    out.y = Math.round(blockHpx - (sw.y + sw.h));
    if (out.mode !== 'set' && out.axis === 'y') {
      const oldDown = out.targetLayerDown ?? out.targetLayerRight;
      const oldUp = out.targetLayerUp ?? out.targetLayerLeft;
      out.targetLayerDown = oldUp;
      out.targetLayerUp = oldDown;
      out.targetLayerRight = oldUp;
      out.targetLayerLeft = oldDown;
    }
  }
  return out;
}

/**
 * Restituisce una copia del blocco specchiata in orizzontale e/o verticale:
 * sposta le celle, applica i bit `TILE_FLIP_H`/`TILE_FLIP_V` alle tile e specchia posizione e direzione dei cambi di strato.
 */
export function transformTileBlock(
  block: TileBlock,
  opts: { flipH?: boolean; flipV?: boolean } = {}
): TileBlock {
  const flipH = opts.flipH === true;
  const flipV = opts.flipV === true;
  const bw = block.width * TILE_SIZE;
  const bh = block.height * TILE_SIZE;
  const topOnlyCustomIds = new Set<number>();
  for (const ct of block.customTiles ?? []) {
    if (ct.kind === 'top_only') topOnlyCustomIds.add(ct.id);
  }

  const cloneGrid = (g: readonly number[] | undefined): number[] | undefined =>
    g ? (flipH || flipV ? transformGrid(g, block.width, block.height, flipH, flipV, topOnlyCustomIds) : g.slice()) : undefined;

  return {
    version: 1,
    id: block.id,
    name: block.name,
    width: block.width,
    height: block.height,
    solid: cloneGrid(block.solid)!,
    ...(block.planeA ? { planeA: cloneGrid(block.planeA) } : {}),
    ...(block.planeB ? { planeB: cloneGrid(block.planeB) } : {}),
    ...(block.fg ? { fg: cloneGrid(block.fg) } : {}),
    ...(block.customTiles ? { customTiles: block.customTiles.map((ct) => ({ ...ct })) } : {}),
    ...(block.switchers
      ? {
          switchers: block.switchers.map((sw) =>
            flipH || flipV ? transformSwitcher(sw, bw, bh, flipH, flipV) : { ...sw }
          ),
        }
      : {}),
    // Specchiato qui resta il solo terreno: come si girano gli oggetti lo sa il gioco (`blockToRegionClip`)
    ...(block.objects && !flipH && !flipV ? { objects: structuredClone(block.objects) } : {}),
    ...(block.loops && !flipH && !flipV ? { loops: block.loops.map((l) => ({ ...l })) } : {}),
  };
}

/**
 * Posa un `TileBlock` su un `TerrainMap` con l'angolo in alto a sinistra in `(tx, ty)`.
 * Registra le eventuali `customTiles` nel registro del terreno di destinazione con deduplica per contenuto,
 * evitando ogni conflitto di id tra livelli diversi.
 */
export function stampTileBlock(
  terrain: TerrainMap,
  block: TileBlock,
  tx: number,
  ty: number,
  opts: StampBlockOptions = {}
): StampBlockResult {
  const active = opts.flipH || opts.flipV ? transformTileBlock(block, opts) : block;
  const overwriteEmpty = opts.overwriteEmpty === true;
  const originTx = Math.floor(tx);
  const originTy = Math.floor(ty);

  // Registra le tile custom del blocco nel registro del terreno bersaglio e costruisce la mappa di rimappatura.
  const idRemap = new Map<number, number>();
  for (const ct of active.customTiles ?? []) {
    const mask = decodeTileMask(ct.mask);
    if (!mask) continue;
    const targetId = terrain.registry.registerCustomTile(
      mask,
      ct.angle & 0xff,
      ct.visual ?? 'loop_curve',
      Boolean(ct.hasGrassTop),
      Boolean(ct.flagged),
      ct.kind ?? 'solid'
    );
    idRemap.set(ct.id, targetId);
  }

  let placedTiles = 0;

  const stampLayer = (grid: readonly number[] | undefined, target: TerrainLayerTarget): void => {
    if (!grid) return;
    for (let y = 0; y < active.height; y++) {
      const wy = originTy + y;
      if (wy < 0 || wy >= terrain.height) continue;
      const rowOff = y * active.width;
      for (let x = 0; x < active.width; x++) {
        const wx = originTx + x;
        if (wx < 0 || wx >= terrain.width) continue;
        const raw = grid[rowOff + x] ?? TILE.EMPTY;
        if (raw === TILE.EMPTY) {
          if (overwriteEmpty) terrain.setTile(wx, wy, TILE.EMPTY, target);
          continue;
        }
        const base = raw & TILE_BASE_MASK;
        let finalId = raw;
        if (base >= TILE.DYNAMIC_START) {
          const mapped = idRemap.get(base);
          if (mapped === undefined) {
            if (overwriteEmpty) terrain.setTile(wx, wy, TILE.EMPTY, target);
            continue;
          }
          finalId = mapped | (raw & (TILE_FLIP_H | TILE_FLIP_V));
        }
        terrain.setTile(wx, wy, finalId, target);
        placedTiles++;
      }
    }
  };

  stampLayer(active.solid, 'solid');
  stampLayer(active.planeA, 'planeA');
  stampLayer(active.planeB, 'planeB');
  stampLayer(active.fg, 'fg');

  let placedSwitchers = 0;
  const ox = originTx * TILE_SIZE;
  const oy = originTy * TILE_SIZE;
  for (const sw of active.switchers ?? []) {
    const sx = Math.round(sw.x + ox);
    const sy = Math.round(sw.y + oy);
    const cx = sx + sw.w * 0.5;
    const cy = sy + sw.h * 0.5;
    if (cx < 0 || cx >= terrain.pixelWidth || cy < 0 || cy >= terrain.pixelHeight) continue;
    const entry: Omit<PlaneSwitcher, 'fromLoop'> = {
      x: sx,
      y: sy,
      w: sw.w,
      h: sw.h,
      targetLayerRight: sw.targetLayerRight === 1 ? 1 : 0,
      targetLayerLeft: sw.targetLayerLeft === 1 ? 1 : 0,
      ...(sw.axis === 'y' ? { axis: 'y' as const } : {}),
      ...(sw.mode === 'set' ? { mode: 'set' as const } : {}),
      ...(sw.targetLayerDown !== undefined ? { targetLayerDown: sw.targetLayerDown === 1 ? 1 : 0 } : {}),
      ...(sw.targetLayerUp !== undefined ? { targetLayerUp: sw.targetLayerUp === 1 ? 1 : 0 } : {}),
      ...(sw.groundedOnly ? { groundedOnly: true } : {}),
    };
    terrain.addPlaneSwitcher(entry);
    placedSwitchers++;
  }

  return { placedTiles, placedSwitchers };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function sanitizeGrid(
  raw: unknown,
  expectedLen: number,
  validCustomIds: ReadonlySet<number>
): number[] | null {
  if (!Array.isArray(raw) || raw.length !== expectedLen) return null;
  const out = new Array<number>(expectedLen);
  for (let i = 0; i < expectedLen; i++) {
    const v = raw[i];
    if (!Number.isInteger(v) || v < 0 || v > 0xffff) return null;
    const base = v & TILE_BASE_MASK;
    if (base === TILE.EMPTY || (base >= TILE.DYNAMIC_START && !validCustomIds.has(base))) {
      // Celle vuote (anche con bit di flip) o id dinamici orfani vengono normalizzati a vuoto.
      out[i] = TILE.EMPTY;
    } else {
      out[i] = v;
    }
  }
  return out;
}

/** Valida e normalizza un blocco da JSON esterno/salvato; restituisce `null` se la struttura non è valida. */
export function sanitizeTileBlock(raw: unknown): TileBlock | null {
  if (!isRecord(raw) || raw.version !== 1) return null;
  if (!Number.isInteger(raw.width) || !Number.isInteger(raw.height)) return null;
  const width = raw.width as number;
  const height = raw.height as number;
  if (width < 1 || width > TILE_BLOCK_MAX_DIM || height < 1 || height > TILE_BLOCK_MAX_DIM) return null;

  // Valida customTiles prima delle griglie così possiamo azzerare eventuali id dinamici orfani.
  const customTiles: TileBlockCustomTile[] = [];
  const validCustomIds = new Set<number>();
  if (raw.customTiles !== undefined) {
    if (!Array.isArray(raw.customTiles)) return null;
    for (const item of raw.customTiles) {
      if (customTiles.length >= TILE_BLOCK_MAX_CUSTOM_TILES) break;
      if (!isRecord(item)) continue;
      const id = item.id;
      if (!Number.isInteger(id) || (id as number) < TILE.DYNAMIC_START || (id as number) > TILE_BASE_MASK) continue;
      if (validCustomIds.has(id as number)) continue;
      if (!isFiniteNum(item.angle)) continue;
      if (typeof item.mask !== 'string' || decodeTileMask(item.mask) === null) continue;
      validCustomIds.add(id as number);
      const entry: TileBlockCustomTile = {
        id: id as number,
        angle: Math.round(item.angle) & 0xff,
        mask: item.mask.toLowerCase(),
      };
      if (typeof item.kind === 'string' && VALID_KINDS.has(item.kind) && item.kind !== 'solid') {
        entry.kind = item.kind as NonEmptyTileKind;
      }
      if (typeof item.visual === 'string' && VALID_VISUALS.has(item.visual) && item.visual !== 'loop_curve') {
        entry.visual = item.visual as TileVisualType;
      }
      if (item.flagged === true) entry.flagged = true;
      if (item.hasGrassTop === true) entry.hasGrassTop = true;
      customTiles.push(entry);
    }
  }

  const len = width * height;
  const solid = sanitizeGrid(raw.solid, len, validCustomIds);
  if (!solid) return null;

  const parseOptionalLayer = (val: unknown): number[] | undefined | null => {
    if (val === undefined) return undefined;
    const g = sanitizeGrid(val, len, validCustomIds);
    if (!g) return null;
    return hasAnyNonEmpty(g) ? g : undefined;
  };

  const planeA = parseOptionalLayer(raw.planeA);
  if (planeA === null) return null;
  const planeB = parseOptionalLayer(raw.planeB);
  if (planeB === null) return null;
  const fg = parseOptionalLayer(raw.fg);
  if (fg === null) return null;

  // Mantieni solo le customTiles effettivamente usate dopo la validazione delle griglie.
  const usedCustom = new Set<number>();
  for (const g of [solid, planeA, planeB, fg]) {
    if (!g) continue;
    for (let i = 0; i < g.length; i++) {
      const base = g[i] & TILE_BASE_MASK;
      if (base >= TILE.DYNAMIC_START) usedCustom.add(base);
    }
  }
  const usedCustomTiles = customTiles.filter((ct) => usedCustom.has(ct.id));

  const switchers: TileBlockSwitcher[] = [];
  if (raw.switchers !== undefined) {
    if (!Array.isArray(raw.switchers)) return null;
    const maxCoord = TILE_BLOCK_MAX_DIM * TILE_SIZE * 2;
    for (const item of raw.switchers) {
      if (switchers.length >= TILE_BLOCK_MAX_SWITCHERS) break;
      if (!isRecord(item)) continue;
      if (!isFiniteNum(item.x) || !isFiniteNum(item.y) || !isFiniteNum(item.w) || !isFiniteNum(item.h)) continue;
      if (Math.abs(item.x) > maxCoord || Math.abs(item.y) > maxCoord) continue;
      const w = Math.max(4, Math.min(maxCoord, Math.round(item.w)));
      const h = Math.max(4, Math.min(maxCoord, Math.round(item.h)));
      const entry: TileBlockSwitcher = {
        x: Math.round(item.x),
        y: Math.round(item.y),
        w,
        h,
        targetLayerRight: item.targetLayerRight === 1 ? 1 : 0,
        targetLayerLeft: item.targetLayerLeft === 1 ? 1 : 0,
      };
      if (item.axis === 'y') entry.axis = 'y';
      if (item.mode === 'set') entry.mode = 'set';
      if (item.targetLayerDown === 0 || item.targetLayerDown === 1) entry.targetLayerDown = item.targetLayerDown;
      if (item.targetLayerUp === 0 || item.targetLayerUp === 1) entry.targetLayerUp = item.targetLayerUp;
      if (item.groundedOnly === true) entry.groundedOnly = true;
      switchers.push(entry);
    }
  }

  return {
    version: 1,
    id: cleanBlockId(raw.id),
    name: cleanBlockName(raw.name, `${width}x${height}`),
    width,
    height,
    solid,
    ...(planeA ? { planeA } : {}),
    ...(planeB ? { planeB } : {}),
    ...(fg ? { fg } : {}),
    ...(usedCustomTiles.length > 0 ? { customTiles: usedCustomTiles } : {}),
    ...(switchers.length > 0 ? { switchers } : {}),
  };
}

/**
 * Libreria in memoria di blocchi riusabili (zero-DOM), usabile da builder dei livelli, test ed editor.
 */
export class TileBlockLibrary {
  private blocks = new Map<string, TileBlock>();

  constructor(initial: readonly TileBlock[] = []) {
    for (const b of initial) this.register(b);
  }

  register(block: TileBlock): void {
    const clean = sanitizeTileBlock(block);
    if (!clean) throw new Error(`blocco tile non valido: ${block?.id ?? '?'}`);
    this.blocks.set(clean.id, clean);
  }

  get(id: string): TileBlock | undefined {
    const b = this.blocks.get(id);
    return b ? transformTileBlock(b) : undefined;
  }

  has(id: string): boolean {
    return this.blocks.has(id);
  }

  remove(id: string): boolean {
    return this.blocks.delete(id);
  }

  clear(): void {
    this.blocks.clear();
  }

  get size(): number {
    return this.blocks.size;
  }

  list(): TileBlock[] {
    return Array.from(this.blocks.values(), (b) => transformTileBlock(b));
  }

  stamp(
    terrain: TerrainMap,
    id: string,
    tx: number,
    ty: number,
    opts?: StampBlockOptions
  ): StampBlockResult | null {
    const b = this.blocks.get(id);
    if (!b) return null;
    return stampTileBlock(terrain, b, tx, ty, opts);
  }

  toJSON(): TileBlockLibraryJSON {
    return {
      version: 1,
      blocks: this.list(),
    };
  }

  static fromJSON(raw: unknown): TileBlockLibrary | null {
    if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.blocks)) return null;
    const lib = new TileBlockLibrary();
    for (const item of raw.blocks) {
      if (lib.size >= TILE_BLOCK_MAX_LIBRARY_SIZE) break;
      const clean = sanitizeTileBlock(item);
      if (clean && !isTileBlockEmpty(clean)) lib.register(clean);
    }
    return lib;
  }
}
