import { TILE_SIZE, radToByteAngle } from './constants';
import type { TerrainLayerTarget, TerrainMap } from './terrain';
import { NonEmptyTileKind, TILE, TileVisualType } from './tiles';

export interface TerrainShapeOptions {
  /** Strato su cui posare le tile (default 'solid'). */
  target?: TerrainLayerTarget;
  /** Solidità delle tile generate (default 'solid'; supporta anche 'top_only' e 'lrb_only'). */
  kind?: NonEmptyTileKind;
  /** Stile visivo delle tile (default 'grass_slope'). */
  visual?: TileVisualType;
  /** Se true, le tile esposte verso l'alto portano il bordo superiore del bioma (erba, neve, acciaio...). */
  hasGrassTop?: boolean;
}

export type CurveCorner =
  | 'concave_br'
  | 'concave_bl'
  | 'concave_tr'
  | 'concave_tl'
  | 'convex_bl'
  | 'convex_br'
  | 'convex_tl'
  | 'convex_tr';

export interface CurveOptions extends TerrainShapeOptions {
  /** Colonna tile in alto a sinistra del riquadro della curva. */
  tx: number;
  /** Riga tile in alto a sinistra del riquadro della curva. */
  ty: number;
  /** Raggio della curva in pixel (qualsiasi raggio in 8..512, anche non multiplo di 16). */
  radiusPx: number;
  /** Quadrante in cui sta il pieno e concavità/convessità dell'arco. */
  corner: CurveCorner;
  /**
   * Colonne di spalla piena aggiunte dietro il lato verticale (solo per curve concave, default 0).
   * Con `1` (usato dai quarter-pipe) la tangente verticale a 90° continua su una parete piena senza stacchi.
   */
  backingTiles?: number;
}

export interface QuarterPipeOptions extends TerrainShapeOptions {
  /** Colonne di parete piena dietro il bordo verticale (default 1). */
  backingTiles?: number;
  /** Tile di parete verticale aggiunte sopra il punto a 90° (default 0: lancio diretto in aria). */
  lipTiles?: number;
}

export interface HalfPipeOptions extends QuarterPipeOptions {
  /** Se true (default), riempie anche il pavimento piatto della conca su `bottomFloorTy` sullo strato scelto. */
  fillFloor?: boolean;
}

/** Raggio minimo e massimo dei loop 360° in tile (il classico è 8 = diametro interno 224 px). */
export const LOOP_RADIUS_MIN = 5;
export const LOOP_RADIUS_MAX = 16;

function clampRadiusPx(radiusPx: number): number {
  return Math.max(8, Math.min(512, Number.isFinite(radiusPx) ? radiusPx : 64));
}

function isConcave(corner: CurveCorner): boolean {
  return corner.startsWith('concave_');
}

function isBottom(corner: CurveCorner): boolean {
  return corner.endsWith('_br') || corner.endsWith('_bl');
}

function isRight(corner: CurveCorner): boolean {
  return corner.endsWith('_br') || corner.endsWith('_tr');
}

/**
 * Sceglie l'id della tile da scrivere per una maschera calcolata:
 * una tile completamente piena di solidità `'solid'` riusa `TILE.DIRT_FULL` o `TILE.GRASS_FLAT`
 * (così risparmia id custom e ottiene l'auto-tiling del renderer); le altre si registrano con deduplica.
 */
function resolveShapeTileId(
  terrain: TerrainMap,
  mask: Uint8Array,
  solidCount: number,
  byteAngle: number,
  flagged: boolean,
  tileGrass: boolean,
  kind: NonEmptyTileKind,
  visual: TileVisualType
): number {
  if (solidCount === TILE_SIZE * TILE_SIZE && kind === 'solid' && visual !== 'loop_curve') {
    return tileGrass ? TILE.GRASS_FLAT : TILE.DIRT_FULL;
  }
  return terrain.registry.registerCustomTile(mask, byteAngle, visual, tileGrass, flagged, kind);
}

/**
 * Stampa una curva circolare di raggio qualsiasi (`radiusPx` in pixel) in uno degli 8 orientamenti
 * (4 concave: quarter-pipe e volte; 4 convesse: creste e spigoli arrotondati).
 * Ogni tile di bordo riceve la maschera 16×16 esatta e l'angolo SPG analitico della tangente.
 */
export function stampCurve(terrain: TerrainMap, opts: CurveOptions): void {
  const r = clampRadiusPx(opts.radiusPx);
  const concave = isConcave(opts.corner);
  const bottom = isBottom(opts.corner);
  const right = isRight(opts.corner);
  const target: TerrainLayerTarget = opts.target ?? 'solid';
  const kind: NonEmptyTileKind = opts.kind ?? 'solid';
  const visual: TileVisualType = opts.visual ?? 'grass_slope';
  const wantsGrass = opts.hasGrassTop ?? false;

  const spanTiles = Math.ceil(r / TILE_SIZE);
  const backing = concave ? Math.max(0, Math.min(8, Math.floor(opts.backingTiles ?? 0))) : 0;
  const totalCols = spanTiles + backing;
  const totalRows = spanTiles;

  const x0 = opts.tx * TILE_SIZE;
  const y0 = opts.ty * TILE_SIZE;
  const boxW = totalCols * TILE_SIZE;
  const boxH = totalRows * TILE_SIZE;

  // Centro del cerchio allineato ai bordi del riquadro:
  // - nelle concave l'arco è tangente al pavimento/soffitto sul bordo d'ingresso e al muro dietro;
  // - nelle convesse il centro sta nell'angolo pieno del riquadro.
  let cx: number;
  let cy: number;
  if (concave) {
    cx = right ? x0 : x0 + boxW;
    cy = bottom ? y0 + boxH - r : y0 + r;
  } else {
    cx = right ? x0 + boxW : x0;
    cy = bottom ? y0 + boxH : y0;
  }

  const wallX = right ? cx + r : cx - r;

  const solidAt = (wx: number, wy: number): boolean => {
    if (wx < x0 || wx > x0 + boxW || wy < y0 || wy > y0 + boxH) return false;
    const dx = wx - cx;
    const dy = wy - cy;
    if (concave) {
      // Oltre il centro del cerchio lungo la direzione verticale la parete prosegue dritta fino al bordo del riquadro.
      if (bottom && wy < cy) return right ? wx >= wallX : wx <= wallX;
      if (!bottom && wy > cy) return right ? wx >= wallX : wx <= wallX;
      return dx * dx + dy * dy >= r * r;
    }
    return dx * dx + dy * dy <= r * r;
  };

  for (let rty = 0; rty < totalRows; rty++) {
    const ty = opts.ty + rty;
    const tileTopY = ty * TILE_SIZE;
    for (let rtx = 0; rtx < totalCols; rtx++) {
      const tx = opts.tx + rtx;
      if (!terrain.inBounds(tx, ty)) continue;
      const tileLeftX = tx * TILE_SIZE;

      const mask = new Uint8Array(TILE_SIZE * TILE_SIZE);
      let solidCount = 0;
      let normX = 0;
      let normY = 0;
      let boundaryCount = 0;

      for (let py = 0; py < TILE_SIZE; py++) {
        const wy = tileTopY + py + 0.5;
        for (let px = 0; px < TILE_SIZE; px++) {
          const wx = tileLeftX + px + 0.5;
          if (!solidAt(wx, wy)) continue;

          mask[py * TILE_SIZE + px] = 1;
          solidCount++;

          const dx = wx - cx;
          const dy = wy - cy;
          const inStraightWall = concave && ((bottom && wy < cy) || (!bottom && wy > cy));
          if (inStraightWall) {
            if (Math.abs(wx - wallX) <= 2.5) {
              normX += right ? -1 : 1;
              boundaryCount++;
            }
          } else {
            const dist = Math.hypot(dx, dy);
            if (dist > 0.001 && Math.abs(dist - r) <= 2.5) {
              // Normale uscente dal pieno verso l'aria: verso il centro nelle concave, lontano nelle convesse.
              const sign = concave ? -1 : 1;
              normX += (sign * dx) / dist;
              normY += (sign * dy) / dist;
              boundaryCount++;
            }
          }
        }
      }

      if (solidCount === 0) continue;

      let byteAngle = 0;
      let flagged = false;
      let tileGrass = false;
      if (solidCount === TILE_SIZE * TILE_SIZE) {
        // Blocco 16×16 pieno: angolo segnalato SPG, così la faccia laterale è un muro cardinale (64/192) e la cima è pavimento (0).
        flagged = true;
        tileGrass = wantsGrass && concave && bottom && rty === 0;
      } else if (boundaryCount > 0) {
        byteAngle = radToByteAngle(Math.atan2(-normX, -normY));
        // L'erba/bordo superiore compare solo sulle superfici rivolte verso l'alto (non muri verticali né soffitti).
        tileGrass = wantsGrass && normY < -0.35 * boundaryCount;
      } else {
        flagged = true;
      }

      const tileId = resolveShapeTileId(terrain, mask, solidCount, byteAngle, flagged, tileGrass, kind, visual);
      terrain.setTile(tx, ty, tileId, target);
    }
  }
}

/**
 * Stampa un quarter-pipe tangente al pavimento su `bottomFloorTy`:
 * - `dir === 'right'`: ingresso piatto sul bordo sinistro di `startTx`, curva in su a destra fino alla parete verticale (angolo 64).
 * - `dir === 'left'`: ingresso piatto sul bordo destro di `startTx`, curva in su a sinistra fino alla parete verticale (angolo 192).
 */
export function stampQuarterPipe(
  terrain: TerrainMap,
  startTx: number,
  bottomFloorTy: number,
  radiusPx: number,
  dir: 'right' | 'left',
  opts: QuarterPipeOptions = {}
): void {
  const r = clampRadiusPx(radiusPx);
  const spanTiles = Math.ceil(r / TILE_SIZE);
  const backing = Math.max(0, Math.min(8, Math.floor(opts.backingTiles ?? 1)));
  const lipTiles = Math.max(0, Math.min(16, Math.floor(opts.lipTiles ?? 0)));
  const target: TerrainLayerTarget = opts.target ?? 'solid';
  const kind: NonEmptyTileKind = opts.kind ?? 'solid';
  const visual: TileVisualType = opts.visual ?? 'grass_slope';

  const topTy = bottomFloorTy - spanTiles;
  const tx = dir === 'right' ? startTx : startTx - spanTiles - backing + 1;

  stampCurve(terrain, {
    tx,
    ty: topTy,
    radiusPx: r,
    corner: dir === 'right' ? 'concave_br' : 'concave_bl',
    backingTiles: backing,
    target,
    kind,
    visual,
    hasGrassTop: opts.hasGrassTop ?? false,
  });

  if (lipTiles > 0) {
    // Continua la parete verticale sopra la curva per `lipTiles` righe, allineata esattamente a `wallX`.
    const totalCols = spanTiles + backing;
    const x0 = tx * TILE_SIZE;
    const wallX = dir === 'right' ? x0 + r : x0 + totalCols * TILE_SIZE - r;
    for (let step = 1; step <= lipTiles; step++) {
      const ty = topTy - step;
      for (let rtx = 0; rtx < totalCols; rtx++) {
        const curTx = tx + rtx;
        if (!terrain.inBounds(curTx, ty)) continue;
        const tileLeftX = curTx * TILE_SIZE;
        const mask = new Uint8Array(TILE_SIZE * TILE_SIZE);
        let solidCount = 0;
        let touchesWall = false;
        for (let px = 0; px < TILE_SIZE; px++) {
          const wx = tileLeftX + px + 0.5;
          const isSolid = dir === 'right' ? wx >= wallX : wx <= wallX;
          if (!isSolid) continue;
          if (Math.abs(wx - wallX) <= 2.5) touchesWall = true;
          for (let py = 0; py < TILE_SIZE; py++) {
            mask[py * TILE_SIZE + px] = 1;
            solidCount++;
          }
        }
        if (solidCount === 0) continue;
        // Angolo segnalato su tutto il labbro: di lato è un muro (64 o 192), in cima un pavimento piano. Senza segno, chi
        // atterrava sulla cima di un labbro a metà tile si ritrovava in parete. La mezza tile porta comunque scritto
        // l'angolo della parete: è quello che resta se il segno si toglie dall'editor.
        const inside = solidCount === TILE_SIZE * TILE_SIZE || !touchesWall;
        const byteAngle = inside ? 0 : dir === 'right' ? 64 : 192;
        const tileGrass = Boolean(opts.hasGrassTop) && step === lipTiles && inside;
        const tileId = resolveShapeTileId(terrain, mask, solidCount, byteAngle, true, tileGrass, kind, visual);
        terrain.setTile(curTx, ty, tileId, target);
      }
    }
  }
}

/**
 * Stampa una conca half-pipe (U simmetrica): quarter-pipe sinistro + fondo piatto di `flatMiddleTiles` tile + quarter-pipe destro.
 */
export function stampHalfPipe(
  terrain: TerrainMap,
  centerTx: number,
  bottomFloorTy: number,
  radiusPx: number,
  flatMiddleTiles = 2,
  opts: HalfPipeOptions = {}
): void {
  const r = clampRadiusPx(radiusPx);
  const flat = Math.max(0, Math.min(32, Math.floor(flatMiddleTiles)));
  const spanTiles = Math.ceil(r / TILE_SIZE);
  const backing = Math.max(0, Math.min(8, Math.floor(opts.backingTiles ?? 1)));
  const target: TerrainLayerTarget = opts.target ?? 'solid';

  const leftFlatTx = centerTx - Math.floor(flat / 2);
  const rightStartTx = leftFlatTx + flat;
  const leftStartTx = leftFlatTx - 1;

  if (opts.fillFloor !== false) {
    const kind: NonEmptyTileKind = opts.kind ?? 'solid';
    const visual: TileVisualType = opts.visual ?? 'grass_slope';
    const fullMask = new Uint8Array(TILE_SIZE * TILE_SIZE).fill(1);
    const floorTile =
      kind === 'solid'
        ? opts.hasGrassTop
          ? TILE.GRASS_FLAT
          : TILE.DIRT_FULL
        : resolveShapeTileId(terrain, fullMask, TILE_SIZE * TILE_SIZE, 0, true, Boolean(opts.hasGrassTop), kind, visual);
    const minTx = leftStartTx - spanTiles - backing + 1;
    const maxTx = rightStartTx + spanTiles + backing - 1;
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (terrain.inBounds(tx, bottomFloorTy) && terrain.getLayerTileId(tx, bottomFloorTy, target) === TILE.EMPTY) {
        terrain.setTile(tx, bottomFloorTy, floorTile, target);
      }
    }
  }

  stampQuarterPipe(terrain, leftStartTx, bottomFloorTy, r, 'left', opts);
  stampQuarterPipe(terrain, rightStartTx, bottomFloorTy, r, 'right', opts);
}

/**
 * Stampa una rampa di lancio concava tangente al pavimento su `bottomFloorTy` che sale di `heightTiles`
 * in `widthTiles` tile lungo un arco di cerchio esatto di raggio `R = (W² + H²) / (2H)`.
 * - `dir === 'right'`: parte dal bordo sinistro di `startTx` e lancia in alto a destra.
 * - `dir === 'left'`: parte dal bordo destro di `startTx` e lancia in alto a sinistra.
 */
export function stampLaunchRamp(
  terrain: TerrainMap,
  startTx: number,
  bottomFloorTy: number,
  widthTiles: number,
  heightTiles: number,
  dir: 'right' | 'left',
  opts: TerrainShapeOptions = {}
): void {
  const wTiles = Math.max(1, Math.min(32, Math.floor(widthTiles)));
  const hTiles = Math.max(1, Math.min(wTiles, Math.floor(heightTiles)));
  const target: TerrainLayerTarget = opts.target ?? 'solid';
  const kind: NonEmptyTileKind = opts.kind ?? 'solid';
  const visual: TileVisualType = opts.visual ?? 'grass_slope';
  const wantsGrass = opts.hasGrassTop ?? true;

  const W = wTiles * TILE_SIZE;
  const H = hTiles * TILE_SIZE;
  const R = (W * W + H * H) / (2 * H);

  const floorY = bottomFloorTy * TILE_SIZE;
  const startTy = bottomFloorTy - hTiles;
  const minTx = dir === 'right' ? startTx : startTx - wTiles + 1;
  const cx = dir === 'right' ? minTx * TILE_SIZE : (minTx + wTiles) * TILE_SIZE;
  const cy = floorY - R;

  for (let ty = startTy; ty < bottomFloorTy; ty++) {
    const tileTopY = ty * TILE_SIZE;
    for (let i = 0; i < wTiles; i++) {
      const tx = minTx + i;
      if (!terrain.inBounds(tx, ty)) continue;
      const tileLeftX = tx * TILE_SIZE;

      const mask = new Uint8Array(TILE_SIZE * TILE_SIZE);
      let solidCount = 0;
      let arcNx = 0;
      let arcNy = 0;
      let arcCount = 0;

      for (let py = 0; py < TILE_SIZE; py++) {
        const wy = tileTopY + py + 0.5;
        for (let px = 0; px < TILE_SIZE; px++) {
          const wx = tileLeftX + px + 0.5;
          const dx = wx - cx;
          const dy = wy - cy;
          const dist = Math.hypot(dx, dy);
          if (dist >= R) {
            mask[py * TILE_SIZE + px] = 1;
            solidCount++;
            if (dist <= R + 2.5) {
              // Normale uscente dall'arco verso l'aria (verso il centro del cerchio).
              arcNx += -dx / dist;
              arcNy += -dy / dist;
              arcCount++;
            }
          }
        }
      }

      if (solidCount === 0) continue;

      let byteAngle = 0;
      let flagged = false;
      let tileGrass = false;
      if (solidCount === TILE_SIZE * TILE_SIZE) {
        flagged = true;
      } else if (arcCount > 0) {
        byteAngle = radToByteAngle(Math.atan2(-arcNx, -arcNy));
        tileGrass = wantsGrass && arcNy < -0.35 * arcCount;
      } else {
        flagged = true;
      }

      const tileId = resolveShapeTileId(terrain, mask, solidCount, byteAngle, flagged, tileGrass, kind, visual);
      terrain.setTile(tx, ty, tileId, target);
    }
  }
}
