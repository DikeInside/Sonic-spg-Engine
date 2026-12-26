import { SensorDir, TILE_SIZE, radToByteAngle } from './constants';
import {
  CurveOptions,
  HalfPipeOptions,
  LOOP_RADIUS_MAX,
  LOOP_RADIUS_MIN,
  QuarterPipeOptions,
  TerrainShapeOptions,
  stampCurve as stampCurveShape,
  stampHalfPipe as stampHalfPipeShape,
  stampLaunchRamp as stampLaunchRampShape,
  stampQuarterPipe as stampQuarterPipeShape,
} from './terrainShapes';
import { TILE, TileDef, TileRegistry } from './tiles';
import {
  CaptureBlockOptions,
  StampBlockOptions,
  StampBlockResult,
  TileBlock,
  captureTileBlock,
  stampTileBlock,
} from './tileBlocks';

export type TerrainLayerTarget = 'solid' | 'planeA' | 'planeB' | 'fg';

const LOOP_OWNED_A = 1;
const LOOP_OWNED_B = 2;
const LOOP_OWNED_FG = 4;

export interface SensorResult {
  found: boolean;
  /** Signed distance from sensor point to detected surface (negative = embedded inside tile) */
  distance: number;
  /** World coordinate along the sensor axis of the surface */
  surfaceCoord: number;
  /** Surface byte angle (0..255) */
  angle: number;
  tileId: number;
  isTopOnly: boolean;
  /** La tile ha solidità SPG `lrb_only` (sinistra/destra/soffitto, aperta sopra). */
  isLrbOnly: boolean;
  /** La tile ha l'angolo segnalato: `angle` è l'angolo cardinale della direzione del sensore (SPG). */
  flagged: boolean;
}

/** Angolo della superficie cardinale che un sensore vede nella sua direzione: pavimento, muro, soffitto, muro. */
const CARDINAL_ANGLE: Record<SensorDir, number> = {
  [SensorDir.DOWN]: 0,
  [SensorDir.RIGHT]: 64,
  [SensorDir.UP]: 128,
  [SensorDir.LEFT]: 192,
};

export interface PlaneSwitcher {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Layer set when crossing to the right (or always if mode === 'set') */
  targetLayerRight: 0 | 1;
  /** Layer set when crossing to the left */
  targetLayerLeft: 0 | 1;
  /** Crossing axis: 'x' (default, left/right) or 'y' (up/down). */
  axis?: 'x' | 'y';
  /** 'cross' (default): layer depends on movement direction; 'set': always sets targetLayerRight. */
  mode?: 'cross' | 'set';
  /** For axis === 'y': layer when moving down (falls back to targetLayerRight). */
  targetLayerDown?: 0 | 1;
  /** For axis === 'y': layer when moving up (falls back to targetLayerLeft). */
  targetLayerUp?: 0 | 1;
  /** Optional: only trigger when player is grounded */
  groundedOnly?: boolean;
  /** Internal: true for switchers generated automatically by stampLoop (excluded from manual serialization). */
  fromLoop?: boolean;
}

export class TerrainMap {
  readonly width: number;   // in tiles
  readonly height: number;  // in tiles
  readonly pixelWidth: number;
  readonly pixelHeight: number;
  readonly registry: TileRegistry;

  /** Always-solid terrain */
  readonly solid: Uint16Array;
  /** Layer A (0) terrain — e.g. loop entrance/right half or manual A-plane geometry */
  readonly planeA: Uint16Array;
  /** Layer B (1) terrain — e.g. loop exit/left half or manual B-plane geometry */
  readonly planeB: Uint16Array;
  /** Foreground visual overlay (drawn on top of Sonic when on plane B) */
  readonly fgOverlay: Uint16Array;
  /** Bitmask per cella dei tile di planeA/planeB/fg scritti da stampLoop (distinti da quelli posati a mano). */
  private readonly loopOwned: Uint8Array;

  readonly switchers: PlaneSwitcher[] = [];

  constructor(widthTiles: number, heightTiles: number, registry?: TileRegistry) {
    this.width = widthTiles;
    this.height = heightTiles;
    this.pixelWidth = widthTiles * TILE_SIZE;
    this.pixelHeight = heightTiles * TILE_SIZE;
    this.registry = registry ?? new TileRegistry();
    const len = widthTiles * heightTiles;
    this.solid = new Uint16Array(len);
    this.planeA = new Uint16Array(len);
    this.planeB = new Uint16Array(len);
    this.fgOverlay = new Uint16Array(len);
    this.loopOwned = new Uint8Array(len);
  }

  private idx(tx: number, ty: number): number {
    return ty * this.width + tx;
  }

  inBounds(tx: number, ty: number): boolean {
    return tx >= 0 && ty >= 0 && tx < this.width && ty < this.height;
  }

  setTile(tx: number, ty: number, tileId: number, target: TerrainLayerTarget = 'solid'): void {
    if (!this.inBounds(tx, ty)) return;
    const i = this.idx(tx, ty);
    if (target === 'solid') {
      this.solid[i] = tileId;
    } else if (target === 'planeA') {
      this.planeA[i] = tileId;
      this.loopOwned[i] &= ~LOOP_OWNED_A;
    } else if (target === 'planeB') {
      this.planeB[i] = tileId;
      this.loopOwned[i] &= ~LOOP_OWNED_B;
    } else {
      this.fgOverlay[i] = tileId;
      this.loopOwned[i] &= ~LOOP_OWNED_FG;
    }
  }

  private setLoopTile(tx: number, ty: number, tileId: number, target: 'planeA' | 'planeB' | 'fg'): void {
    if (!this.inBounds(tx, ty)) return;
    const i = this.idx(tx, ty);
    if (target === 'planeA') {
      if (this.planeA[i] !== TILE.EMPTY && !(this.loopOwned[i] & LOOP_OWNED_A)) return;
      this.planeA[i] = tileId;
      this.loopOwned[i] |= LOOP_OWNED_A;
    } else if (target === 'planeB') {
      if (this.planeB[i] !== TILE.EMPTY && !(this.loopOwned[i] & LOOP_OWNED_B)) return;
      this.planeB[i] = tileId;
      this.loopOwned[i] |= LOOP_OWNED_B;
    } else {
      if (this.fgOverlay[i] !== TILE.EMPTY && !(this.loopOwned[i] & LOOP_OWNED_FG)) return;
      this.fgOverlay[i] = tileId;
      this.loopOwned[i] |= LOOP_OWNED_FG;
    }
  }

  /** Legge l'id grezzo su uno specifico strato (senza fallback tra planeA/B e solid). */
  getLayerTileId(tx: number, ty: number, target: TerrainLayerTarget): number {
    if (!this.inBounds(tx, ty)) return TILE.EMPTY;
    const i = this.idx(tx, ty);
    if (target === 'solid') return this.solid[i];
    if (target === 'planeA') return this.planeA[i];
    if (target === 'planeB') return this.planeB[i];
    return this.fgOverlay[i];
  }

  /** true se la cella su planeA/planeB/fg appartiene a un loop generato da stampLoop (non posata a mano). */
  isLoopOwned(tx: number, ty: number, target: 'planeA' | 'planeB' | 'fg'): boolean {
    if (!this.inBounds(tx, ty)) return false;
    const bit = target === 'planeA' ? LOOP_OWNED_A : target === 'planeB' ? LOOP_OWNED_B : LOOP_OWNED_FG;
    return (this.loopOwned[this.idx(tx, ty)] & bit) !== 0;
  }

  /** Aggiunge un cambio di strato A/B posato a mano (conservato al salvataggio e alla ricostruzione dei loop). */
  addPlaneSwitcher(sw: Omit<PlaneSwitcher, 'fromLoop'>): PlaneSwitcher {
    const entry: PlaneSwitcher = { ...sw };
    this.switchers.push(entry);
    return entry;
  }

  /** Cambi di strato posati a mano (esclusi quelli generati dai loop). */
  getManualSwitchers(): PlaneSwitcher[] {
    return this.switchers.filter((sw) => !sw.fromLoop);
  }

  /**
   * Cancella solo geometria e cambi di strato generati da `stampLoop`, lasciando intatti gli strati A/B
   * e i cambi di strato posati a mano.
   */
  clearLoops(): void {
    const len = this.loopOwned.length;
    for (let i = 0; i < len; i++) {
      const flags = this.loopOwned[i];
      if (flags === 0) continue;
      if (flags & LOOP_OWNED_A) this.planeA[i] = TILE.EMPTY;
      if (flags & LOOP_OWNED_B) this.planeB[i] = TILE.EMPTY;
      if (flags & LOOP_OWNED_FG) this.fgOverlay[i] = TILE.EMPTY;
      this.loopOwned[i] = 0;
    }
    for (let i = this.switchers.length - 1; i >= 0; i--) {
      if (this.switchers[i].fromLoop) this.switchers.splice(i, 1);
    }
  }

  getTileIdAt(tx: number, ty: number, layer: 0 | 1): number {
    if (!this.inBounds(tx, ty)) return TILE.EMPTY;
    const i = this.idx(tx, ty);
    const layerTile = layer === 0 ? this.planeA[i] : this.planeB[i];
    if (layerTile !== TILE.EMPTY) return layerTile;
    return this.solid[i];
  }

  getTileDefAt(tx: number, ty: number, layer: 0 | 1): TileDef {
    return this.registry.get(this.getTileIdAt(tx, ty, layer));
  }

  /** Vero se in quel punto (pixel del mondo) c'è roccia piena: non contano le piattaforme `top_only` e le tile `lrb_only`. */
  isSolidPixel(worldX: number, worldY: number, layer: 0 | 1): boolean {
    const px = Math.floor(worldX);
    const py = Math.floor(worldY);
    const def = this.getTileDefAt(Math.floor(px / TILE_SIZE), Math.floor(py / TILE_SIZE), layer);
    if (def.kind !== 'solid') return false;
    return def.mask[(((py % TILE_SIZE) + TILE_SIZE) % TILE_SIZE) * TILE_SIZE + (((px % TILE_SIZE) + TILE_SIZE) % TILE_SIZE)] === 1;
  }

  stampCurve(opts: CurveOptions): void {
    stampCurveShape(this, opts);
  }

  stampQuarterPipe(
    startTx: number,
    bottomFloorTy: number,
    radiusPx: number,
    dir: 'right' | 'left',
    opts?: QuarterPipeOptions
  ): void {
    stampQuarterPipeShape(this, startTx, bottomFloorTy, radiusPx, dir, opts);
  }

  stampHalfPipe(
    centerTx: number,
    bottomFloorTy: number,
    radiusPx: number,
    flatMiddleTiles = 2,
    opts?: HalfPipeOptions
  ): void {
    stampHalfPipeShape(this, centerTx, bottomFloorTy, radiusPx, flatMiddleTiles, opts);
  }

  stampLaunchRamp(
    startTx: number,
    bottomFloorTy: number,
    widthTiles: number,
    heightTiles: number,
    dir: 'right' | 'left',
    opts?: TerrainShapeOptions
  ): void {
    stampLaunchRampShape(this, startTx, bottomFloorTy, widthTiles, heightTiles, dir, opts);
  }

  captureBlock(
    tx: number,
    ty: number,
    w: number,
    h: number,
    id: string,
    name: string,
    opts?: CaptureBlockOptions
  ): TileBlock {
    return captureTileBlock(this, { tx, ty, w, h }, { id, name }, opts);
  }

  stampBlock(block: TileBlock, tx: number, ty: number, opts?: StampBlockOptions): StampBlockResult {
    return stampTileBlock(this, block, tx, ty, opts);
  }

  /**
   * Builds a grand, authentic 360° Sonic loop of any supported radius (`5..16` tiles)!
   * - Default radiusTiles = 8 -> 224px inner diameter (classic Sonic 1/2/3 scale!)
   * - Chunky sloped outer shoulders filled into the ground + lush grass over the outer arch
   * - Seamless Plane A (right half) -> Plane B (left half) switching at the apex
   */
  stampLoop(centerTx: number, bottomFloorTy: number, radiusTiles = 8): void {
    const rad = Math.max(LOOP_RADIUS_MIN, Math.min(LOOP_RADIUS_MAX, Math.round(radiusTiles || 8)));
    const rIn = (rad - 1) * TILE_SIZE; // e.g. 7 * 16 = 112px inner radius (224px inner diameter!)
    const rOutTop = rIn + 34;          // chunky 34px arch at top
    const rOutSide = rIn + 46;         // wider 46px shoulders on the sides
    const cx = centerTx * TILE_SIZE;
    const floorY = bottomFloorTy * TILE_SIZE;
    const cy = floorY - rIn;

    // Per rad === 8 conserva esattamente il riquadro storico della campagna; per loop grandi (9..16) copre tutta la spalla.
    const shoulderSpan = rad === 8 ? rOutSide + TILE_SIZE : Math.max(rOutSide + TILE_SIZE, Math.ceil(rOutSide + rIn * 0.75 * 0.35));
    const minTx = Math.floor((cx - shoulderSpan) / TILE_SIZE);
    const maxTx = Math.ceil((cx + shoulderSpan) / TILE_SIZE);
    const minTy = Math.floor((cy - rOutTop - TILE_SIZE) / TILE_SIZE);
    const maxTy = bottomFloorTy - 1;
    // Per rad = 8 vale esattamente TILE_SIZE * 2.5 (40 px, identico alla campagna); per loop grandi scala con rIn.
    const apexHalfW = Math.max(TILE_SIZE * 2.5, rIn * 0.35);

    // Pieno del loop in un punto del mondo (centro di un pixel); sotto il pavimento c'è il terreno
    const solidAt = (wx: number, wy: number): boolean => {
      if (wy > floorY) return true;
      const dx = wx - cx;
      const dy = wy - cy;
      const dist = Math.hypot(dx, dy);
      const tBottom = Math.max(0, Math.min(1, (dy + rIn) / (2 * rIn)));
      const rOutLocal = rOutTop + (rOutSide - rOutTop) * tBottom;
      const inArch = dist >= rIn && dist <= rOutLocal;
      const inShoulder = dy > rIn * 0.25 && dist >= rIn && Math.abs(dx) <= rOutSide + (dy - rIn * 0.25) * 0.35;
      return inArch || inShoulder;
    };

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!this.inBounds(tx, ty)) continue;

        const tileTopY = ty * TILE_SIZE;
        const tileLeftX = tx * TILE_SIZE;

        const mask = new Uint8Array(256);
        let solidCount = 0;
        let sumDx = 0;
        let sumDy = 0;
        let boundaryCount = 0;
        let hasOuterTop = false;
        // Verso l'aria dai pixel pieni del bordo: la normale della faccia esterna che la tile espone
        let outX = 0;
        let outY = 0;

        for (let py = 0; py < TILE_SIZE; py++) {
          const wy = tileTopY + py + 0.5;
          for (let px = 0; px < TILE_SIZE; px++) {
            const wx = tileLeftX + px + 0.5;
            const dx = wx - cx;
            const dy = wy - cy;
            const dist = Math.hypot(dx, dy);

            // Smoothly widen outer arch thickness toward the bottom shoulders like Sonic 1/2/3 loops!
            const tBottom = Math.max(0, Math.min(1, (dy + rIn) / (2 * rIn)));
            const rOutLocal = rOutTop + (rOutSide - rOutTop) * tBottom;

            // Fill bottom-left & bottom-right spandrels smoothly down into the floor
            const inArch = dist >= rIn && dist <= rOutLocal;
            const inShoulder =
              dy > rIn * 0.25 &&
              dist >= rIn &&
              Math.abs(dx) <= rOutSide + (dy - rIn * 0.25) * 0.35;

            if ((inArch || inShoulder) && wy <= floorY) {
              mask[py * 16 + px] = 1;
              solidCount++;
              if (dist <= rIn + 3) {
                sumDx += dx;
                sumDy += dy;
                boundaryCount++;
              }
              if (dy < -rIn * 0.45 && Math.abs(dx) < rOutTop * 0.8 && dist >= rOutLocal - 6) {
                hasOuterTop = true;
              }
              if (!solidAt(wx, wy - 1)) outY--;
              if (!solidAt(wx, wy + 1)) outY++;
              if (!solidAt(wx - 1, wy)) outX--;
              if (!solidAt(wx + 1, wy)) outX++;
            }
          }
        }

        if (solidCount === 0) continue;

        // Ogni tile porta l'angolo della faccia che espone (una sola: l'arco è spesso almeno 34 px): la faccia interna
        // dalla direzione dal centro; la faccia esterna e le spalle dalla normale verso l'aria (in cima al loop è un
        // pavimento, sui fianchi un muro). Le tile che non toccano l'aria hanno l'angolo segnalato.
        let byteAngle: number;
        let flagged = false;
        if (boundaryCount > 0) {
          byteAngle = radToByteAngle(Math.atan2(sumDx / boundaryCount, sumDy / boundaryCount));
        } else if (outX !== 0 || outY !== 0) {
          byteAngle = radToByteAngle(Math.atan2(-outX, -outY));
        } else {
          byteAngle = 0;
          flagged = true;
        }

        const tileId = this.registry.registerCustomTile(mask, byteAngle, 'loop_curve', hasOuterTop, flagged);

        const tileCenterX = tileLeftX + 8;
        const tileCenterY = tileTopY + 8;
        const isTopApex = tileCenterY < cy - rIn * 0.42 && Math.abs(tileCenterX - cx) <= apexHalfW;
        const isBottomArea = tileCenterY > cy + rIn * 0.2;

        if (isTopApex) {
          this.setLoopTile(tx, ty, tileId, 'planeA');
          this.setLoopTile(tx, ty, tileId, 'planeB');
        } else if (tileCenterX >= cx) {
          this.setLoopTile(tx, ty, tileId, 'planeA');
          if (isBottomArea) {
            this.setLoopTile(tx, ty, tileId, 'fg');
          }
        } else {
          this.setLoopTile(tx, ty, tileId, 'planeB');
        }
      }
    }

    // Exact outer extent of the bottom spandrel shoulders (+ 1 tile safety margin)
    // so side plane switchers NEVER overlap Plane A / Plane B loop geometry!
    const shoulderHalfW = Math.ceil(rOutSide + rIn * 0.75 * 0.35) + TILE_SIZE;

    // 1. Top apex plane switcher (wide 36x64 + groundedOnly so falling mid-air never flips planes unexpectedly!)
    this.switchers.push({
      x: cx - 18,
      y: cy - rIn - 16,
      w: 36,
      h: 64,
      targetLayerRight: 0,
      targetLayerLeft: 1,
      groundedOnly: true,
      fromLoop: true,
    });

    // 2. Left entrance switcher -> Plane A (0), completely clear of left Plane B shoulder
    this.switchers.push({
      x: cx - shoulderHalfW - 24,
      y: floorY - 64,
      w: 24,
      h: 64,
      targetLayerRight: 0,
      targetLayerLeft: 0,
      groundedOnly: false,
      fromLoop: true,
    });

    // 3. Right exit switcher -> Plane B (1) if entering right-to-left, Plane A (0) if exiting right,
    //    placed completely outside the Plane A right shoulder so Sonic never embeds on exit!
    this.switchers.push({
      x: cx + shoulderHalfW,
      y: floorY - 64,
      w: 24,
      h: 64,
      targetLayerRight: 0,
      targetLayerLeft: 1,
      groundedOnly: false,
      fromLoop: true,
    });
  }

  /**
   * Exact Sonic Physics Guide sensor cast with extension (next tile if 0) and regression (prev tile if 16).
   */
  castSensor(
    worldX: number,
    worldY: number,
    dir: SensorDir,
    layer: 0 | 1,
    ignoreTopOnly = false,
    ignoreLrbOnly = false
  ): SensorResult {
    const px = Math.floor(worldX);
    const py = Math.floor(worldY);
    const tx = Math.floor(px / TILE_SIZE);
    const ty = Math.floor(py / TILE_SIZE);
    const localX = ((px % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
    const localY = ((py % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;

    const readMeasure = (tileX: number, tileY: number): { val: number; def: TileDef } => {
      const def = this.getTileDefAt(tileX, tileY, layer);
      if (def.kind === 'empty') return { val: 0, def };
      if (def.kind === 'top_only' && (ignoreTopOnly || dir !== SensorDir.DOWN)) {
        return { val: 0, def };
      }
      if (def.kind === 'lrb_only' && (ignoreLrbOnly || dir === SensorDir.DOWN)) {
        return { val: 0, def };
      }
      if (dir === SensorDir.DOWN) return { val: def.heightFromBottom[localX], def };
      if (dir === SensorDir.UP) return { val: def.heightFromTop[localX], def };
      if (dir === SensorDir.RIGHT) return { val: def.widthFromRight[localY], def };
      return { val: def.widthFromLeft[localY], def };
    };
    // Arretrando dalla tile piena conta solo il pieno che tocca il bordo comune
    const readEdgeRun = (tileX: number, tileY: number): { val: number; def: TileDef } => {
      const def = this.getTileDefAt(tileX, tileY, layer);
      if (def.kind === 'empty') return { val: 0, def };
      if (def.kind === 'top_only' && (ignoreTopOnly || dir !== SensorDir.DOWN)) return { val: 0, def };
      if (def.kind === 'lrb_only' && (ignoreLrbOnly || dir === SensorDir.DOWN)) return { val: 0, def };
      if (dir === SensorDir.DOWN) return { val: def.runFromBottom[localX], def };
      if (dir === SensorDir.UP) return { val: def.runFromTop[localX], def };
      if (dir === SensorDir.RIGHT) return { val: def.runFromRight[localY], def };
      return { val: def.runFromLeft[localY], def };
    };

    const stepX = dir === SensorDir.RIGHT ? 1 : dir === SensorDir.LEFT ? -1 : 0;
    const stepY = dir === SensorDir.DOWN ? 1 : dir === SensorDir.UP ? -1 : 0;

    let checkTx = tx;
    let checkTy = ty;
    let { val, def } = readMeasure(checkTx, checkTy);

    if (val === 0) {
      // Extension: check 1 tile forward in sensor direction
      checkTx = tx + stepX;
      checkTy = ty + stepY;
      ({ val, def } = readMeasure(checkTx, checkTy));
      if (val === 0) {
        return {
          found: false,
          distance: 32,
          surfaceCoord: 0,
          angle: 0,
          tileId: 0,
          isTopOnly: false,
          isLrbOnly: false,
          flagged: false,
        };
      }
    } else if (val === TILE_SIZE) {
      // Regression: walk backward up to 4 tiles to find true exposed surface (prevents tunneling through solid ground or loop shoulders!)
      for (let step = 1; step <= 4; step++) {
        const prevTx = tx - stepX * step;
        const prevTy = ty - stepY * step;
        const prev = readEdgeRun(prevTx, prevTy);
        if (prev.val > 0) {
          checkTx = prevTx;
          checkTy = prevTy;
          val = prev.val;
          def = prev.def;
          if (val < TILE_SIZE) break;
        } else {
          break;
        }
      }
    }

    // Compute exact surface coordinate & signed distance from sensor point
    let surfaceCoord: number;
    let distance: number;

    if (dir === SensorDir.DOWN) {
      surfaceCoord = (checkTy + 1) * TILE_SIZE - val;
      distance = surfaceCoord - worldY;
    } else if (dir === SensorDir.UP) {
      surfaceCoord = checkTy * TILE_SIZE + val;
      distance = worldY - surfaceCoord;
    } else if (dir === SensorDir.RIGHT) {
      surfaceCoord = (checkTx + 1) * TILE_SIZE - val;
      distance = surfaceCoord - worldX;
    } else {
      surfaceCoord = checkTx * TILE_SIZE + val;
      distance = worldX - surfaceCoord;
    }

    return {
      found: true,
      distance,
      surfaceCoord,
      // Le tile segnalate danno l'angolo cardinale nella direzione del sensore (SPG: angoli segnalati)
      angle: def.flagged ? CARDINAL_ANGLE[dir] : def.angle,
      tileId: def.id,
      isTopOnly: def.kind === 'top_only',
      isLrbOnly: def.kind === 'lrb_only',
      flagged: def.flagged,
    };
  }
}
