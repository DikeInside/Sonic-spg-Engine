/**
 * Operazioni su una zona rettangolare del livello per l'Editor: selezionare, spostare,
 * copiare, incollare ed eliminare terreno e oggetti insieme.
 *
 * Lavora sul formato JSON del livello (SonicLevelJSON): l'Editor serializza, applica
 * l'operazione e ricostruisce il livello, così ogni stato derivato (loop, piattaforme,
 * boss) viene ricalcolato da zero. Logica pura, senza DOM: è testata a parte.
 */
import { TILE_SIZE } from '../engine/constants';
import type { TerrainMap } from '../engine/terrain';
import { TILE, TILE_BASE_MASK, TILE_FLIP_H, TILE_FLIP_V, type TileDef } from '../engine/tiles';
import { tileBlockCustomKey } from '../engine/tileBlocks';
import type { LoopPlacement } from './levelEmeraldCoast';
import {
  CustomTileJSON,
  PlaneSwitcherJSON,
  SonicLevelJSON,
  decodeSolidRLE,
  encodeSolidRLE,
} from './levelSerializer';
import { LEVEL_LIMITS, OBJECT_LISTS } from './levelValidation';
import { SELECTION_LIST } from './editorOps';

/** Rettangolo in tile, estremi inclusi nella larghezza/altezza. */
export interface TileRect {
  tx: number;
  ty: number;
  w: number;
  h: number;
}

type Rec = Record<string, unknown>;

/** Un oggetto di una lista del JSON. */
export interface ObjectRef {
  list: string;
  index: number;
}

/** Contenuto copiato: terreno (inclusi strati A/B/FG, tile custom e switcher), oggetti e loop. */
export interface RegionClip {
  w: number;
  h: number;
  /** Tile del terreno riga per riga (0 = vuoto). */
  solid: number[];
  /** Strati manuali opzionali riga per riga (omessi se vuoti). */
  planeA?: number[];
  planeB?: number[];
  fg?: number[];
  /** Definizioni delle tile custom riferite dalle griglie della copia. */
  customTiles?: CustomTileJSON[];
  /** Cambi di strato A/B manuali con coordinate relative all'angolo in alto a sinistra della copia. */
  switchers?: PlaneSwitcherJSON[];
  objects: Record<string, Rec[]>;
  loops: LoopPlacement[];
}

/** Liste del JSON con i nomi dei campi di posizione (x, y o null se l'oggetto occupa tutta l'altezza). */
export const REGION_LISTS: ReadonlyArray<{ list: string; xKey: string; yKey: string | null }> = Object.entries(
  OBJECT_LISTS,
).map(([list, keys]) => ({ list, xKey: keys[0], yKey: keys[1] ?? null }));

const COLLISION_LAYERS = ['solid', 'planeA', 'planeB'] as const;

/** Sagome piene, per tile: l'editor lo chiede a ogni fotogramma per tutto quello che si vede. */
const fullMasks = new WeakMap<Uint8Array, boolean>();
function isFullMask(mask: Uint8Array): boolean {
  let full = fullMasks.get(mask);
  if (full === undefined) fullMasks.set(mask, (full = mask.every((v) => v !== 0)));
  return full;
}

/**
 * Tile su cui l'angolo segnalato si può mettere e togliere: quelle con una sagoma propria. I blocchi pieni lo portano
 * già, alle piattaforme attraversabili (piane, solo da sopra) non serve, e i loop si ristampano da soli.
 */
function canFlagTile(terrain: TerrainMap, tx: number, ty: number, layer: (typeof COLLISION_LAYERS)[number]): TileDef | null {
  if (!terrain.inBounds(tx, ty) || (layer !== 'solid' && terrain.isLoopOwned(tx, ty, layer))) return null;
  const def = terrain.registry.get(terrain[layer][ty * terrain.width + tx]);
  return def.kind === 'empty' || def.kind === 'top_only' || isFullMask(def.mask) ? null : def;
}

/** Le tile della zona con una sagoma propria e l'angolo segnalato (per disegnare il segno nell'editor). */
export function flaggedTilesInRegion(terrain: TerrainMap, r: TileRect): Array<{ tx: number; ty: number }> {
  const out: Array<{ tx: number; ty: number }> = [];
  for (let ty = r.ty; ty < r.ty + r.h; ty++) {
    for (let tx = r.tx; tx < r.tx + r.w; tx++) {
      if (COLLISION_LAYERS.some((layer) => canFlagTile(terrain, tx, ty, layer)?.flagged)) out.push({ tx, ty });
    }
  }
  return out;
}

type LayerTile = { tx: number; ty: number; layer: (typeof COLLISION_LAYERS)[number] };

/** Quante tile su misura può avere al massimo il livello se queste cambiano e ogni loro id ne chiede una nuova. */
function customTilesAfter(terrain: TerrainMap, change: readonly LayerTile[]): number {
  const kept = new Set<number>();
  const renewed = new Set<number>();
  const layers = { solid: terrain.solid.slice(), planeA: terrain.planeA.slice(), planeB: terrain.planeB.slice(), fg: terrain.fgOverlay };
  for (const f of change) {
    const idx = f.ty * terrain.width + f.tx;
    renewed.add(layers[f.layer][idx]);
    layers[f.layer][idx] = TILE.EMPTY;
  }
  for (const grid of Object.values(layers)) {
    for (const id of grid) {
      if ((id & TILE_BASE_MASK) >= TILE.DYNAMIC_START) kept.add(id & TILE_BASE_MASK);
    }
  }
  return kept.size + renewed.size;
}

/**
 * Segna l'angolo delle tile della zona come «dritto» (SPG: angolo segnalato, chi le tocca usa il proprio angolo
 * arrotondato a 90°): serve ai bordi delle rampe. Se sono già tutte segnate toglie il segno. Restituisce che cosa ha
 * fatto e su quante tile; con 0 tile non cambia niente. `full`: il livello avrebbe troppe tile su misura per salvarsi
 * intero, quindi non si è toccato niente.
 */
export function toggleRegionFlag(terrain: TerrainMap, r: TileRect): { flagged: boolean; tiles: number; full?: true } {
  const found: Array<LayerTile & { flagged: boolean }> = [];
  for (const layer of COLLISION_LAYERS) {
    for (let ty = r.ty; ty < r.ty + r.h; ty++) {
      for (let tx = r.tx; tx < r.tx + r.w; tx++) {
        const def = canFlagTile(terrain, tx, ty, layer);
        if (def) found.push({ tx, ty, layer, flagged: def.flagged });
      }
    }
  }
  const flagged = found.some((f) => !f.flagged);
  const change = found.filter((f) => f.flagged !== flagged);
  if (customTilesAfter(terrain, change) > LEVEL_LIMITS.maxCustomTiles) return { flagged, tiles: 0, full: true };
  for (const f of change) {
    const id = terrain[f.layer][f.ty * terrain.width + f.tx];
    terrain.setTile(f.tx, f.ty, terrain.registry.withFlag(id, flagged), f.layer);
  }
  return { flagged, tiles: change.length };
}

/** Rettangolo normalizzato fra due angoli qualsiasi. */
export function rectFromCorners(tx0: number, ty0: number, tx1: number, ty1: number): TileRect {
  const tx = Math.min(tx0, tx1);
  const ty = Math.min(ty0, ty1);
  return { tx, ty, w: Math.abs(tx1 - tx0) + 1, h: Math.abs(ty1 - ty0) + 1 };
}

/** Taglia il rettangolo ai bordi del livello; null se ne resta fuori del tutto. */
export function clampRect(r: TileRect, width: number, height: number): TileRect | null {
  const x0 = Math.max(0, r.tx);
  const y0 = Math.max(0, r.ty);
  const x1 = Math.min(width - 1, r.tx + r.w - 1);
  const y1 = Math.min(height - 1, r.ty + r.h - 1);
  if (x1 < x0 || y1 < y0) return null;
  return { tx: x0, ty: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function lists(json: SonicLevelJSON): Rec {
  return json as unknown as Rec;
}

function listOf(json: SonicLevelJSON, key: string): Rec[] {
  const v = lists(json)[key];
  return Array.isArray(v) ? (v as Rec[]) : [];
}

/** true se il punto in pixel cade dentro la zona. Senza y conta solo la x. */
function inRect(r: TileRect, x: number, y: number | null): boolean {
  const px0 = r.tx * TILE_SIZE;
  const py0 = r.ty * TILE_SIZE;
  const inX = x >= px0 && x < px0 + r.w * TILE_SIZE;
  if (y === null) return inX;
  return inX && y >= py0 && y < py0 + r.h * TILE_SIZE;
}

/**
 * Un oggetto ad area senza y (le colonne antigravità occupano tutta l'altezza) è nella zona
 * solo se la zona copre tutta l'altezza del livello oppure tutta la sua larghezza: così una
 * zona piccola in fondo al livello non porta via o cancella una colonna intera.
 */
function areaObjectInRect(r: TileRect, o: Rec, x: number, levelHeight: number): boolean {
  if (!inRect(r, x, null)) return false;
  if (r.ty <= 0 && r.ty + r.h >= levelHeight) return true;
  const half = typeof o.width === 'number' ? o.width / 2 : 0;
  const px0 = r.tx * TILE_SIZE;
  return x - half >= px0 && x + half <= px0 + r.w * TILE_SIZE;
}

/** Un loop è nella zona solo se ci sta tutto (cerchio e base). */
function loopInRect(r: TileRect, l: LoopPlacement): boolean {
  const rad = l.radiusTiles || 8;
  const left = l.centerTx - rad - 2;
  const right = l.centerTx + rad + 2;
  const top = l.bottomFloorTy - rad * 2 - 2;
  return left >= r.tx && right < r.tx + r.w && top >= r.ty && l.bottomFloorTy <= r.ty + r.h;
}

/** Oggetti (delle liste) che cadono nella zona. */
export function objectsInRegion(json: SonicLevelJSON, r: TileRect): ObjectRef[] {
  const out: ObjectRef[] = [];
  for (const { list, xKey, yKey } of REGION_LISTS) {
    listOf(json, list).forEach((o, index) => {
      const x = o[xKey];
      if (typeof x !== 'number') return;
      if (yKey === null) {
        if (areaObjectInRect(r, o, x, json.height)) out.push({ list, index });
        return;
      }
      const y = o[yKey];
      if (typeof y === 'number' && inRect(r, x, y)) out.push({ list, index });
    });
  }
  return out;
}

function decodeLayer(runs: Array<[number, number]> | undefined, width: number, height: number): Uint16Array | null {
  if (!runs || runs.length === 0) return null;
  const buf = new Uint16Array(width * height);
  decodeSolidRLE(runs, buf);
  return buf;
}

function decodeSolid(json: SonicLevelJSON): Uint16Array {
  const solid = new Uint16Array(json.width * json.height);
  decodeSolidRLE(json.solidRuns ?? [], solid);
  return solid;
}

function hasAnyNonEmptyU16(arr: Uint16Array): boolean {
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] !== TILE.EMPTY) return true;
  }
  return false;
}

function switcherInRect(r: TileRect, sw: PlaneSwitcherJSON): boolean {
  return inRect(r, sw.x + sw.w * 0.5, sw.y + sw.h * 0.5);
}

function pruneUnusedCustomTiles(
  json: SonicLevelJSON,
  grids: ReadonlyArray<Uint16Array | null>
): void {
  if (!json.customTiles || json.customTiles.length === 0) {
    delete json.customTiles;
    return;
  }
  const used = new Set<number>();
  for (const g of grids) {
    if (!g) continue;
    for (let i = 0; i < g.length; i++) {
      const base = g[i] & TILE_BASE_MASK;
      if (base >= TILE.DYNAMIC_START) used.add(base);
    }
  }
  const kept = json.customTiles.filter((ct) => used.has(ct.id));
  if (kept.length > 0) json.customTiles = kept;
  else delete json.customTiles;
}

/** Quanti tile pieni (su solid o strati manuali A/B/FG) e quanti oggetti ci sono nella zona. */
export function countRegion(json: SonicLevelJSON, r: TileRect): { tiles: number; objects: number; loops: number } {
  const solid = decodeSolid(json);
  const planeA = decodeLayer(json.planeARuns, json.width, json.height);
  const planeB = decodeLayer(json.planeBRuns, json.width, json.height);
  const fg = decodeLayer(json.fgRuns, json.width, json.height);
  let tiles = 0;
  for (let y = r.ty; y < r.ty + r.h; y++) {
    for (let x = r.tx; x < r.tx + r.w; x++) {
      const idx = y * json.width + x;
      if (
        solid[idx] !== TILE.EMPTY ||
        (planeA !== null && planeA[idx] !== TILE.EMPTY) ||
        (planeB !== null && planeB[idx] !== TILE.EMPTY) ||
        (fg !== null && fg[idx] !== TILE.EMPTY)
      ) {
        tiles++;
      }
    }
  }
  return {
    tiles,
    objects: objectsInRegion(json, r).length,
    loops: (json.loops ?? []).filter((l) => loopInRect(r, l)).length,
  };
}

/** Copia terreno (inclusi strati A/B/FG, tile custom e switcher), oggetti e loop della zona. */
export function copyRegion(json: SonicLevelJSON, r: TileRect): RegionClip {
  const solid = decodeSolid(json);
  const srcA = decodeLayer(json.planeARuns, json.width, json.height);
  const srcB = decodeLayer(json.planeBRuns, json.width, json.height);
  const srcFg = decodeLayer(json.fgRuns, json.width, json.height);

  const tiles: number[] = [];
  const planeA: number[] = [];
  const planeB: number[] = [];
  const fg: number[] = [];
  let anyA = false;
  let anyB = false;
  let anyFg = false;
  const referencedCustom = new Set<number>();
  const track = (id: number) => {
    const base = id & TILE_BASE_MASK;
    if (base >= TILE.DYNAMIC_START) referencedCustom.add(base);
  };

  for (let y = r.ty; y < r.ty + r.h; y++) {
    for (let x = r.tx; x < r.tx + r.w; x++) {
      const idx = y * json.width + x;
      const s = solid[idx];
      tiles.push(s);
      track(s);

      const a = srcA ? srcA[idx] : TILE.EMPTY;
      planeA.push(a);
      if (a !== TILE.EMPTY) {
        anyA = true;
        track(a);
      }

      const b = srcB ? srcB[idx] : TILE.EMPTY;
      planeB.push(b);
      if (b !== TILE.EMPTY) {
        anyB = true;
        track(b);
      }

      const f = srcFg ? srcFg[idx] : TILE.EMPTY;
      fg.push(f);
      if (f !== TILE.EMPTY) {
        anyFg = true;
        track(f);
      }
    }
  }

  let customTiles: CustomTileJSON[] | undefined;
  if (referencedCustom.size > 0 && json.customTiles && json.customTiles.length > 0) {
    const picked = json.customTiles.filter((ct) => referencedCustom.has(ct.id)).map((ct) => ({ ...ct }));
    if (picked.length > 0) customTiles = picked;
  }

  const ox = r.tx * TILE_SIZE;
  const oy = r.ty * TILE_SIZE;
  const switchers = (json.switchers ?? [])
    .filter((sw) => switcherInRect(r, sw))
    .map((sw) => ({ ...sw, x: sw.x - ox, y: sw.y - oy }));

  const objects: Record<string, Rec[]> = {};
  for (const ref of objectsInRegion(json, r)) {
    const meta = REGION_LISTS.find((m) => m.list === ref.list)!;
    const copy = structuredClone(listOf(json, ref.list)[ref.index]);
    copy[meta.xKey] = (copy[meta.xKey] as number) - ox;
    if (meta.yKey) copy[meta.yKey] = (copy[meta.yKey] as number) - oy;
    (objects[ref.list] ??= []).push(copy);
  }
  const loops = (json.loops ?? [])
    .filter((l) => loopInRect(r, l))
    .map((l) => ({ centerTx: l.centerTx - r.tx, bottomFloorTy: l.bottomFloorTy - r.ty, radiusTiles: l.radiusTiles || 8 }));
  return {
    w: r.w,
    h: r.h,
    solid: tiles,
    ...(anyA ? { planeA } : {}),
    ...(anyB ? { planeB } : {}),
    ...(anyFg ? { fg } : {}),
    ...(customTiles ? { customTiles } : {}),
    ...(switchers.length > 0 ? { switchers } : {}),
    objects,
    loops,
  };
}

/** Svuota la zona: terreno (inclusi strati A/B/FG e switcher), oggetti e loop che ci stanno dentro. */
export function clearRegion(json: SonicLevelJSON, r: TileRect): void {
  const solid = decodeSolid(json);
  const planeA = decodeLayer(json.planeARuns, json.width, json.height);
  const planeB = decodeLayer(json.planeBRuns, json.width, json.height);
  const fg = decodeLayer(json.fgRuns, json.width, json.height);
  for (let y = r.ty; y < r.ty + r.h; y++) {
    for (let x = r.tx; x < r.tx + r.w; x++) {
      const idx = y * json.width + x;
      solid[idx] = TILE.EMPTY;
      if (planeA) planeA[idx] = TILE.EMPTY;
      if (planeB) planeB[idx] = TILE.EMPTY;
      if (fg) fg[idx] = TILE.EMPTY;
    }
  }
  json.solidRuns = encodeSolidRLE(solid);
  if (planeA) {
    if (hasAnyNonEmptyU16(planeA)) json.planeARuns = encodeSolidRLE(planeA);
    else delete json.planeARuns;
  }
  if (planeB) {
    if (hasAnyNonEmptyU16(planeB)) json.planeBRuns = encodeSolidRLE(planeB);
    else delete json.planeBRuns;
  }
  if (fg) {
    if (hasAnyNonEmptyU16(fg)) json.fgRuns = encodeSolidRLE(fg);
    else delete json.fgRuns;
  }
  if (json.switchers) {
    const kept = json.switchers.filter((sw) => !switcherInRect(r, sw));
    if (kept.length > 0) json.switchers = kept;
    else delete json.switchers;
  }
  pruneUnusedCustomTiles(json, [solid, planeA, planeB, fg]);

  const refs = objectsInRegion(json, r);
  for (const { list } of REGION_LISTS) {
    const drop = new Set(refs.filter((ref) => ref.list === list).map((ref) => ref.index));
    if (drop.size > 0) lists(json)[list] = listOf(json, list).filter((_, i) => !drop.has(i));
  }
  json.loops = (json.loops ?? []).filter((l) => !loopInRect(r, l));
}

/** Quello che un incolla ha dovuto lasciare fuori. */
export interface PasteReport {
  /** Oggetti, loop, tile custom o switcher oltre i limiti del formato. */
  dropped: number;
  /** Oggetti, loop o switcher che cadevano oltre i bordi del livello. */
  outside: number;
}

/**
 * Incolla con l'angolo in alto a sinistra sul tile (tx, ty). Le celle vuote della copia
 * lasciano il terreno com'è (timbro). Rimappa automaticamente eventuali `customTiles` senza
 * conflitti di id con il livello bersaglio e preserva strati A/B/FG e cambi di strato.
 * Ciò che finirebbe fuori dal livello o oltre `LEVEL_LIMITS` viene scartato e contato in `report`.
 */
export function pasteRegion(
  json: SonicLevelJSON,
  clip: RegionClip,
  tx: number,
  ty: number,
  report?: PasteReport,
): TileRect | null {
  const area = clampRect({ tx, ty, w: clip.w, h: clip.h }, json.width, json.height);
  if (!area) return null;

  const solid = decodeSolid(json);
  let planeA = decodeLayer(json.planeARuns, json.width, json.height);
  let planeB = decodeLayer(json.planeBRuns, json.width, json.height);
  let fg = decodeLayer(json.fgRuns, json.width, json.height);

  // Raccoglie gli id dinamici già occupati nel livello bersaglio e deduplica le customTiles per contenuto.
  const targetCustom: CustomTileJSON[] = (json.customTiles ?? []).map((ct) => ({ ...ct }));
  const usedIds = new Set<number>();
  const byContent = new Map<string, number>();
  for (const ct of targetCustom) {
    usedIds.add(ct.id);
    byContent.set(tileBlockCustomKey(ct), ct.id);
  }
  for (const g of [solid, planeA, planeB, fg]) {
    if (!g) continue;
    for (let i = 0; i < g.length; i++) {
      const base = g[i] & TILE_BASE_MASK;
      if (base >= TILE.DYNAMIC_START) usedIds.add(base);
    }
  }

  let nextFreeId: number = TILE.DYNAMIC_START;
  const allocFreeId = (): number | null => {
    const span = TILE_BASE_MASK - TILE.DYNAMIC_START + 1;
    for (let i = 0; i < span; i++) {
      const candidate = TILE.DYNAMIC_START + ((nextFreeId - TILE.DYNAMIC_START + i) % span);
      if (!usedIds.has(candidate)) {
        nextFreeId = candidate + 1 > TILE_BASE_MASK ? TILE.DYNAMIC_START : candidate + 1;
        return candidate;
      }
    }
    return null;
  };

  const hasClipCustomDefs = Array.isArray(clip.customTiles) && clip.customTiles.length > 0;
  const customRemap = new Map<number, number>();
  if (hasClipCustomDefs) {
    for (const ct of clip.customTiles!) {
      const key = tileBlockCustomKey(ct);
      const existing = byContent.get(key);
      if (existing !== undefined) {
        customRemap.set(ct.id, existing);
        continue;
      }
      if (targetCustom.length >= LEVEL_LIMITS.maxCustomTiles) {
        if (report) report.dropped++;
        continue;
      }
      const id = allocFreeId();
      if (id === null) {
        if (report) report.dropped++;
        continue;
      }
      const added: CustomTileJSON = { ...ct, id };
      targetCustom.push(added);
      usedIds.add(id);
      byContent.set(key, id);
      customRemap.set(ct.id, id);
    }
  }

  const resolveId = (raw: number): number => {
    if (raw === TILE.EMPTY) return TILE.EMPTY;
    const base = raw & TILE_BASE_MASK;
    if (base < TILE.DYNAMIC_START) return raw;
    if (hasClipCustomDefs) {
      const mapped = customRemap.get(base);
      return mapped === undefined ? TILE.EMPTY : mapped | (raw & (TILE_FLIP_H | TILE_FLIP_V));
    }
    return usedIds.has(base) ? raw : TILE.EMPTY;
  };

  const stampLayer = (src: readonly number[] | undefined, dst: Uint16Array): void => {
    if (!src) return;
    for (let y = 0; y < clip.h; y++) {
      const wy = ty + y;
      if (wy < 0 || wy >= json.height) continue;
      for (let x = 0; x < clip.w; x++) {
        const wx = tx + x;
        if (wx < 0 || wx >= json.width) continue;
        const id = resolveId(src[y * clip.w + x]);
        if (id === TILE.EMPTY) continue;
        dst[wy * json.width + wx] = id;
      }
    }
  };

  stampLayer(clip.solid, solid);
  json.solidRuns = encodeSolidRLE(solid);

  if (clip.planeA) {
    planeA ??= new Uint16Array(json.width * json.height);
    stampLayer(clip.planeA, planeA);
    if (hasAnyNonEmptyU16(planeA)) json.planeARuns = encodeSolidRLE(planeA);
  }
  if (clip.planeB) {
    planeB ??= new Uint16Array(json.width * json.height);
    stampLayer(clip.planeB, planeB);
    if (hasAnyNonEmptyU16(planeB)) json.planeBRuns = encodeSolidRLE(planeB);
  }
  if (clip.fg) {
    fg ??= new Uint16Array(json.width * json.height);
    stampLayer(clip.fg, fg);
    if (hasAnyNonEmptyU16(fg)) json.fgRuns = encodeSolidRLE(fg);
  }

  if (targetCustom.length > 0) {
    json.customTiles = targetCustom;
    pruneUnusedCustomTiles(json, [solid, planeA, planeB, fg]);
  }

  const ox = tx * TILE_SIZE;
  const oy = ty * TILE_SIZE;
  const maxX = json.width * TILE_SIZE;
  const maxY = json.height * TILE_SIZE;

  if (clip.switchers && clip.switchers.length > 0) {
    const swList = json.switchers ? [...json.switchers] : [];
    for (const sw of clip.switchers) {
      const nx = Math.round(sw.x + ox);
      const ny = Math.round(sw.y + oy);
      const cx = nx + sw.w * 0.5;
      const cy = ny + sw.h * 0.5;
      if (cx < 0 || cx >= maxX || cy < 0 || cy >= maxY) {
        if (report) report.outside++;
        continue;
      }
      if (swList.length >= LEVEL_LIMITS.maxSwitchers) {
        if (report) report.dropped++;
        continue;
      }
      swList.push({ ...sw, x: nx, y: ny });
    }
    if (swList.length > 0) json.switchers = swList;
  }

  for (const [list, items] of Object.entries(clip.objects)) {
    const meta = REGION_LISTS.find((m) => m.list === list);
    if (!meta) continue;
    const target = listOf(json, list);
    for (const item of items) {
      const o = structuredClone(item);
      const x = (o[meta.xKey] as number) + ox;
      const y = meta.yKey ? (o[meta.yKey] as number) + oy : 0;
      if (x < 0 || x >= maxX || y < 0 || y >= maxY) {
        if (report) report.outside++;
        continue;
      }
      if (target.length >= LEVEL_LIMITS.maxObjectsPerList) {
        if (report) report.dropped++;
        continue;
      }
      o[meta.xKey] = x;
      if (meta.yKey) o[meta.yKey] = y;
      target.push(o);
    }
    lists(json)[list] = target;
  }
  const loops = json.loops ?? [];
  for (const l of clip.loops) {
    const placed = { centerTx: l.centerTx + tx, bottomFloorTy: l.bottomFloorTy + ty, radiusTiles: l.radiusTiles };
    const rad = placed.radiusTiles;
    const wide = placed.centerTx - rad - 2 < 0 || placed.centerTx + rad + 2 >= json.width;
    if (wide || placed.bottomFloorTy - rad * 2 - 2 < 0 || placed.bottomFloorTy >= json.height) {
      if (report) report.outside++;
      continue;
    }
    if (loops.length >= LEVEL_LIMITS.maxLoops) {
      if (report) report.dropped++;
      continue;
    }
    loops.push(placed);
  }
  json.loops = loops;
  return area;
}

/**
 * Limita lo spostamento perché la zona resti dentro il livello. Una zona che già sporge
 * (una copia incollata vicino al bordo) può restare dov'è ma non uscire di più.
 */
export function clampRegionDelta(
  r: TileRect,
  dtx: number,
  dty: number,
  width: number,
  height: number,
): { dtx: number; dty: number } {
  const nx = Math.max(Math.min(0, r.tx), Math.min(Math.max(width - r.w, r.tx), r.tx + dtx));
  const ny = Math.max(Math.min(0, r.ty), Math.min(Math.max(height - r.h, r.ty), r.ty + dty));
  return { dtx: nx - r.tx, dty: ny - r.ty };
}

/**
 * Sposta tutta la zona di (dtx, dty) tile: terreno, oggetti, loop e, se ci sono dentro,
 * anche partenza, boss, capsula e cartello di fine atto. Lo spostamento si ferma ai bordi
 * del livello, così non si perde niente.
 */
export function moveRegion(json: SonicLevelJSON, r: TileRect, dtx: number, dty: number): TileRect | null {
  ({ dtx, dty } = clampRegionDelta(r, dtx, dty, json.width, json.height));
  if (dtx === 0 && dty === 0) return r;
  const clip = copyRegion(json, r);
  const dx = dtx * TILE_SIZE;
  const dy = dty * TILE_SIZE;
  const maxX = json.width * TILE_SIZE - 1;
  const maxY = json.height * TILE_SIZE - 1;
  const clampX = (v: number) => Math.max(0, Math.min(maxX, v));
  const clampY = (v: number) => Math.max(0, Math.min(maxY, v));

  // Gli elementi unici si spostano insieme alla zona, non si copiano.
  if (inRect(r, json.spawnX, json.spawnY)) {
    json.spawnX = clampX(json.spawnX + dx);
    json.spawnY = clampY(json.spawnY + dy);
  }
  const boss = json.boss;
  if (boss && inRect(r, boss.homeX, boss.homeY)) {
    boss.homeX = clampX(boss.homeX + dx);
    boss.homeY = clampY(boss.homeY + dy);
    boss.arenaMinX = clampX(boss.arenaMinX + dx);
    boss.arenaMaxX = clampX(boss.arenaMaxX + dx);
    boss.triggerX = clampX(boss.triggerX + dx);
  }
  if (json.capsule && inRect(r, json.capsule.x, json.capsule.y)) {
    json.capsule = { x: clampX(json.capsule.x + dx), y: clampY(json.capsule.y + dy) };
  }
  const sp = json.signpost;
  if (sp && inRect(r, sp.x, sp.y)) {
    sp.x = clampX(sp.x + dx);
    sp.y = clampY(sp.y + dy);
    if (typeof sp.groundY === 'number') sp.groundY = clampY(sp.groundY + dy);
  }

  clearRegion(json, r);
  return pasteRegion(json, clip, r.tx + dtx, r.ty + dty);
}

/** Elimina dalla zona solo gli oggetti, lasciando il terreno. */
export function deleteObjectsInRegion(json: SonicLevelJSON, r: TileRect): number {
  const refs = objectsInRegion(json, r);
  for (const { list } of REGION_LISTS) {
    const drop = new Set(refs.filter((ref) => ref.list === list).map((ref) => ref.index));
    if (drop.size > 0) lists(json)[list] = listOf(json, list).filter((_, i) => !drop.has(i));
  }
  return refs.length;
}

/** true se la copia non contiene nulla (nessuna tile su nessun piano, nessuno switcher, nessun oggetto o loop). */
export function isClipEmpty(clip: RegionClip): boolean {
  const emptyGrid = (g: readonly number[] | undefined) => !g || g.every((id) => id === TILE.EMPTY);
  return (
    emptyGrid(clip.solid) &&
    emptyGrid(clip.planeA) &&
    emptyGrid(clip.planeB) &&
    emptyGrid(clip.fg) &&
    (clip.switchers?.length ?? 0) === 0 &&
    Object.keys(clip.objects).length === 0 &&
    clip.loops.length === 0
  );
}

// --- Spostamento di un singolo oggetto scelto con lo strumento Selezione ---

export { SELECTION_LIST };

/**
 * Sposta di (dx, dy) pixel un oggetto. `key` è un tipo dell'Inspector (`spring`, `enemy`…),
 * il nome di una lista del JSON (`rings`, `spikes`…) oppure uno degli elementi unici
 * `boss`, `capsule`, `spawn`, `signpost`. Gli oggetti senza y (colonne antigravità)
 * si spostano solo in orizzontale. Resta dentro il livello. false se non esiste.
 */
export function moveObject(json: SonicLevelJSON, key: string, index: number, dx: number, dy: number): boolean {
  const type = key;
  const maxX = json.width * TILE_SIZE - 1;
  const maxY = json.height * TILE_SIZE - 1;
  const cx = (v: number) => Math.max(0, Math.min(maxX, Math.round(v)));
  const cy = (v: number) => Math.max(0, Math.min(maxY, Math.round(v)));
  if (type === 'boss') {
    const b = json.boss;
    if (!b) return false;
    const ndx = cx(b.homeX + dx) - b.homeX;
    b.homeX += ndx;
    b.homeY = cy(b.homeY + dy);
    b.arenaMinX = cx(b.arenaMinX + ndx);
    b.arenaMaxX = cx(b.arenaMaxX + ndx);
    b.triggerX = cx(b.triggerX + ndx);
    return true;
  }
  if (type === 'capsule') {
    if (!json.capsule) return false;
    json.capsule = { x: cx(json.capsule.x + dx), y: cy(json.capsule.y + dy) };
    return true;
  }
  if (type === 'spawn') {
    json.spawnX = cx(json.spawnX + dx);
    json.spawnY = cy(json.spawnY + dy);
    return true;
  }
  if (type === 'signpost') {
    const sp = json.signpost;
    if (!sp) return false;
    sp.x = cx(sp.x + dx);
    sp.y = cy(sp.y + dy);
    if (typeof sp.groundY === 'number') sp.groundY = cy(sp.groundY + dy);
    return true;
  }
  const list = SELECTION_LIST[type] ?? type;
  const meta = REGION_LISTS.find((m) => m.list === list);
  const o = list ? listOf(json, list)[index] : undefined;
  if (!meta || !o) return false;
  o[meta.xKey] = cx((o[meta.xKey] as number) + dx);
  if (meta.yKey) o[meta.yKey] = cy((o[meta.yKey] as number) + dy);
  return true;
}

// --- Aiuti per lo strumento Selezione dell'Editor ---

/** Passo dello spostamento di un oggetto trascinato: 8 px (mezza tile), 1 px con Maiusc; `grid` lo fissa (16 px per le pareti). */
export function snapObjectDelta(d: number, fine: boolean, grid?: number): number {
  // `grid`: oggetti che stanno sulle tile (pareti di fondo) e si spostano solo di tile intere, anche con Maiusc
  const step = grid ?? (fine ? 1 : 8);
  return Math.round(d / step) * step;
}

/** true se il tile (tx, ty) è dentro la zona. */
export function tileInRect(r: TileRect, tx: number, ty: number): boolean {
  return tx >= r.tx && tx < r.tx + r.w && ty >= r.ty && ty < r.ty + r.h;
}

/**
 * Dove incollare una copia: con l'angolo in alto a sinistra sotto il puntatore se il
 * puntatore è sul livello, altrimenti al centro della parte di livello inquadrata.
 */
export function pasteAnchor(
  clip: { w: number; h: number },
  pointer: { tx: number; ty: number } | null,
  view: { tx: number; ty: number; w: number; h: number },
): { tx: number; ty: number } {
  if (pointer) return { tx: pointer.tx, ty: pointer.ty };
  return {
    tx: view.tx + Math.floor((view.w - clip.w) / 2),
    ty: view.ty + Math.floor((view.h - clip.h) / 2),
  };
}

/**
 * Dove cade un blocco posato con un clic: centrato sulla tile sotto il puntatore e fermato ai bordi, così resta intero.
 * Un blocco più grande del livello parte dall'angolo in alto a sinistra.
 */
export function stampAnchor(
  clip: { w: number; h: number },
  tx: number,
  ty: number,
  width: number,
  height: number,
): { tx: number; ty: number } {
  const fit = (at: number, size: number, max: number) => Math.max(0, Math.min(Math.max(0, max - size), at - Math.floor(size / 2)));
  return { tx: fit(tx, clip.w, width), ty: fit(ty, clip.h, height) };
}

/** Riepilogo della zona per il messaggio dell'Editor, es. "ZONA 12×6: 40 TILE, 5 OGGETTI, 1 LOOP". */
export function regionSummary(r: TileRect, counts: { tiles: number; objects: number; loops: number }): string {
  const parts = [`${counts.tiles} TILE`, `${counts.objects} ${counts.objects === 1 ? 'OGGETTO' : 'OGGETTI'}`];
  if (counts.loops > 0) parts.push(`${counts.loops} LOOP`);
  return `ZONA ${r.w}×${r.h}: ${parts.join(', ')}`;
}

// --- Copia incollata «sollevata» ---

/**
 * Rimette una copia incollata sullo stato di prima dell'incolla (`before`) con l'angolo in
 * (tx, ty): spostarla non porta via ciò che c'era sotto e non lascia doppioni. `before`
 * non viene modificato.
 */
export function placeFloating(
  before: SonicLevelJSON,
  clip: RegionClip,
  tx: number,
  ty: number,
  report?: PasteReport,
): { json: SonicLevelJSON; placed: TileRect | null } {
  const json = structuredClone(before);
  return { json, placed: pasteRegion(json, clip, tx, ty, report) };
}

/**
 * La stessa copia senza oggetti: «solo oggetti» su una copia incollata lascia terreno e loop,
 * come fa `deleteObjectsInRegion` su una zona normale.
 */
export function clipTerrainOnly(clip: RegionClip): RegionClip {
  return {
    w: clip.w,
    h: clip.h,
    solid: clip.solid.slice(),
    ...(clip.planeA ? { planeA: clip.planeA.slice() } : {}),
    ...(clip.planeB ? { planeB: clip.planeB.slice() } : {}),
    ...(clip.fg ? { fg: clip.fg.slice() } : {}),
    ...(clip.customTiles ? { customTiles: clip.customTiles.map((ct) => ({ ...ct })) } : {}),
    ...(clip.switchers ? { switchers: clip.switchers.map((sw) => ({ ...sw })) } : {}),
    objects: {},
    loops: clip.loops.map((l) => ({ ...l })),
  };
}

/** true se la copia ha oggetti (i loop fanno parte del terreno). */
export function clipHasObjects(clip: RegionClip): boolean {
  return Object.values(clip.objects).some((items) => items.length > 0);
}

/**
 * Elimina l'oggetto `index` di una lista (`key` è un nome di lista o un tipo dell'Inspector).
 * Partenza, cartello, boss e capsula non si eliminano da qui: false.
 */
export function deleteListObject(json: SonicLevelJSON, key: string, index: number): boolean {
  const list = SELECTION_LIST[key] ?? key;
  if (!REGION_LISTS.some((m) => m.list === list)) return false;
  const items = listOf(json, list);
  if (!Number.isInteger(index) || index < 0 || index >= items.length) return false;
  items.splice(index, 1);
  lists(json)[list] = items;
  return true;
}
