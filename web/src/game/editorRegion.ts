/**
 * Operazioni su una zona rettangolare del livello per l'Editor: selezionare, spostare,
 * copiare, incollare ed eliminare terreno e oggetti insieme.
 *
 * Lavora sul formato JSON del livello (SonicLevelJSON): l'Editor serializza, applica
 * l'operazione e ricostruisce il livello, così ogni stato derivato (loop, piattaforme,
 * boss) viene ricalcolato da zero. Logica pura, senza DOM: è testata a parte.
 */
import { TILE_SIZE } from '../engine/constants';
import { TILE } from '../engine/tiles';
import type { LoopPlacement } from './levelEmeraldCoast';
import { SonicLevelJSON, decodeSolidRLE, encodeSolidRLE } from './levelSerializer';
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

/** Contenuto copiato: terreno della zona e oggetti con coordinate relative al suo angolo. */
export interface RegionClip {
  w: number;
  h: number;
  /** Tile del terreno riga per riga (0 = vuoto). */
  solid: number[];
  objects: Record<string, Rec[]>;
  loops: LoopPlacement[];
}

/** Liste del JSON con i nomi dei campi di posizione (x, y o null se l'oggetto occupa tutta l'altezza). */
export const REGION_LISTS: ReadonlyArray<{ list: string; xKey: string; yKey: string | null }> = Object.entries(
  OBJECT_LISTS,
).map(([list, keys]) => ({ list, xKey: keys[0], yKey: keys[1] ?? null }));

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

/** Quanti tile pieni e quanti oggetti ci sono nella zona (per il messaggio dell'Editor). */
export function countRegion(json: SonicLevelJSON, r: TileRect): { tiles: number; objects: number; loops: number } {
  const solid = decodeSolid(json);
  let tiles = 0;
  for (let y = r.ty; y < r.ty + r.h; y++) {
    for (let x = r.tx; x < r.tx + r.w; x++) {
      if (solid[y * json.width + x] !== TILE.EMPTY) tiles++;
    }
  }
  return {
    tiles,
    objects: objectsInRegion(json, r).length,
    loops: (json.loops ?? []).filter((l) => loopInRect(r, l)).length,
  };
}

function decodeSolid(json: SonicLevelJSON): Uint16Array {
  const solid = new Uint16Array(json.width * json.height);
  decodeSolidRLE(json.solidRuns ?? [], solid);
  return solid;
}

/** Copia terreno, oggetti e loop della zona. Boss, capsula, cartello e partenza non si copiano (sono unici). */
export function copyRegion(json: SonicLevelJSON, r: TileRect): RegionClip {
  const solid = decodeSolid(json);
  const tiles: number[] = [];
  for (let y = r.ty; y < r.ty + r.h; y++) {
    for (let x = r.tx; x < r.tx + r.w; x++) tiles.push(solid[y * json.width + x]);
  }
  const ox = r.tx * TILE_SIZE;
  const oy = r.ty * TILE_SIZE;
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
  return { w: r.w, h: r.h, solid: tiles, objects, loops };
}

/** Svuota la zona: terreno, oggetti e loop che ci stanno dentro. */
export function clearRegion(json: SonicLevelJSON, r: TileRect): void {
  const solid = decodeSolid(json);
  for (let y = r.ty; y < r.ty + r.h; y++) {
    for (let x = r.tx; x < r.tx + r.w; x++) solid[y * json.width + x] = TILE.EMPTY;
  }
  json.solidRuns = encodeSolidRLE(solid);
  const refs = objectsInRegion(json, r);
  for (const { list } of REGION_LISTS) {
    const drop = new Set(refs.filter((ref) => ref.list === list).map((ref) => ref.index));
    if (drop.size > 0) lists(json)[list] = listOf(json, list).filter((_, i) => !drop.has(i));
  }
  json.loops = (json.loops ?? []).filter((l) => !loopInRect(r, l));
}

/** Quanti oggetti e loop un incolla ha dovuto lasciare fuori (oltre i limiti del formato). */
export interface PasteReport {
  dropped: number;
}

/**
 * Incolla con l'angolo in alto a sinistra sul tile (tx, ty). Le celle vuote della copia
 * lasciano il terreno com'è (timbro). Ciò che finirebbe fuori dal livello, o oltre i limiti
 * del formato (`LEVEL_LIMITS`: oggetti per lista e loop), viene scartato e contato in `report`.
 * Restituisce la zona occupata, già tagliata ai bordi.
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
  for (let y = 0; y < clip.h; y++) {
    for (let x = 0; x < clip.w; x++) {
      const id = clip.solid[y * clip.w + x];
      const wx = tx + x;
      const wy = ty + y;
      if (id === TILE.EMPTY || wx < 0 || wy < 0 || wx >= json.width || wy >= json.height) continue;
      solid[wy * json.width + wx] = id;
    }
  }
  json.solidRuns = encodeSolidRLE(solid);

  const ox = tx * TILE_SIZE;
  const oy = ty * TILE_SIZE;
  const maxX = json.width * TILE_SIZE;
  const maxY = json.height * TILE_SIZE;
  for (const [list, items] of Object.entries(clip.objects)) {
    const meta = REGION_LISTS.find((m) => m.list === list);
    if (!meta) continue;
    const target = listOf(json, list);
    for (const item of items) {
      const o = structuredClone(item);
      const x = (o[meta.xKey] as number) + ox;
      const y = meta.yKey ? (o[meta.yKey] as number) + oy : 0;
      if (x < 0 || x >= maxX || y < 0 || y >= maxY) continue;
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
    if (placed.centerTx - rad - 2 < 0 || placed.centerTx + rad + 2 >= json.width) continue;
    if (placed.bottomFloorTy - rad * 2 - 2 < 0 || placed.bottomFloorTy >= json.height) continue;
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

/** true se la copia non contiene nulla. */
export function isClipEmpty(clip: RegionClip): boolean {
  return clip.solid.every((id) => id === TILE.EMPTY) && Object.keys(clip.objects).length === 0 && clip.loops.length === 0;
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

/** Passo dello spostamento di un oggetto trascinato: 8 px (mezza tile), 1 px con Maiusc. */
export function snapObjectDelta(d: number, fine: boolean): number {
  const step = fine ? 1 : 8;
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
  return { w: clip.w, h: clip.h, solid: clip.solid.slice(), objects: {}, loops: clip.loops.map((l) => ({ ...l })) };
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
