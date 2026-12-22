import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import {
  TILE,
  TILE_BASE_MASK,
  TILE_FLIP_H,
  TILE_FLIP_V,
  TileRegistry,
  decodeTileMask,
} from '../engine/tiles';
import {
  TILE_BLOCK_MAX_DIM,
  TileBlock,
  TileBlockCustomTile,
  captureTileBlock,
  isTileBlockEmpty,
  sanitizeTileBlock,
  tileBlockCustomKey,
  transformTileBlock,
} from '../engine/tileBlocks';
import type { RegionClip } from './editorRegion';
import type { StorageLike } from './levelSlots';
import { LEVEL_LIMITS, OBJECT_LISTS, sanitizeLevelJSON } from './levelValidation';
import { mirrorObjectLists } from './objectRegistry';
import { getGimmickPlugin } from './plugins';

/**
 * Libreria persistente di blocchi riusabili per l'Editor (`localStorage` + export/import JSON + blocchi base).
 * Nessun uso di `Math.random`: gli id generati sono deterministici a partire da nome, timestamp e lista esistente.
 */

export const BLOCK_LIBRARY_STORAGE_KEY = 'sonic3_tile_blocks_v1';
export const MAX_SAVED_BLOCKS = 32;

export interface SavedTileBlock {
  block: TileBlock;
  savedAt: number;
  builtin?: boolean;
}

export type SaveBlockResult =
  | { ok: true; entry: SavedTileBlock; created: boolean }
  | { ok: false; reason: 'empty' | 'too_large' | 'full' | 'quota' | 'unavailable' | 'invalid' };

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

type BlockContents = Pick<TileBlock, 'objects' | 'loops'>;

/**
 * Oggetti e loop di un blocco che arriva da fuori, controllati con le stesse regole di un livello: si mettono in un
 * livello vuoto, si passa dal suo controllo e si tiene ciò che sta nel blocco. Se non si leggono resta il solo terreno.
 */
function cleanContents(raw: unknown, width: number, height: number): BlockContents {
  const r = raw as { objects?: unknown; loops?: unknown };
  const lists = r.objects && typeof r.objects === 'object' && !Array.isArray(r.objects) ? (r.objects as Record<string, unknown>) : {};
  const own = (key: string) => (Object.prototype.hasOwnProperty.call(lists, key) && Array.isArray(lists[key]) ? lists[key] : []);
  const w = Math.max(width, LEVEL_LIMITS.levelWidth[0]);
  // Una riga in più: il pavimento di un loop può stare appena sotto il blocco, come nelle zone copiate
  const h = Math.max(height + 1, LEVEL_LIMITS.levelHeight[0]);
  const level = sanitizeLevelJSON({
    version: 1,
    width: w,
    height: h,
    spawnX: 0,
    spawnY: 0,
    solidRuns: [[0, w * h]],
    loops: Array.isArray(r.loops) ? r.loops : [],
    ...Object.fromEntries(Object.keys(OBJECT_LISTS).map((key) => [key, own(key)])),
  }) as unknown as Record<string, Array<Record<string, unknown>>> | null;
  if (!level) return {};
  const objects: NonNullable<TileBlock['objects']> = {};
  for (const [key, [fx, fy]] of Object.entries(OBJECT_LISTS)) {
    const kept = (level[key] ?? []).filter((o) => {
      const x = o[fx] as number;
      const y = fy === undefined ? 0 : (o[fy] as number);
      return x >= 0 && x < width * TILE_SIZE && y >= 0 && y < height * TILE_SIZE;
    });
    if (kept.length > 0) objects[key] = kept;
  }
  const loops = (level.loops as unknown as NonNullable<TileBlock['loops']>)
    .filter((l) => l.centerTx < width && l.bottomFloorTy <= height)
    .map((l) => ({ centerTx: l.centerTx, bottomFloorTy: l.bottomFloorTy, radiusTiles: l.radiusTiles }));
  return { ...(Object.keys(objects).length > 0 ? { objects } : {}), ...(loops.length > 0 ? { loops } : {}) };
}

/** Un blocco da un file o dal browser: terreno, strati, oggetti e loop controllati; `null` se il terreno non è valido. */
export function cleanBlock(raw: unknown): TileBlock | null {
  const block = sanitizeTileBlock(raw);
  return block ? { ...block, ...cleanContents(raw, block.width, block.height) } : null;
}

/** Quanti oggetti (loop compresi) porta un blocco, o la sua copia pronta da posare. */
export function blockObjectCount(block: BlockContents): number {
  return Object.values(block.objects ?? {}).reduce((n, list) => n + list.length, 0) + (block.loops?.length ?? 0);
}

function isBlockEmpty(block: TileBlock): boolean {
  return isTileBlockEmpty(block) && blockObjectCount(block) === 0;
}

/** Genera un id deterministico e univoco per un blocco utente. */
export function makeUniqueBlockId(
  name: string,
  existingIds: ReadonlySet<string>,
  now = Date.now()
): string {
  const baseSlug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const stem = baseSlug || `blk_${Math.max(0, Math.floor(now)).toString(36)}`;
  if (!existingIds.has(stem)) return stem;
  for (let i = 2; i < 1000; i++) {
    const candidate = `${stem.slice(0, 35)}_${i}`;
    if (!existingIds.has(candidate)) return candidate;
  }
  return `blk_${Math.max(0, Math.floor(now)).toString(36)}_${existingIds.size}`;
}

/** Converte un `RegionClip` (zona selezionata nell'Editor) in un `TileBlock` autonomo, con oggetti e loop. */
export function regionClipToTileBlock(
  clip: RegionClip,
  id: string,
  name: string
): TileBlock | null {
  if (clip.w < 1 || clip.h < 1 || clip.w > TILE_BLOCK_MAX_DIM || clip.h > TILE_BLOCK_MAX_DIM) {
    return null;
  }
  const len = clip.w * clip.h;
  if (clip.solid.length !== len) return null;

  const solid = clip.solid.slice();
  const planeA = clip.planeA && clip.planeA.length === len ? clip.planeA.slice() : undefined;
  const planeB = clip.planeB && clip.planeB.length === len ? clip.planeB.slice() : undefined;
  const fg = clip.fg && clip.fg.length === len ? clip.fg.slice() : undefined;

  // Rimappa eventuali customTiles a id locali canonici 32, 33, ...
  const srcCustomById = new Map<number, TileBlockCustomTile>();
  for (const ct of clip.customTiles ?? []) srcCustomById.set(ct.id, ct);

  const referenced = new Set<number>();
  for (const g of [solid, planeA, planeB, fg]) {
    if (!g) continue;
    for (let i = 0; i < g.length; i++) {
      const base = g[i] & TILE_BASE_MASK;
      if (base >= TILE.DYNAMIC_START) referenced.add(base);
    }
  }

  const customTiles: TileBlockCustomTile[] = [];
  const remap = new Map<number, number>();
  const byContent = new Map<string, number>();
  let nextLocal: number = TILE.DYNAMIC_START;

  for (const oldId of Array.from(referenced).sort((a, b) => a - b)) {
    const ct = srcCustomById.get(oldId);
    if (!ct) continue;
    const key = tileBlockCustomKey(ct);
    const existing = byContent.get(key);
    if (existing !== undefined) {
      remap.set(oldId, existing);
      continue;
    }
    const local: TileBlockCustomTile = {
      id: nextLocal,
      angle: ct.angle & 0xff,
      mask: ct.mask.toLowerCase(),
      ...(ct.kind && ct.kind !== 'solid' ? { kind: ct.kind } : {}),
      ...(ct.visual && ct.visual !== 'loop_curve' ? { visual: ct.visual } : {}),
      ...(ct.flagged ? { flagged: true } : {}),
      ...(ct.hasGrassTop ? { hasGrassTop: true } : {}),
    };
    byContent.set(key, nextLocal);
    remap.set(oldId, nextLocal);
    customTiles.push(local);
    nextLocal++;
  }

  if (referenced.size > 0) {
    for (const g of [solid, planeA, planeB, fg]) {
      if (!g) continue;
      for (let i = 0; i < g.length; i++) {
        const raw = g[i];
        if (raw === TILE.EMPTY) continue;
        const base = raw & TILE_BASE_MASK;
        if (base < TILE.DYNAMIC_START) continue;
        const mapped = remap.get(base);
        g[i] = mapped === undefined ? TILE.EMPTY : mapped | (raw & (TILE_FLIP_H | TILE_FLIP_V));
      }
    }
  }

  const clean = cleanBlock({
    version: 1,
    id,
    name,
    width: clip.w,
    height: clip.h,
    solid,
    ...(planeA ? { planeA } : {}),
    ...(planeB ? { planeB } : {}),
    ...(fg ? { fg } : {}),
    ...(customTiles.length > 0 ? { customTiles } : {}),
    ...(clip.switchers && clip.switchers.length > 0 ? { switchers: clip.switchers.map((s) => ({ ...s })) } : {}),
    objects: clip.objects,
    loops: clip.loops,
  });
  if (!clean || isBlockEmpty(clean)) return null;
  return clean;
}

/**
 * Converte un `TileBlock` in un `RegionClip` pronto da posare nell'Editor. Specchiato (H/V) porta anche gli oggetti,
 * girati uno per uno; quelli che così non funzionano (un monitor o un loop a testa in giù) restano fuori. Con
 * `terrainOnly` porta solo il terreno.
 */
export function blockToRegionClip(
  block: TileBlock,
  opts: { flipH?: boolean; flipV?: boolean; terrainOnly?: boolean } = {}
): RegionClip {
  const active = opts.flipH || opts.flipV ? transformTileBlock(block, opts) : transformTileBlock(block);
  const contents = opts.terrainOnly ? {} : mirrorContents(block, opts.flipH === true, opts.flipV === true);
  return {
    w: active.width,
    h: active.height,
    solid: active.solid,
    ...(active.planeA ? { planeA: active.planeA } : {}),
    ...(active.planeB ? { planeB: active.planeB } : {}),
    ...(active.fg ? { fg: active.fg } : {}),
    ...(active.customTiles ? { customTiles: active.customTiles } : {}),
    ...(active.switchers ? { switchers: active.switchers } : {}),
    objects: contents.objects ?? {},
    loops: contents.loops ?? [],
  };
}

/** Il canale di un gimmick, anche quando non è scritto perché è quello di serie; undefined se non ne usa. */
function channelOf(g: Record<string, unknown>): number | undefined {
  const field = getGimmickPlugin(String(g.kind))?.config?.find((f) => f.key === 'channel');
  if (!field) return undefined;
  const set = Number((g.config as Record<string, unknown> | undefined)?.channel);
  return Math.round(Number.isFinite(set) ? set : field.default);
}

function mirrorContents(block: TileBlock, flipH: boolean, flipV: boolean): BlockContents {
  let objects = structuredClone(block.objects ?? {});
  let loops = (block.loops ?? []).map((l) => ({ ...l }));
  if (flipH) {
    objects = mirrorObjectLists(objects, 'h', block.width * TILE_SIZE);
    loops = loops.map((l) => ({ ...l, centerTx: block.width - l.centerTx }));
  }
  if (flipV) {
    // Gli interruttori restano fuori: porte e piattaforme che comandavano resterebbero ferme per sempre, quindi anche loro
    const cut = new Set((objects.pluginGimmicks ?? []).filter((g) => g.kind === 'switch').map(channelOf));
    objects = mirrorObjectLists(objects, 'v', block.height * TILE_SIZE);
    if (cut.size > 0 && objects.pluginGimmicks) objects.pluginGimmicks = objects.pluginGimmicks.filter((g) => !cut.has(channelOf(g)));
    loops = [];
  }
  return { objects, loops };
}

/** Elenco dei blocchi utente salvati, dal più recente al meno recente. Le voci corrotte vengono scartate. */
export function listSavedBlocks(storage: StorageLike | null = defaultStorage()): SavedTileBlock[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(BLOCK_LIBRARY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: SavedTileBlock[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Partial<SavedTileBlock>;
      const block = cleanBlock(rec.block);
      if (!block || isBlockEmpty(block) || seen.has(block.id)) continue;
      seen.add(block.id);
      out.push({
        block,
        savedAt: typeof rec.savedAt === 'number' && Number.isFinite(rec.savedAt) ? rec.savedAt : 0,
      });
    }
    return out.sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

function writeSavedBlocks(storage: StorageLike, entries: SavedTileBlock[]): boolean {
  try {
    storage.setItem(BLOCK_LIBRARY_STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

/** Salva un blocco nella libreria persistente (aggiornando se l'id esiste già). */
export function saveBlockToLibrary(
  block: TileBlock,
  storage: StorageLike | null = defaultStorage(),
  now = Date.now()
): SaveBlockResult {
  if (!storage) return { ok: false, reason: 'unavailable' };
  if (block.width > TILE_BLOCK_MAX_DIM || block.height > TILE_BLOCK_MAX_DIM) {
    return { ok: false, reason: 'too_large' };
  }
  const clean = cleanBlock(block);
  if (!clean) return { ok: false, reason: 'invalid' };
  if (isBlockEmpty(clean)) return { ok: false, reason: 'empty' };

  const current = listSavedBlocks(storage);
  const existing = current.find((e) => e.block.id === clean.id);
  if (!existing && current.length >= MAX_SAVED_BLOCKS) {
    return { ok: false, reason: 'full' };
  }
  const entry: SavedTileBlock = { block: clean, savedAt: now };
  const next = existing
    ? current.map((e) => (e.block.id === clean.id ? entry : e))
    : [entry, ...current];
  if (!writeSavedBlocks(storage, next)) return { ok: false, reason: 'quota' };
  return { ok: true, entry, created: !existing };
}

/** Rimuove un blocco salvato per id. */
export function deleteSavedBlock(id: string, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  const current = listSavedBlocks(storage);
  const next = current.filter((e) => e.block.id !== id);
  if (next.length === current.length) return false;
  return writeSavedBlocks(storage, next);
}

/** Serializza un elenco di blocchi in JSON portabile (`{ version: 1, blocks }`). */
export function exportBlockLibraryJSON(blocks: readonly TileBlock[]): string {
  const clean = blocks
    .map((b) => cleanBlock(b))
    .filter((b): b is TileBlock => b !== null && !isBlockEmpty(b));
  return JSON.stringify({ version: 1, blocks: clean }, null, 2);
}

export const MAX_BLOCK_IMPORT_CHARS = 2 * 1024 * 1024;

/**
 * Importa blocchi da JSON (accetta sia una libreria `{ version: 1, blocks: [...] }` sia un singolo `TileBlock`).
 * Restituisce `null` se il JSON è troppo grande, non valido o privo di blocchi validi.
 */
export function importBlockLibraryJSON(raw: string): TileBlock[] | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_BLOCK_IMPORT_CHARS) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.blocks) && obj.version === 1) {
      const out: TileBlock[] = [];
      const seen = new Set<string>();
      for (const item of obj.blocks) {
        if (out.length >= MAX_SAVED_BLOCKS) break;
        const b = cleanBlock(item);
        if (!b || isBlockEmpty(b) || seen.has(b.id)) continue;
        seen.add(b.id);
        out.push(b);
      }
      return out.length > 0 ? out : null;
    }
    const single = cleanBlock(obj);
    if (single && !isBlockEmpty(single)) return [single];
    return null;
  } catch {
    return null;
  }
}

export interface ImportBlocksReport {
  saved: number;
  renamed: number;
  skippedFull: number;
  storageError: boolean;
}

/**
 * Aggiunge blocchi importati alla libreria utente senza mai sovrascrivere blocchi già esistenti:
 * se un `id` è già occupato ne assegna uno libero con `makeUniqueBlockId`.
 */
export function importBlocksIntoLibrary(
  blocks: readonly TileBlock[],
  storage: StorageLike | null = defaultStorage(),
  now = Date.now()
): ImportBlocksReport {
  const report: ImportBlocksReport = { saved: 0, renamed: 0, skippedFull: 0, storageError: false };
  const existingIds = new Set(listSavedBlocks(storage).map((e) => e.block.id));
  for (let i = 0; i < blocks.length; i++) {
    const src = blocks[i];
    let targetId = src.id;
    if (existingIds.has(targetId)) {
      targetId = makeUniqueBlockId(src.id || src.name, existingIds, now + i);
      report.renamed++;
    }
    const res = saveBlockToLibrary({ ...src, id: targetId }, storage, now + i);
    if (res.ok) {
      existingIds.add(res.entry.block.id);
      report.saved++;
    } else if (res.reason === 'full') {
      report.skippedFull++;
    } else if (res.reason === 'quota' || res.reason === 'unavailable') {
      report.storageError = true;
      break;
    }
  }
  return report;
}

// --- Blocchi base originali pronti all'uso (generati in codice dal motore) ---

let cachedBuiltins: TileBlock[] | null = null;

function buildBuiltinTileBlocks(): TileBlock[] {
  const out: TileBlock[] = [];

  // 1. Rampa di lancio 6×3 (curva circolare tangente al pavimento)
  {
    const t = new TerrainMap(8, 5);
    t.stampLaunchRamp(0, 3, 6, 3, 'right', { hasGrassTop: true });
    out.push(captureTileBlock(t, { tx: 0, ty: 0, w: 6, h: 3 }, { id: 'builtin_ramp_launch', name: 'RAMPA LANCIO' }));
  }

  // 2. Quarter-pipe 5×4 (raggio 64 px + parete di spalla)
  {
    const t = new TerrainMap(8, 6);
    t.stampQuarterPipe(0, 4, 64, 'right', { backingTiles: 1, hasGrassTop: true });
    out.push(captureTileBlock(t, { tx: 0, ty: 0, w: 5, h: 4 }, { id: 'builtin_quarter_pipe', name: 'QUARTER-PIPE' }));
  }

  // 3. Conca half-pipe 10×4 (simmetrica con fondo piatto)
  {
    const t = new TerrainMap(12, 6);
    t.stampHalfPipe(5, 4, 48, 2, { backingTiles: 1, hasGrassTop: true, fillFloor: true });
    out.push(captureTileBlock(t, { tx: 0, ty: 1, w: 10, h: 4 }, { id: 'builtin_half_pipe', name: 'HALF-PIPE' }));
  }

  // 4. Collina dolce 14° (10×2)
  {
    const t = new TerrainMap(10, 2);
    const top = [
      TILE.SLOPE_14_UP_1,
      TILE.SLOPE_14_UP_2,
      TILE.SLOPE_14_UP_3,
      TILE.SLOPE_14_UP_4,
      TILE.GRASS_FLAT,
      TILE.GRASS_FLAT,
      TILE.SLOPE_14_DOWN_1,
      TILE.SLOPE_14_DOWN_2,
      TILE.SLOPE_14_DOWN_3,
      TILE.SLOPE_14_DOWN_4,
    ];
    for (let x = 0; x < 10; x++) {
      t.setTile(x, 0, top[x], 'solid');
      t.setTile(x, 1, TILE.DIRT_FULL, 'solid');
    }
    out.push(captureTileBlock(t, { tx: 0, ty: 0, w: 10, h: 2 }, { id: 'builtin_hill_14', name: 'COLLINA 14°' }));
  }

  // 5. Cavalcavia dual-plane A/B (10×7): ingresso/uscita solidi alle estremità (riga 2), campata su Piano B (colonne 1..8),
  //    corsia bassa su Piano A (riga 6, luce libera 48 px > altezza eroe), pilastri FG e 4 switcher.
  {
    const t = new TerrainMap(10, 7);
    t.setTile(0, 2, TILE.GRASS_FLAT, 'solid');
    t.setTile(9, 2, TILE.GRASS_FLAT, 'solid');
    for (let x = 1; x <= 8; x++) t.setTile(x, 2, TILE.GRASS_FLAT, 'planeB');
    for (let x = 0; x < 10; x++) t.setTile(x, 6, TILE.GRASS_FLAT, 'planeA');
    for (let y = 3; y <= 5; y++) {
      t.setTile(2, y, TILE.CHECKERED_WALL, 'fg');
      t.setTile(7, y, TILE.CHECKERED_WALL, 'fg');
    }
    // Switcher corsia alta (sopra le tile solide d'ingresso/uscita): entra → Piano B (1), esce → Piano A (0)
    t.addPlaneSwitcher({ x: 0, y: 0, w: 16, h: 32, targetLayerRight: 1, targetLayerLeft: 0 });
    t.addPlaneSwitcher({ x: 9 * TILE_SIZE, y: 0, w: 16, h: 32, targetLayerRight: 0, targetLayerLeft: 1 });
    // Switcher corsia bassa: assicura Piano A (0) passando sotto
    t.addPlaneSwitcher({ x: 0, y: 56, w: 16, h: 40, targetLayerRight: 0, targetLayerLeft: 0, mode: 'set' });
    t.addPlaneSwitcher({ x: 9 * TILE_SIZE, y: 56, w: 16, h: 40, targetLayerRight: 0, targetLayerLeft: 0, mode: 'set' });
    out.push(captureTileBlock(t, { tx: 0, ty: 0, w: 10, h: 7 }, { id: 'builtin_overpass_ab', name: 'INCROCIO A/B' }));
  }

  // 6. Piattaforme a gradini (6×4)
  {
    const t = new TerrainMap(6, 4);
    for (let x = 0; x < 6; x++) t.setTile(x, 3, TILE.GRASS_FLAT, 'solid');
    for (let x = 0; x < 3; x++) t.setTile(x, 1, TILE.PLATFORM_GRASS, 'solid');
    for (let x = 3; x < 6; x++) t.setTile(x, 0, TILE.PLATFORM_GRASS, 'solid');
    out.push(captureTileBlock(t, { tx: 0, ty: 0, w: 6, h: 4 }, { id: 'builtin_steps', name: 'GRADINI' }));
  }

  return out;
}

/** Restituisce copie fresche dei blocchi base pronti all'uso. */
export function getBuiltinTileBlocks(): TileBlock[] {
  if (!cachedBuiltins) cachedBuiltins = buildBuiltinTileBlocks();
  return cachedBuiltins.map((b) => transformTileBlock(b));
}

/**
 * Anteprima PNG miniaturizzata del blocco (mostra le maschere 16×16 reali, inclusi curve custom e strati A/B).
 * Restituisce `''` fuori dal browser (es. nei test Node).
 */
export function renderBlockThumbnail(block: TileBlock, maxW = 64, maxH = 36): string {
  if (typeof document === 'undefined') return '';
  try {
    const cv = document.createElement('canvas');
    cv.width = maxW;
    cv.height = maxH;
    const ctx = cv.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = '#0b1634';
    ctx.fillRect(0, 0, maxW, maxH);

    // Prepara un registro locale per leggere le maschere reali (anche capovolte e custom).
    const reg = new TileRegistry();
    for (const ct of block.customTiles ?? []) {
      const mask = decodeTileMask(ct.mask);
      if (!mask) continue;
      reg.registerCustomTileWithId(
        ct.id,
        mask,
        ct.angle & 0xff,
        ct.visual ?? 'loop_curve',
        Boolean(ct.hasGrassTop),
        Boolean(ct.flagged),
        ct.kind ?? 'solid'
      );
    }

    const pad = 2;
    const scale = Math.min((maxW - pad * 2) / block.width, (maxH - pad * 2) / block.height);
    const ox = Math.floor((maxW - block.width * scale) / 2);
    const oy = Math.floor((maxH - block.height * scale) / 2);

    const drawGrid = (grid: readonly number[] | undefined, fillColor: string, topColor: string) => {
      if (!grid) return;
      for (let ty = 0; ty < block.height; ty++) {
        for (let tx = 0; tx < block.width; tx++) {
          const id = grid[ty * block.width + tx];
          if (id === TILE.EMPTY) continue;
          const def = reg.get(id);
          if (def.kind === 'empty') continue;
          const bx = ox + tx * scale;
          const by = oy + ty * scale;
          // Campiona la maschera 16×16 in blocchi 4×4 per disegnare curve e pendii fedelmente.
          const step = 4;
          const sub = scale / (TILE_SIZE / step);
          for (let sy = 0; sy < TILE_SIZE; sy += step) {
            for (let sx = 0; sx < TILE_SIZE; sx += step) {
              if (def.mask[(sy + 1) * TILE_SIZE + (sx + 1)] === 0) continue;
              ctx.fillStyle = def.hasGrassTop && sy === 0 ? topColor : fillColor;
              ctx.fillRect(
                Math.floor(bx + (sx / step) * sub),
                Math.floor(by + (sy / step) * sub),
                Math.max(1, Math.ceil(sub)),
                Math.max(1, Math.ceil(sub))
              );
            }
          }
        }
      }
    };

    drawGrid(block.solid, '#c07028', '#38d848');
    drawGrid(block.planeA, '#38bdf8', '#a5f3fc');
    drawGrid(block.planeB, '#c084fc', '#f0abfc');
    drawGrid(block.fg, 'rgba(74, 222, 128, 0.7)', '#bbf7d0');

    if (block.switchers && block.switchers.length > 0) {
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 1;
      for (const sw of block.switchers) {
        const sx = ox + (sw.x / TILE_SIZE) * scale;
        const sy = oy + (sw.y / TILE_SIZE) * scale;
        const swW = Math.max(2, (sw.w / TILE_SIZE) * scale);
        const swH = Math.max(2, (sw.h / TILE_SIZE) * scale);
        ctx.strokeRect(Math.floor(sx) + 0.5, Math.floor(sy) + 0.5, Math.round(swW), Math.round(swH));
      }
    }

    // Oggetti: un punto giallo dove stanno; loop: il loro cerchio
    ctx.fillStyle = '#ffe040';
    for (const [key, list] of Object.entries(block.objects ?? {})) {
      const [fx, fy] = OBJECT_LISTS[key] ?? [];
      if (!fx || !fy) continue;
      for (const o of list) {
        ctx.fillRect(Math.floor(ox + ((o[fx] as number) / TILE_SIZE) * scale), Math.floor(oy + ((o[fy] as number) / TILE_SIZE) * scale) - 1, 2, 2);
      }
    }
    ctx.strokeStyle = '#ffb040';
    for (const l of block.loops ?? []) {
      ctx.beginPath();
      ctx.arc(ox + (l.centerTx + 0.5) * scale, oy + (l.bottomFloorTy - l.radiusTiles) * scale, l.radiusTiles * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    return cv.toDataURL('image/png');
  } catch {
    return '';
  }
}
