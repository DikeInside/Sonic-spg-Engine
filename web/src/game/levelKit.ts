import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import { BiomeId } from './biome';
import { placeBoss, placeCapsule } from './editorOps';
import { LevelData, LoopPlacement } from './levelEmeraldCoast';
import { EnemyObj, LevelObjects, MonitorKind, QUICKSAND_PIT_DEPTH, ZoneSceneryKind } from './objects';
import { ZoneBossKind } from './zoneBosses';

/**
 * Multi-elevation course builder for Zones 4–8 (Sonic 3 & Knuckles / Mania scale).
 * - Dynamic elevation cursor (`floorTy`) climbs peaks, rides sweeping 14°/26°/45° rollercoasters,
 *   dives through subterranean tunnels with rooftop expressways, crosses bridge/pendulum canyons,
 *   and bounces through bumper halls — no two acts share the same silhouette!
 * - Zero bottomless death pits: valleys always catch falling players and ramp them back up.
 */

const T = TILE_SIZE;

export const KIT_HEIGHT = 76;
/** Baseline road surface (54 tiles = 864 px of vertical sky headroom above!). */
export const KIT_FLOOR = 54;
/** Valley floor of the low route (8 tiles = 128 px under baseline road). */
export const KIT_LOW = 62;
/** One-way ledges of the baseline high route (10 tiles = 160 px over baseline road). */
export const KIT_HIGH = 44;

export type KitEnemy = EnemyObj['kind'];
export type SplitStyle = 'classic' | 'bridges' | 'pendulum' | 'canopy';

export type Segment =
  | { k: 'start'; len: number }
  | { k: 'run'; len: number; enemies?: number; monitor?: MonitorKind; dash?: boolean }
  | { k: 'checkpoint' }
  | { k: 'loop' }
  | { k: 'hill'; len: number; height?: number }
  | { k: 'rollercoaster'; waves: number; amp: number; icy?: boolean }
  | { k: 'mountain'; height: number; tunnel?: boolean; monitor?: MonitorKind }
  | { k: 'climb'; rise: number; monitor?: MonitorKind }
  | { k: 'plunge'; drop: number; icy?: boolean }
  | { k: 'bridge_canyon'; len: number; pendulums?: boolean; monitor?: MonitorKind }
  | { k: 'bumper_hall'; len: number; monitor?: MonitorKind }
  | { k: 'split'; len: number; giantRing?: boolean; valley?: SetPiece; style?: SplitStyle }
  | { k: 'piece'; piece: SetPiece; len?: number }
  | { k: 'boss' };

/** Zone set pieces (each one showcases the zone gimmick). */
export type SetPiece =
  | 'ice_runway'
  | 'ice_steps'
  | 'vine_gap'
  | 'vine_chain'
  | 'sand_pit'
  | 'sand_steps'
  | 'neon_bridge'
  | 'neon_tower'
  | 'grav_wall'
  | 'grav_gap'
  | 'laser_hall';

export interface CourseSpec {
  name: string;
  zoneName: string;
  act: 1 | 2;
  biome: BiomeId;
  props: [ZoneSceneryKind, ZoneSceneryKind];
  enemies: KitEnemy[];
  boss: ZoneBossKind;
  segments: Segment[];
}

/** Where things ended up (used by the zone tests). */
export interface CourseReport {
  loops: number[];
  splits: Array<{ tx0: number; tx1: number }>;
  pieces: Array<{ piece: SetPiece; tx0: number; tx1: number }>;
  checkpoints: number[];
  bossTx: number;
}

const AIR_ENEMIES = new Set<KitEnemy>(['buzzbomber', 'sol', 'coconuts']);

export class CourseBuilder {
  readonly terrain: TerrainMap;
  readonly objects = new LevelObjects();
  readonly loops: LoopPlacement[] = [];
  readonly report: CourseReport = { loops: [], splits: [], pieces: [], checkpoints: [], bossTx: 0 };
  tx = 0;
  /** Dynamic road elevation cursor (in tiles from top; smaller = higher up!). */
  floorTy = KIT_FLOOR;
  private enemyIdx = 0;
  private propIdx = 0;
  private giantRingPlaced = false;

  constructor(
    readonly spec: CourseSpec,
    readonly width: number
  ) {
    this.terrain = new TerrainMap(width, KIT_HEIGHT);
  }

  // -------------------------------------------------------------------------
  // Terrain primitives
  // -------------------------------------------------------------------------

  column(tx: number, topTy: number, topTile: number = TILE.GRASS_FLAT): void {
    if (tx < 0 || tx >= this.width) return;
    this.terrain.setTile(tx, topTy, topTile, 'solid');
    for (let ty = topTy + 1; ty < KIT_HEIGHT; ty++) this.terrain.setTile(tx, ty, TILE.DIRT_FULL, 'solid');
  }

  flat(tx0: number, tx1: number, ty = this.floorTy): void {
    for (let tx = tx0; tx <= tx1; tx++) this.column(tx, ty);
  }

  ledge(tx0: number, tx1: number, ty: number): void {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (tx >= 0 && tx < this.width) this.terrain.setTile(tx, ty, TILE.PLATFORM_GRASS, 'solid');
    }
  }

  block(tx0: number, tx1: number, ty0: number, ty1: number): void {
    for (let tx = tx0; tx <= tx1; tx++) {
      for (let ty = ty0; ty <= ty1; ty++) {
        if (tx >= 0 && tx < this.width && ty >= 0 && ty < KIT_HEIGHT) {
          this.terrain.setTile(tx, ty, ty === ty0 ? TILE.GRASS_FLAT : TILE.DIRT_FULL, 'solid');
        }
      }
    }
  }

  /** 14° gentle Sonic speed climb from `fromTy` up to `toTy` (4 tiles per step). */
  slopeUp14(fromTx: number, fromTy: number, toTy: number): number {
    let tx = fromTx;
    for (let ty = fromTy - 1; ty >= toTy; ty--) {
      this.column(tx++, ty, TILE.SLOPE_14_UP_1);
      this.column(tx++, ty, TILE.SLOPE_14_UP_2);
      this.column(tx++, ty, TILE.SLOPE_14_UP_3);
      this.column(tx++, ty, TILE.SLOPE_14_UP_4);
    }
    return tx;
  }

  /** 14° gentle Sonic speed descent from `fromTy` down to `toTy` (4 tiles per step). */
  slopeDown14(fromTx: number, fromTy: number, toTy: number): number {
    let tx = fromTx;
    for (let ty = fromTy; ty < toTy; ty++) {
      this.column(tx++, ty, TILE.SLOPE_14_DOWN_1);
      this.column(tx++, ty, TILE.SLOPE_14_DOWN_2);
      this.column(tx++, ty, TILE.SLOPE_14_DOWN_3);
      this.column(tx++, ty, TILE.SLOPE_14_DOWN_4);
    }
    return tx;
  }

  /** 26° climb from `fromTy` up to `toTy` (2 tiles per step); returns the next free column. */
  slopeUp26(fromTx: number, fromTy: number, toTy: number): number {
    let tx = fromTx;
    for (let ty = fromTy - 1; ty >= toTy; ty--) {
      this.column(tx++, ty, TILE.SLOPE_26_UP_A);
      this.column(tx++, ty, TILE.SLOPE_26_UP_B);
    }
    return tx;
  }

  /** 26° descent from `fromTy` down to `toTy` (2 tiles per step); returns the next free column. */
  slopeDown26(fromTx: number, fromTy: number, toTy: number): number {
    let tx = fromTx;
    for (let ty = fromTy; ty < toTy; ty++) {
      this.column(tx++, ty, TILE.SLOPE_26_DOWN_A);
      this.column(tx++, ty, TILE.SLOPE_26_DOWN_B);
    }
    return tx;
  }

  slopeUp45(fromTx: number, fromTy: number, toTy: number): number {
    let tx = fromTx;
    for (let ty = fromTy - 1; ty >= toTy; ty--) this.column(tx++, ty, TILE.SLOPE_45_UP);
    return tx;
  }

  slopeDown45(fromTx: number, fromTy: number, toTy: number): number {
    let tx = fromTx;
    for (let ty = fromTy; ty < toTy; ty++) this.column(tx++, ty, TILE.SLOPE_45_DOWN);
    return tx;
  }

  // -------------------------------------------------------------------------
  // Object helpers
  // -------------------------------------------------------------------------

  enemyAt(kind: KitEnemy, tx: number, floorTy: number, vx = -0.8, range = 40): void {
    const x = tx * T + 8;
    const yOff: Partial<Record<KitEnemy, number>> = {
      motobug: 14,
      crabmeat: 15,
      newtron: 19,
      buzzbomber: 72,
      sol: 64,
      coconuts: 70,
    };
    const y = floorTy * T - (yOff[kind] ?? 16);
    const e: EnemyObj = {
      x,
      y,
      startX: x,
      startY: y,
      vx: kind === 'newtron' ? 0 : vx,
      patrolRange: kind === 'newtron' ? 0 : range,
      kind,
      alive: true,
      phase: 0,
    };
    if (kind === 'coconuts') {
      e.vx = 0;
      e.vy = 0.75;
      e.patrolRange = 26;
    }
    if (kind === 'newtron') e.cloakAlpha = 0.25;
    this.objects.enemies.push(e);
  }

  /** Next enemy of the zone pool (ground enemies on the ground, flyers above it). */
  enemy(tx: number, floorTy = this.floorTy, groundOnly = false): void {
    const pool = groundOnly ? this.spec.enemies.filter((k) => !AIR_ENEMIES.has(k)) : this.spec.enemies;
    const list = pool.length > 0 ? pool : ['motobug' as KitEnemy];
    const kind = list[this.enemyIdx++ % list.length];
    this.enemyAt(kind, tx, floorTy);
  }

  monitor(tx: number, floorTy: number, kind: MonitorKind): void {
    this.objects.monitors.push({ x: tx * T + 8, y: floorTy * T, kind, broken: false });
  }

  rings(tx: number, ty: number, count: number, spacing = 22): void {
    this.objects.addRingLine(tx * T, ty * T - 24, count, spacing, 0);
  }

  prop(tx: number, floorTy = this.floorTy): void {
    const kind = this.spec.props[this.propIdx++ % 2];
    this.objects.scenery.push({ x: tx * T + 8, y: floorTy * T, kind });
  }

  spring(tx: number, floorTy: number, color: 'yellow' | 'red' = 'yellow', dir: 'up' | 'up_right' = 'up'): void {
    this.objects.springs.push({ x: tx * T + 8, y: floorTy * T, dir, color, animTimer: 0 });
  }

  /** Quicksand pool `widthTiles` wide whose surface is the top of row `surfaceTy` (dug into the ground). */
  sandPool(p0: number, widthTiles: number, surfaceTy: number): void {
    const pitTiles = QUICKSAND_PIT_DEPTH / T;
    for (let tx = p0; tx < p0 + widthTiles; tx++) {
      this.column(tx, surfaceTy + pitTiles);
      for (let ty = surfaceTy; ty < surfaceTy + pitTiles; ty++) this.terrain.setTile(tx, ty, TILE.EMPTY, 'solid');
    }
    this.objects.addQuicksand((p0 + widthTiles / 2) * T, surfaceTy * T, widthTiles * T);
  }

  /**
   * Low-route valley under the road from v0 to v1 (inclusive): valley floor at `lowTy`,
   * a 26° climb back to `roadTy` at its right end, and one-way catwalks at road level
   * everywhere except in `gaps` (falling through a gap lands in the valley).
   */
  valley(v0: number, v1: number, gaps: Array<[number, number]>, roadTy = this.floorTy): void {
    const lowTy = Math.min(KIT_LOW, roadTy + 8);
    const climbSteps = Math.max(1, lowTy - roadTy);
    const climb0 = v1 - climbSteps * 2 + 1;
    this.flat(v0, climb0 - 1, lowTy);
    this.slopeUp26(climb0, lowTy, roadTy);
    for (let tx = v0; tx <= v1 - 4; tx++) {
      if (gaps.some(([a, b]) => tx >= a && tx <= b)) continue;
      if (tx >= climb0 + climbSteps * 2 - 4) break;
      this.ledge(tx, tx, roadTy);
    }
  }

  // -------------------------------------------------------------------------
  // Segments
  // -------------------------------------------------------------------------

  private segStart(len: number): void {
    const a = this.tx;
    const fy = this.floorTy;
    this.flat(a, a + len - 1, fy);
    this.prop(a + 3, fy);
    this.rings(a + 9, fy, 6);
    this.monitor(a + len - 5, fy, 'ring');
    this.prop(a + len - 2, fy);
    this.tx += len;
  }

  private segRun(len: number, enemies = 2, monitor?: MonitorKind, dash = false): void {
    const a = this.tx;
    const fy = this.floorTy;
    this.flat(a, a + len - 1, fy);
    if (dash) this.objects.dashPads.push({ x: (a + 3) * T, y: fy * T, dir: 1, cooldown: 0 });
    this.rings(a + 4, fy, Math.min(8, Math.floor(len / 3)));
    for (let i = 0; i < enemies; i++) this.enemy(a + Math.floor(((i + 1) * len) / (enemies + 1)), fy);
    if (monitor) this.monitor(a + len - 4, fy, monitor);
    this.prop(a + 1, fy);
    if (len >= 22) this.prop(a + len - 2, fy);
    this.tx += len;
  }

  private segCheckpoint(): void {
    const a = this.tx;
    const fy = this.floorTy;
    this.flat(a, a + 5, fy);
    this.objects.checkpoints.push({ x: (a + 3) * T, y: fy * T, activated: false });
    this.report.checkpoints.push(a + 3);
    this.tx += 6;
  }

  private segLoop(): void {
    const a = this.tx;
    const fy = this.floorTy;
    this.flat(a, a + 35, fy);
    this.objects.dashPads.push({ x: (a + 5) * T, y: fy * T, dir: 1, cooldown: 0 });
    const c = a + 20;
    this.terrain.stampLoop(c, fy, 8);
    this.loops.push({ centerTx: c, bottomFloorTy: fy, radiusTiles: 8 });
    this.objects.addRingArc(c * T, fy * T - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);
    this.report.loops.push(c);
    this.tx += 36;
  }

  private segHill(len: number, height = 5): void {
    const a = this.tx;
    const fy = this.floorTy;
    const top = Math.max(16, fy - height);
    let tx = this.slopeUp26(a, fy, top);
    const descTiles = (fy - top) * 2;
    const plateauEnd = Math.max(tx + 2, a + len - descTiles - 1);
    this.flat(tx, plateauEnd, top);
    this.rings(tx + 1, top, Math.max(3, Math.floor((plateauEnd - tx) / 2)));
    this.enemy(Math.floor((tx + plateauEnd) / 2), top, true);
    this.prop(plateauEnd - 1, top);
    tx = this.slopeDown26(plateauEnd + 1, top, fy);
    this.flat(tx, a + len - 1, fy);
    this.tx += len;
  }

  /** Sweeping 14° Mega Drive speed rollercoaster waves with dash entry & overhead express ledges! */
  private segRollercoaster(waves: number, amp: number, icy = false): void {
    const a = this.tx;
    const fy = this.floorTy;
    this.flat(a, a + 5, fy);
    this.objects.dashPads.push({ x: (a + 2) * T, y: fy * T, dir: 1, cooldown: 0 });
    this.prop(a + 1, fy);
    let cur = a + 6;
    for (let w = 0; w < waves; w++) {
      const crest = Math.max(14, fy - amp);
      cur = this.slopeUp14(cur, fy, crest);
      this.flat(cur, cur + 3, crest);
      this.objects.addRingArc((cur + 2) * T, crest * T - 26, 36, -Math.PI * 0.85, -Math.PI * 0.15, 5);
      if (w % 2 === 0) this.prop(cur + 1, crest);
      // Overhead express reward platform spanning between wave crests!
      if (w === 0 && waves >= 2) {
        const skyTy = Math.max(10, crest - 7);
        this.ledge(cur + 4, cur + 15, skyTy);
        this.rings(cur + 5, skyTy, 5);
        this.monitor(cur + 13, skyTy, 'ring');
      }
      cur += 4;
      cur = this.slopeDown14(cur, crest, fy);
      if (w < waves - 1) {
        this.flat(cur, cur + 3, fy);
        this.enemy(cur + 2, fy, true);
        if (icy) this.objects.addIceSheet((cur + 2) * T, fy * T, 4 * T);
        cur += 4;
      }
    }
    this.flat(cur, cur + 3, fy);
    if (icy) {
      this.objects.addIceSheet((a + 3) * T, fy * T, 6 * T);
    }
    this.tx = cur + 4;
  }

  /** Dramatic mountain summit climb & drop, optionally hiding a breakable subterranean express tunnel! */
  private segMountain(height: number, tunnel = false, monitor?: MonitorKind): void {
    const a = this.tx;
    const fy = this.floorTy;
    const top = Math.max(14, fy - height);
    const slopeW = (fy - top) * 2;
    const totalW = slopeW * 2 + 28;

    // Lead-in ramp with dash pad so Sonic zooms right up the mountainside
    this.flat(a, a + 5, fy);
    this.objects.dashPads.push({ x: (a + 3) * T, y: fy * T, dir: 1, cooldown: 0 });
    this.prop(a + 1, fy);

    if (tunnel && height >= 8) {
      // Base subterranean tunnel at `fy` with breakable wall, S-tube speed boost & thick mountain roof above!
      this.flat(a + 6, a + totalW - 1, fy);
      // Carve ceiling slab 6 tiles above floor (leaves 6*16 = 96px clearance!)
      const ceilBot = fy - 7;
      const ceilTop = top;
      const roofStart = a + 6 + slopeW;
      const roofEnd = roofStart + 15;
      // Outer mountain slopes rise up to the summit skyway!
      this.spring(a + 5, fy, 'red', 'up_right');
      this.ledge(a + 9, a + 15, fy - 6);
      this.ledge(a + 17, roofStart - 1, top + 2);
      // Solid mountain cap forming the tunnel ceiling & summit road!
      this.block(roofStart, roofEnd, ceilTop, ceilBot);
      this.rings(roofStart + 2, ceilTop, 7);
      this.prop(roofStart + 3, ceilTop);
      this.prop(roofEnd - 2, ceilTop);
      if (monitor) this.monitor(Math.floor((roofStart + roofEnd) / 2), ceilTop, monitor);
      // Inside the subterranean tunnel: breakable wall + speed rings + enemy!
      this.objects.breakableWalls.push({ x: (roofStart + 3) * T, y: fy * T, broken: false });
      this.rings(roofStart + 5, fy, 6);
      this.objects.dashPads.push({ x: (roofEnd - 3) * T, y: fy * T, dir: 1, cooldown: 0 });
      // Descending sky-ledges off the summit back to the main road
      this.ledge(roofEnd + 2, roofEnd + 9, top + 4);
      this.objects.addRingArc((roofEnd + 5) * T, (top + 4) * T - 22, 28, -Math.PI * 0.85, -Math.PI * 0.15, 4);
      this.enemy(roofEnd + 10, fy, true);
    } else {
      // Full solid alpine peak climb -> scenic summit -> high-speed downhill plunge!
      let tx = this.slopeUp26(a + 6, fy, top);
      const summitEnd = tx + 15;
      this.flat(tx, summitEnd, top);
      this.prop(tx + 2, top);
      this.rings(tx + 4, top, 6);
      this.enemy(tx + 9, top, true);
      if (monitor) this.monitor(summitEnd - 3, top, monitor);
      this.prop(summitEnd - 1, top);
      tx = this.slopeDown26(summitEnd + 1, top, fy);
      this.flat(tx, a + totalW - 1, fy);
      this.objects.addRingArc((summitEnd + 4) * T, (top + 2) * T - 26, 36, -Math.PI * 0.85, -Math.PI * 0.15, 5);
    }
    this.tx += totalW;
  }

  /** Permanently elevates `floorTy` UP by `rise` tiles (runnable 26° speed ramp + sky reward). */
  private segClimb(rise: number, monitor?: MonitorKind): void {
    const a = this.tx;
    const fromTy = this.floorTy;
    const toTy = Math.max(16, fromTy - rise);
    const actualRise = fromTy - toTy;
    this.flat(a, a + 5, fromTy);
    this.objects.dashPads.push({ x: (a + 2) * T, y: fromTy * T, dir: 1, cooldown: 0 });
    this.prop(a + 1, fromTy);
    let tx = this.slopeUp26(a + 6, fromTy, toTy);
    this.flat(tx, tx + 5, toTy);
    this.rings(tx + 1, toTy, 3);
    if (monitor) this.monitor(tx + 4, toTy, monitor);
    this.floorTy = toTy;
    this.tx = a + actualRise * 2 + 12;
  }

  /** Permanently drops `floorTy` DOWN by `drop` tiles in an exhilarating downhill plunge! */
  private segPlunge(drop: number, icy = false): void {
    const a = this.tx;
    const fromTy = this.floorTy;
    const toTy = Math.min(KIT_FLOOR, fromTy + drop);
    const actualDrop = toTy - fromTy;
    this.flat(a, a + 5, fromTy);
    this.objects.dashPads.push({ x: (a + 2) * T, y: fromTy * T, dir: 1, cooldown: 0 });
    let tx = this.slopeDown26(a + 6, fromTy, toTy);
    // Floating jump-bonus ledge perched midway above the plunge
    const midTx = a + 6 + Math.floor(actualDrop * 0.8);
    const midTy = fromTy + Math.max(1, Math.floor(actualDrop * 0.3));
    this.ledge(midTx, midTx + 6, midTy);
    this.rings(midTx + 1, midTy, 4);
    this.flat(tx, tx + 5, toTy);
    if (icy) this.objects.addIceSheet((tx + 2) * T, toTy * T, 6 * T);
    this.objects.addRingArc((tx + 2) * T, toTy * T - 26, 36, -Math.PI * 0.85, -Math.PI * 0.15, 5);
    this.floorTy = toTy;
    this.tx = a + actualDrop * 2 + 12;
  }

  /** Scenic canyon crossed by sagging bridges, collapsing spans & swinging pendulums over a rich lower valley. */
  private segBridgeCanyon(len: number, pendulums = false, monitor?: MonitorKind): void {
    const a = this.tx;
    const fy = this.floorTy;
    const lowTy = Math.min(KIT_LOW, fy + 8);
    const v0 = a + 4;
    const v1 = a + len - 1;
    this.flat(a, a + 3, fy);
    this.prop(a + 1, fy);
    this.spring(a + 2, fy, 'yellow');

    // Lower safety valley + climb-out ramp at right end (zero death pits!)
    const climbSteps = Math.max(1, lowTy - fy);
    const climb0 = v1 - climbSteps * 2 + 1;
    this.flat(v0, climb0 - 1, lowTy);
    this.slopeUp26(climb0, lowTy, fy);
    this.rings(v0 + 3, lowTy, 8);
    this.enemy(v0 + 13, lowTy, true);

    // Mid crossing: sagging biome bridge + central island + pendulum/collapsing span!
    const bridgeLen = 10;
    this.objects.addBridge(v0 * T, fy * T, bridgeLen);
    this.objects.addRingArc((v0 + bridgeLen / 2) * T, fy * T - 26, 34, -Math.PI * 0.85, -Math.PI * 0.15, 5);
    const midIsland0 = v0 + bridgeLen;
    const midIsland1 = Math.min(climb0 - 10, midIsland0 + 8);
    if (midIsland1 > midIsland0 + 2) {
      this.ledge(midIsland0, midIsland1, fy);
      this.enemy(Math.floor((midIsland0 + midIsland1) / 2), fy, true);
      if (pendulums) {
        this.objects.addSwingingPlatform((midIsland1 + 5) * T, (fy - 6) * T, 4, 0.9, 0.032, 0);
      } else {
        this.objects.addCollapsingLedge((midIsland1 + 4) * T, fy * T, 64);
      }
    }

    // High canopy ledges reached via the opening yellow spring
    const highTy = Math.max(12, fy - 9);
    for (let lx = a + 5; lx + 6 < v1 - 8; lx += 12) {
      this.ledge(lx, lx + 6, highTy);
      this.rings(lx + 1, highTy, 3);
    }
    if (monitor) this.monitor(a + 19, highTy, monitor);
    this.tx += len;
  }

  /** High-energy Casino/Studiopolis Pinball Bumper chamber with radial bumpers & upper cache! */
  private segBumperHall(len: number, monitor?: MonitorKind): void {
    const a = this.tx;
    const fy = this.floorTy;
    this.flat(a, a + len - 1, fy);
    this.prop(a + 2, fy);
    this.prop(a + len - 3, fy);

    // Pinball bumper cluster in staggered diamond pattern
    const mid = a + Math.floor(len / 2);
    const offsets: Array<[number, number]> = [
      [-8, -3],
      [-2, -6],
      [4, -3],
      [10, -6],
    ];
    for (const [ox, oy] of offsets) {
      this.objects.addBumper((mid + ox) * T, (fy + oy) * T);
    }
    this.objects.addRingArc(mid * T, (fy - 6) * T, 52, -Math.PI * 0.9, -Math.PI * 0.1, 7);

    // Elevated treasure balcony accessible by bouncing off the bumpers!
    const topTy = Math.max(14, fy - 10);
    this.ledge(mid - 7, mid + 7, topTy);
    this.rings(mid - 5, topTy, 5);
    if (monitor) this.monitor(mid, topTy, monitor);
    this.enemy(a + 7, fy, true);
    this.tx += len;
  }

  private segSplit(len: number, giantRing: boolean, valleyPiece?: SetPiece, style: SplitStyle = 'classic'): void {
    const a = this.tx;
    const fy = this.floorTy;
    const lowTy = Math.min(KIT_LOW, fy + 8);
    const highTy = Math.min(KIT_HIGH, fy - 10);
    const v0 = a + 5;
    const v1 = a + len - 1;
    // Lead-in with spring up to the high route
    this.flat(a, a + 4, fy);
    this.spring(a + 2, fy, style === 'canopy' ? 'red' : 'yellow');

    // MID: catwalk / bridge / pendulum variation; LOW: valley under them
    const gaps: Array<[number, number]> = [];
    if (style === 'bridges') {
      gaps.push([v0 + 4, v0 + 15], [v0 + 24, v0 + 33]);
      this.valley(v0, v1, gaps, fy);
      this.objects.addBridge((v0 + 4) * T, fy * T, 12);
      this.objects.addCollapsingLedge((v0 + 27) * T, fy * T, 64);
    } else if (style === 'pendulum') {
      gaps.push([v0 + 6, v0 + 16], [v0 + 24, v0 + 34]);
      this.valley(v0, v1, gaps, fy);
      this.objects.addSwingingPlatform((v0 + 11) * T, (fy - 6) * T, 4, 0.85, 0.032, 0);
      this.objects.addSwingingPlatform((v0 + 29) * T, (fy - 6) * T, 4, 0.85, 0.032, Math.PI);
    } else {
      for (let g = v0 + 9; g < v1 - 18; g += 13) gaps.push([g, g + 2]);
      this.valley(v0, v1, gaps, fy);
    }
    for (const [g] of gaps) {
      this.objects.addRingArc((g + 1.5) * T, fy * T - 18, 28, -Math.PI * 0.85, -Math.PI * 0.15, 3);
    }

    // LOW route rewards & hazards
    this.rings(v0 + 2, lowTy, 8);
    this.enemy(v0 + 12, lowTy, true);
    this.monitor(v1 - 18, lowTy, 'ring');
    if (valleyPiece === 'ice_runway') this.objects.addIceSheet(((v0 + v1 - 16) / 2) * T, lowTy * T, (v1 - 16 - v0) * T);
    if (valleyPiece === 'sand_pit') this.sandPool(v0 + 3, 6, lowTy);

    // HIGH route: tiered one-way ledges over the road
    let lastLedge = a;
    const step = style === 'canopy' ? 12 : 11;
    let tierShift = 0;
    for (let lx = a; lx + 7 <= v1 - 10; lx += step) {
      const ty = style === 'canopy' ? Math.max(12, highTy - (tierShift++ % 2) * 2) : highTy;
      this.ledge(lx, lx + 7, ty);
      this.rings(lx + 1, ty, 3);
      lastLedge = lx + 7;
    }
    this.enemyAt(this.spec.enemies.find((k) => AIR_ENEMIES.has(k)) ?? 'buzzbomber', a + Math.floor(len / 2), highTy - 1);
    this.monitor(a + 13, highTy, this.spec.act === 1 ? 'shoes' : 'lightning');

    // Character-exclusive secret routes (Knuckles breakable-wall shortcut + Tails/Super Sky Cache!)
    const skyTy = Math.max(8, highTy - 6);
    const skyX0 = a + Math.floor(len * 0.36);
    if (skyX0 + 8 < v1 - 6 && highTy - skyTy >= 4) {
      // Solid platform footing for the Knuckles breakable wall & diagonal launch spring (never floats!)
      this.ledge(skyX0 - 4, skyX0, highTy);
      this.objects.breakableWalls.push({ x: (skyX0 - 3) * T, y: highTy * T, broken: false });
      this.spring(skyX0 - 1, highTy, 'red', 'up_right');
      // High Sky Cache reachable by Tails Flight, Super Flight, or Knuckles breaking through the wall!
      this.ledge(skyX0, skyX0 + 7, skyTy);
      this.objects.addRingArc((skyX0 + 3.5) * T, skyTy * T - 22, 30, -Math.PI * 0.85, -Math.PI * 0.15, 5);
      this.monitor(skyX0 + 5, skyTy, this.spec.act === 2 ? 'invincibility' : 'flame');
    }

    if (giantRing && !this.giantRingPlaced) {
      this.giantRingPlaced = true;
      this.objects.giantRings.push({ x: (lastLedge - 3) * T, y: highTy * T - 34, collected: false, flashTimer: 0 });
    }
    this.report.splits.push({ tx0: a, tx1: v1 });
    this.tx += len;
  }

  /** Zone set piece; runs at the current `floorTy`. */
  private segPiece(piece: SetPiece): void {
    const a = this.tx;
    const fy = this.floorTy;
    const lowTy = Math.min(KIT_LOW, fy + 8);
    let len = 0;
    switch (piece) {
      case 'ice_runway': {
        len = 40;
        this.flat(a, a + len - 1, fy);
        this.objects.addIceSheet((a + 20) * T, fy * T, 36 * T);
        this.rings(a + 4, fy, 8);
        this.objects.addRingArc((a + 30) * T, fy * T - 30, 40, -Math.PI * 0.85, -Math.PI * 0.15, 5);
        this.enemy(a + 14, fy, true);
        this.enemy(a + 27, fy, true);
        this.prop(a + 1, fy);
        this.prop(a + len - 2, fy);
        break;
      }
      case 'ice_steps': {
        len = 34;
        this.flat(a, a + len - 1, fy);
        const steps: Array<[number, number]> = [
          [a + 4, fy - 3],
          [a + 11, fy - 6],
          [a + 18, fy - 9],
          [a + 25, fy - 6],
        ];
        for (const [sx, ty] of steps) {
          this.ledge(sx, sx + 5, ty);
          this.objects.addIceSheet((sx + 3) * T, ty * T, 6 * T);
          this.rings(sx + 1, ty, 3);
        }
        this.monitor(a + 21, fy - 9, 'ring');
        this.objects.addIceSheet((a + 17) * T, fy * T, 30 * T);
        this.enemy(a + 16, fy, true);
        break;
      }
      case 'vine_gap':
      case 'vine_chain': {
        const gap = piece === 'vine_gap' ? 12 : 20;
        len = gap + 18;
        this.flat(a, a + 1, fy);
        this.valley(a + 2, a + len - 1, [[a + 2, a + 2 + gap - 1]], fy);
        const vines = piece === 'vine_gap' ? 2 : 3;
        for (let i = 0; i < vines; i++) {
          const vx = a + 2 + Math.round(((i + 0.5) * gap) / vines);
          this.objects.addVine(vx * T, (fy - 10) * T, 96, 0.85, 0.035, i * 1.4);
        }
        this.objects.addRingArc((a + 2 + gap / 2) * T, (fy - 6) * T, 40, -Math.PI * 0.85, -Math.PI * 0.15, 5);
        this.rings(a + 4, lowTy, 6);
        this.enemy(a + 2 + gap + 4, fy, true);
        break;
      }
      case 'sand_pit':
      case 'sand_steps': {
        const pools = piece === 'sand_pit' ? 1 : 3;
        len = 4 + pools * 11;
        this.flat(a, a + len - 1, fy);
        for (let i = 0; i < pools; i++) {
          const p0 = a + 3 + i * 11;
          this.sandPool(p0, 8, fy);
          this.objects.addRingArc((p0 + 4) * T, fy * T - 26, 44, -Math.PI * 0.85, -Math.PI * 0.15, 5);
          if (i < pools - 1) this.enemy(p0 + 9, fy, true);
        }
        this.prop(a + 1, fy);
        break;
      }
      case 'neon_bridge': {
        len = 36;
        this.flat(a, a + 1, fy);
        const gap0 = a + 2;
        const gap1 = a + 21;
        this.valley(a + 2, a + len - 1, [[gap0, gap1]], fy);
        for (let i = 0; i < 4; i++) {
          const nx = gap0 + 2 + i * 5;
          this.objects.addNeonPlatform(nx * T, fy * T, 48, 150, 100, i * 30);
          this.rings(nx - 1, fy, 2, 16);
        }
        this.rings(a + 4, lowTy, 8);
        this.enemy(gap1 + 6, fy, true);
        break;
      }
      case 'neon_tower': {
        len = 26;
        this.flat(a, a + len - 1, fy);
        const pads: Array<[number, number]> = [
          [a + 5, fy - 4],
          [a + 11, fy - 8],
          [a + 5, fy - 12],
        ];
        pads.forEach(([px, ty], i) => this.objects.addNeonPlatform((px + 2) * T, ty * T, 64, 160, 110, i * 40));
        this.ledge(a + 12, a + 22, fy - 15);
        this.rings(a + 13, fy - 15, 4);
        this.monitor(a + 20, fy - 15, 'invincibility');
        this.enemy(a + 18, fy, true);
        this.prop(a + 1, fy);
        break;
      }
      case 'grav_wall': {
        len = 30;
        this.flat(a, a + len - 1, fy);
        this.block(a + 12, a + 17, fy - 10, fy - 1);
        this.objects.addGravityZone((a + 10) * T, 14 * T, 0.4);
        this.rings(a + 12, fy - 10, 4, 18);
        this.objects.addRingArc((a + 9) * T, (fy - 6) * T, 30, -Math.PI * 0.85, -Math.PI * 0.15, 5);
        this.enemy(a + 24, fy, true);
        this.prop(a + 1, fy);
        break;
      }
      case 'grav_gap': {
        len = 40;
        this.flat(a, a + 1, fy);
        const gap1 = a + 19;
        this.valley(a + 2, a + len - 1, [[a + 2, gap1]], fy);
        this.objects.addGravityZone((a + 11) * T, 22 * T, 0.45);
        this.objects.addRingArc((a + 11) * T, (fy - 4) * T, 70, -Math.PI * 0.9, -Math.PI * 0.1, 9);
        this.rings(a + 4, lowTy, 8);
        this.enemy(gap1 + 5, fy, true);
        break;
      }
      case 'laser_hall': {
        len = 34;
        this.flat(a, a + len - 1, fy);
        this.block(a + 2, a + len - 3, fy - 14, fy - 7);
        for (let i = 0; i < 4; i++) {
          this.objects.addLaserGate((a + 7 + i * 6) * T + 8, fy * T, 140, 48, 6 * T, i * 35);
        }
        this.rings(a + 5, fy, 10, 24);
        this.monitor(a + 3, fy, 'bubble');
        break;
      }
    }
    this.report.pieces.push({ piece, tx0: a, tx1: a + len - 1 });
    this.tx += len;
  }

  private segBoss(): void {
    const a = this.tx;
    this.floorTy = KIT_FLOOR;
    this.flat(a, this.width - 1, KIT_FLOOR);
    this.report.bossTx = a + 17;
  }

  build(): LevelData {
    for (const s of this.spec.segments) {
      switch (s.k) {
        case 'start':
          this.segStart(s.len);
          break;
        case 'run':
          this.segRun(s.len, s.enemies, s.monitor, s.dash);
          break;
        case 'checkpoint':
          this.segCheckpoint();
          break;
        case 'loop':
          this.segLoop();
          break;
        case 'hill':
          this.segHill(s.len, s.height);
          break;
        case 'rollercoaster':
          this.segRollercoaster(s.waves, s.amp, s.icy);
          break;
        case 'mountain':
          this.segMountain(s.height, s.tunnel, s.monitor);
          break;
        case 'climb':
          this.segClimb(s.rise, s.monitor);
          break;
        case 'plunge':
          this.segPlunge(s.drop, s.icy);
          break;
        case 'bridge_canyon':
          this.segBridgeCanyon(s.len, s.pendulums, s.monitor);
          break;
        case 'bumper_hall':
          this.segBumperHall(s.len, s.monitor);
          break;
        case 'split':
          this.segSplit(s.len, Boolean(s.giantRing), s.valley, s.style);
          break;
        case 'piece':
          this.segPiece(s.piece);
          break;
        case 'boss':
          this.segBoss();
          break;
      }
    }
    const level: LevelData = {
      name: this.spec.name,
      zoneName: this.spec.zoneName,
      actNumber: this.spec.act,
      biome: this.spec.biome,
      theme: this.spec.act === 2 ? 'sunset' : 'morning',
      terrain: this.terrain,
      objects: this.objects,
      loops: this.loops,
      spawnX: 64,
      spawnY: KIT_FLOOR * T - 22,
    };
    const homeX = this.report.bossTx * T;
    const floorY = KIT_FLOOR * T;
    if (this.spec.act === 2) placeCapsule(level, homeX + 150, floorY);
    placeBoss(level, this.spec.boss, homeX, floorY);
    this.objects.scenery.push({ x: homeX - 186, y: floorY, kind: this.spec.props[0] });
    this.objects.scenery.push({ x: homeX + 186, y: floorY, kind: this.spec.props[1] });

    // Dynamic biome-specific Boss Arena features (keeps groundTy === KIT_FLOOR & Act 2 Capsule at homeX+150 clear!)
    const bossTx = this.report.bossTx;
    const isAct2 = this.spec.act === 2;
    const rightLedge0 = isAct2 ? bossTx + 2 : bossTx + 7;
    const rightLedge1 = isAct2 ? bossTx + 5 : bossTx + 10;
    if (this.spec.biome === 'ice') {
      // Slippery frozen arena core + flanking snow ledges
      this.objects.addIceSheet(homeX, floorY, 260);
      this.ledge(bossTx - 10, bossTx - 7, KIT_FLOOR - 4);
      this.ledge(rightLedge0, rightLedge1, KIT_FLOOR - 4);
    } else if (this.spec.biome === 'jungle') {
      // Elevated canopy tactical branches on both arena flanks
      this.ledge(bossTx - 10, bossTx - 6, KIT_FLOOR - 4);
      this.ledge(isAct2 ? bossTx + 2 : bossTx + 6, isAct2 ? bossTx + 5 : bossTx + 10, KIT_FLOOR - 4);
    } else if (this.spec.biome === 'desert') {
      // Twin carved sandstone sanctuary plinths for dodging ground eruptions & sandstorms
      this.ledge(bossTx - 10, bossTx - 7, KIT_FLOOR - 4);
      this.ledge(rightLedge0, rightLedge1, KIT_FLOOR - 4);
    } else if (this.spec.biome === 'neon') {
      // Alternating neon light platforms on the arena flanks (+ elevated bumpers for Pinball!)
      this.objects.addNeonPlatform(homeX - 128, (KIT_FLOOR - 4) * T, 64, 180, 120, 0);
      this.objects.addNeonPlatform(isAct2 ? homeX + 64 : homeX + 128, (KIT_FLOOR - 4) * T, 64, 180, 120, 90);
      if (this.spec.boss === 'eggmobile_pinball') {
        this.objects.addBumper(homeX - 154, floorY - 96);
        this.objects.addBumper(homeX + 86, floorY - 96);
      }
    } else if (this.spec.biome === 'fortress') {
      if (this.spec.boss === 'eggmobile_omega') {
        // Final Boss Omega Arena: twin anti-gravity boost columns + elevated tactical decks (clear of Capsule!)
        this.objects.addGravityZone(homeX - 132, 72, 0.56);
        this.objects.addGravityZone(homeX + 68, 72, 0.56);
        this.ledge(bossTx - 10, bossTx - 6, KIT_FLOOR - 5);
        this.ledge(bossTx + 2, bossTx + 5, KIT_FLOOR - 5);
      } else {
        // Guardian Arena: central low-gravity field to reach aerial plasma volleys
        this.objects.addGravityZone(homeX, 128, 0.55);
      }
    }
    return level;
  }
}

/** Width (tiles) a recipe needs: the exact sum of its segments plus the 34-tile boss arena. */
export function courseWidth(segments: Segment[]): number {
  const pieceLen: Record<SetPiece, number> = {
    ice_runway: 40,
    ice_steps: 34,
    vine_gap: 30,
    vine_chain: 38,
    sand_pit: 15,
    sand_steps: 37,
    neon_bridge: 36,
    neon_tower: 26,
    grav_wall: 30,
    grav_gap: 40,
    laser_hall: 34,
  };
  let w = 0;
  let simFloor = KIT_FLOOR;
  for (const s of segments) {
    if (s.k === 'start' || s.k === 'run' || s.k === 'hill' || s.k === 'split' || s.k === 'bridge_canyon' || s.k === 'bumper_hall') {
      w += s.len;
    } else if (s.k === 'checkpoint') {
      w += 6;
    } else if (s.k === 'loop') {
      w += 36;
    } else if (s.k === 'rollercoaster') {
      w += 10 + s.waves * (s.amp * 8 + 4) + (s.waves > 1 ? (s.waves - 1) * 4 : 0);
    } else if (s.k === 'mountain') {
      const top = Math.max(14, simFloor - s.height);
      w += (simFloor - top) * 4 + 28;
    } else if (s.k === 'climb') {
      const toTy = Math.max(16, simFloor - s.rise);
      w += (simFloor - toTy) * 2 + 12;
      simFloor = toTy;
    } else if (s.k === 'plunge') {
      const toTy = Math.min(KIT_FLOOR, simFloor + s.drop);
      w += (toTy - simFloor) * 2 + 12;
      simFloor = toTy;
    } else if (s.k === 'piece') {
      w += pieceLen[s.piece];
    } else if (s.k === 'boss') {
      w += 34;
      simFloor = KIT_FLOOR;
    }
  }
  return w;
}

export function buildCourse(spec: CourseSpec): LevelData {
  return new CourseBuilder(spec, courseWidth(spec.segments)).build();
}

/** Builder + report, for tests. */
export function buildCourseWithReport(spec: CourseSpec): { level: LevelData; report: CourseReport } {
  const b = new CourseBuilder(spec, courseWidth(spec.segments));
  const level = b.build();
  return { level, report: b.report };
}
