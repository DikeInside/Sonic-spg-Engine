import { TILE_SIZE } from '../engine/constants';
import { TerrainMap } from '../engine/terrain';
import { TILE } from '../engine/tiles';
import { BiomeId } from './biome';
import { placeBoss, placeCapsule } from './editorOps';
import { LevelData, LoopPlacement } from './levelEmeraldCoast';
import { EnemyObj, LevelObjects, MonitorKind, QUICKSAND_PIT_DEPTH, ZoneSceneryKind } from './objects';
import { ZoneBossKind } from './zoneBosses';

/**
 * Course builder for the Zone 4–8 acts. A level is a recipe of segments laid left to right
 * on a cursor; every segment keeps the three routes of the official acts:
 * - MID  (FLOOR): the main road, with loops, dash pads and the zone gimmick
 * - HIGH (HIGH):  one-way ledges reached by yellow springs, with the best rewards
 * - LOW  (LOW):   valleys under one-way catwalks; falling through a gap lands here, never in a death pit
 */

const T = TILE_SIZE;

export const KIT_HEIGHT = 56;
/** Main road surface. */
export const KIT_FLOOR = 40;
/** Valley floor of the low route (7 tiles = 112 px under the road). */
export const KIT_LOW = 47;
/** One-way ledges of the high route (9 tiles = 144 px over the road). */
export const KIT_HIGH = 31;

export type KitEnemy = EnemyObj['kind'];

export type Segment =
  | { k: 'start'; len: number }
  | { k: 'run'; len: number; enemies?: number; monitor?: MonitorKind }
  | { k: 'checkpoint' }
  | { k: 'loop' }
  | { k: 'hill'; len: number }
  | { k: 'split'; len: number; giantRing?: boolean; valley?: SetPiece }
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

  flat(tx0: number, tx1: number, ty = KIT_FLOOR): void {
    for (let tx = tx0; tx <= tx1; tx++) this.column(tx, ty);
  }

  ledge(tx0: number, tx1: number, ty: number): void {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (tx >= 0 && tx < this.width) this.terrain.setTile(tx, ty, TILE.PLATFORM_GRASS, 'solid');
    }
  }

  block(tx0: number, tx1: number, ty0: number, ty1: number): void {
    for (let tx = tx0; tx <= tx1; tx++) {
      for (let ty = ty0; ty <= ty1; ty++) this.terrain.setTile(tx, ty, ty === ty0 ? TILE.GRASS_FLAT : TILE.DIRT_FULL, 'solid');
    }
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
    const e: EnemyObj = { x, y, startX: x, startY: y, vx: kind === 'newtron' ? 0 : vx, patrolRange: kind === 'newtron' ? 0 : range, kind, alive: true, phase: 0 };
    if (kind === 'coconuts') {
      e.vx = 0;
      e.vy = 0.75;
      e.patrolRange = 26;
    }
    if (kind === 'newtron') e.cloakAlpha = 0.25;
    this.objects.enemies.push(e);
  }

  /** Next enemy of the zone pool (ground enemies on the ground, flyers above it). */
  enemy(tx: number, floorTy = KIT_FLOOR, groundOnly = false): void {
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

  prop(tx: number, floorTy = KIT_FLOOR): void {
    const kind = this.spec.props[this.propIdx++ % 2];
    this.objects.scenery.push({ x: tx * T + 8, y: floorTy * T, kind });
  }

  spring(tx: number, floorTy: number, color: 'yellow' | 'red' = 'yellow'): void {
    this.objects.springs.push({ x: tx * T + 8, y: floorTy * T, dir: 'up', color, animTimer: 0 });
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
   * Low-route valley under the road from v0 to v1 (inclusive): valley floor at KIT_LOW,
   * a 26° climb back to the road at its right end, and one-way catwalks at road level
   * everywhere except in `gaps` (falling through a gap lands in the valley).
   */
  valley(v0: number, v1: number, gaps: Array<[number, number]>): void {
    const climb0 = v1 - 13;
    this.flat(v0, climb0 - 1, KIT_LOW);
    this.slopeUp26(climb0, KIT_LOW, KIT_FLOOR);
    for (let tx = v0; tx <= v1 - 4; tx++) {
      if (gaps.some(([a, b]) => tx >= a && tx <= b)) continue;
      if (tx >= climb0 + 10) break;
      this.ledge(tx, tx, KIT_FLOOR);
    }
  }

  // -------------------------------------------------------------------------
  // Segments
  // -------------------------------------------------------------------------

  private segStart(len: number): void {
    const a = this.tx;
    this.flat(a, a + len - 1);
    this.prop(a + 3);
    this.rings(a + 9, KIT_FLOOR, 6);
    this.monitor(a + len - 5, KIT_FLOOR, 'ring');
    this.prop(a + len - 2);
    this.tx += len;
  }

  private segRun(len: number, enemies = 2, monitor?: MonitorKind): void {
    const a = this.tx;
    this.flat(a, a + len - 1);
    this.rings(a + 3, KIT_FLOOR, Math.min(8, Math.floor(len / 3)));
    for (let i = 0; i < enemies; i++) this.enemy(a + Math.floor(((i + 1) * len) / (enemies + 1)));
    if (monitor) this.monitor(a + len - 4, KIT_FLOOR, monitor);
    this.prop(a + 1);
    this.tx += len;
  }

  private segCheckpoint(): void {
    const a = this.tx;
    this.flat(a, a + 5);
    this.objects.checkpoints.push({ x: (a + 3) * T, y: KIT_FLOOR * T, activated: false });
    this.report.checkpoints.push(a + 3);
    this.tx += 6;
  }

  private segLoop(): void {
    const a = this.tx;
    this.flat(a, a + 35);
    this.objects.dashPads.push({ x: (a + 5) * T, y: KIT_FLOOR * T, dir: 1, cooldown: 0 });
    const c = a + 20;
    this.terrain.stampLoop(c, KIT_FLOOR, 8);
    this.loops.push({ centerTx: c, bottomFloorTy: KIT_FLOOR, radiusTiles: 8 });
    this.objects.addRingArc(c * T, KIT_FLOOR * T - 112, 92, -Math.PI * 0.85, -Math.PI * 0.15, 9);
    this.report.loops.push(c);
    this.tx += 36;
  }

  private segHill(len: number): void {
    const a = this.tx;
    const top = KIT_FLOOR - 4;
    let tx = this.slopeUp45(a, KIT_FLOOR, top);
    const plateauEnd = a + len - 5;
    this.flat(tx, plateauEnd, top);
    this.rings(tx + 1, top, Math.max(3, Math.floor((plateauEnd - tx) / 2)));
    this.enemy(Math.floor((tx + plateauEnd) / 2), top, true);
    this.prop(plateauEnd - 1, top);
    tx = this.slopeDown45(plateauEnd + 1, top, KIT_FLOOR);
    this.flat(tx, a + len - 1);
    this.tx += len;
  }

  private segSplit(len: number, giantRing: boolean, valleyPiece?: SetPiece): void {
    const a = this.tx;
    const v0 = a + 5;
    const v1 = a + len - 1;
    // Lead-in with the spring up to the high route
    this.flat(a, a + 4);
    this.spring(a + 2, KIT_FLOOR);
    // MID: catwalk pieces with gaps; LOW: valley under them
    const gaps: Array<[number, number]> = [];
    for (let g = v0 + 9; g < v1 - 18; g += 13) gaps.push([g, g + 2]);
    this.valley(v0, v1, gaps);
    for (const [g] of gaps) this.objects.addRingArc((g + 1.5) * T, KIT_FLOOR * T - 18, 28, -Math.PI * 0.85, -Math.PI * 0.15, 3);
    // LOW route rewards and threats
    this.rings(v0 + 2, KIT_LOW, 8);
    this.enemy(v0 + 12, KIT_LOW, true);
    this.monitor(v1 - 16, KIT_LOW, 'ring');
    if (valleyPiece === 'ice_runway') this.objects.addIceSheet(((v0 + v1 - 14) / 2) * T, KIT_LOW * T, (v1 - 14 - v0) * T);
    if (valleyPiece === 'sand_pit') this.sandPool(v0 + 3, 6, KIT_LOW);
    // HIGH route: one-way ledges 144 px over the road
    let lastLedge = a;
    for (let lx = a; lx + 7 <= v1 - 10; lx += 11) {
      this.ledge(lx, lx + 7, KIT_HIGH);
      this.rings(lx + 1, KIT_HIGH, 3);
      lastLedge = lx + 7;
    }
    this.enemyAt(this.spec.enemies.find((k) => AIR_ENEMIES.has(k)) ?? 'buzzbomber', a + Math.floor(len / 2), KIT_HIGH - 1);
    this.monitor(a + 13, KIT_HIGH, this.spec.act === 1 ? 'shoes' : 'lightning');
    if (giantRing && !this.giantRingPlaced) {
      this.giantRingPlaced = true;
      this.objects.giantRings.push({ x: (lastLedge - 3) * T, y: KIT_HIGH * T - 34, collected: false, flashTimer: 0 });
    }
    this.report.splits.push({ tx0: a, tx1: v1 });
    this.tx += len;
  }

  /** Zone set piece; returns its width in tiles. */
  private segPiece(piece: SetPiece): void {
    const a = this.tx;
    let len = 0;
    switch (piece) {
      case 'ice_runway': {
        len = 40;
        this.flat(a, a + len - 1);
        this.objects.addIceSheet((a + 20) * T, KIT_FLOOR * T, 36 * T);
        this.rings(a + 4, KIT_FLOOR, 8);
        this.objects.addRingArc((a + 30) * T, KIT_FLOOR * T - 30, 40, -Math.PI * 0.85, -Math.PI * 0.15, 5);
        this.enemy(a + 14, KIT_FLOOR, true);
        this.enemy(a + 27, KIT_FLOOR, true);
        this.prop(a + 1);
        this.prop(a + len - 2);
        break;
      }
      case 'ice_steps': {
        len = 34;
        this.flat(a, a + len - 1);
        const steps: Array<[number, number]> = [
          [a + 4, KIT_FLOOR - 3],
          [a + 11, KIT_FLOOR - 6],
          [a + 18, KIT_FLOOR - 9],
          [a + 25, KIT_FLOOR - 6],
        ];
        for (const [sx, ty] of steps) {
          this.ledge(sx, sx + 5, ty);
          this.objects.addIceSheet((sx + 3) * T, ty * T, 6 * T);
          this.rings(sx + 1, ty, 3);
        }
        this.monitor(a + 21, KIT_FLOOR - 9, 'ring');
        this.objects.addIceSheet((a + 17) * T, KIT_FLOOR * T, 30 * T);
        this.enemy(a + 16, KIT_FLOOR, true);
        break;
      }
      case 'vine_gap':
      case 'vine_chain': {
        const gap = piece === 'vine_gap' ? 12 : 20;
        len = gap + 18;
        this.flat(a, a + 1);
        this.valley(a + 2, a + len - 1, [[a + 2, a + 2 + gap - 1]]);
        const vines = piece === 'vine_gap' ? 2 : 3;
        for (let i = 0; i < vines; i++) {
          const vx = a + 2 + Math.round(((i + 0.5) * gap) / vines);
          this.objects.addVine(vx * T, (KIT_FLOOR - 10) * T, 96, 0.85, 0.035, i * 1.4);
        }
        this.objects.addRingArc((a + 2 + gap / 2) * T, (KIT_FLOOR - 6) * T, 40, -Math.PI * 0.85, -Math.PI * 0.15, 5);
        this.rings(a + 4, KIT_LOW, 6);
        this.enemy(a + 2 + gap + 4, KIT_FLOOR, true);
        break;
      }
      case 'sand_pit':
      case 'sand_steps': {
        const pools = piece === 'sand_pit' ? 1 : 3;
        len = 4 + pools * 11;
        this.flat(a, a + len - 1);
        for (let i = 0; i < pools; i++) {
          const p0 = a + 3 + i * 11;
          this.sandPool(p0, 8, KIT_FLOOR);
          this.objects.addRingArc((p0 + 4) * T, KIT_FLOOR * T - 26, 44, -Math.PI * 0.85, -Math.PI * 0.15, 5);
          if (i < pools - 1) this.enemy(p0 + 9, KIT_FLOOR, true);
        }
        this.prop(a + 1);
        break;
      }
      case 'neon_bridge': {
        len = 36;
        this.flat(a, a + 1);
        const gap0 = a + 2;
        const gap1 = a + 21;
        this.valley(a + 2, a + len - 1, [[gap0, gap1]]);
        for (let i = 0; i < 4; i++) {
          const nx = gap0 + 2 + i * 5;
          this.objects.addNeonPlatform(nx * T, KIT_FLOOR * T, 48, 150, 100, i * 30);
          this.rings(nx - 1, KIT_FLOOR, 2, 16);
        }
        this.rings(a + 4, KIT_LOW, 8);
        this.enemy(gap1 + 6, KIT_FLOOR, true);
        break;
      }
      case 'neon_tower': {
        len = 26;
        this.flat(a, a + len - 1);
        const pads: Array<[number, number]> = [
          [a + 5, KIT_FLOOR - 4],
          [a + 11, KIT_FLOOR - 8],
          [a + 5, KIT_FLOOR - 12],
        ];
        pads.forEach(([px, ty], i) => this.objects.addNeonPlatform((px + 2) * T, ty * T, 64, 160, 110, i * 40));
        this.ledge(a + 12, a + 22, KIT_FLOOR - 15);
        this.rings(a + 13, KIT_FLOOR - 15, 4);
        this.monitor(a + 20, KIT_FLOOR - 15, 'invincibility');
        this.enemy(a + 18, KIT_FLOOR, true);
        this.prop(a + 1);
        break;
      }
      case 'grav_wall': {
        len = 30;
        this.flat(a, a + len - 1);
        // A 10-tile wall only low gravity lets you clear (Knuckles can still climb it)
        this.block(a + 12, a + 17, KIT_FLOOR - 10, KIT_FLOOR - 1);
        this.objects.addGravityZone((a + 10) * T, 14 * T, 0.4);
        this.rings(a + 12, KIT_FLOOR - 10, 4, 18);
        this.objects.addRingArc((a + 9) * T, (KIT_FLOOR - 6) * T, 30, -Math.PI * 0.85, -Math.PI * 0.15, 5);
        this.enemy(a + 24, KIT_FLOOR, true);
        this.prop(a + 1);
        break;
      }
      case 'grav_gap': {
        len = 40;
        this.flat(a, a + 1);
        const gap1 = a + 19;
        this.valley(a + 2, a + len - 1, [[a + 2, gap1]]);
        this.objects.addGravityZone((a + 11) * T, 22 * T, 0.45);
        this.objects.addRingArc((a + 11) * T, (KIT_FLOOR - 4) * T, 70, -Math.PI * 0.9, -Math.PI * 0.1, 9);
        this.rings(a + 4, KIT_LOW, 8);
        this.enemy(gap1 + 5, KIT_FLOOR, true);
        break;
      }
      case 'laser_hall': {
        len = 34;
        this.flat(a, a + len - 1);
        // Corridor 6 tiles high under a thick ceiling
        this.block(a + 2, a + len - 3, KIT_FLOOR - 14, KIT_FLOOR - 7);
        for (let i = 0; i < 4; i++) {
          this.objects.addLaserGate((a + 7 + i * 6) * T + 8, KIT_FLOOR * T, 140, 48, 6 * T, i * 35);
        }
        this.rings(a + 5, KIT_FLOOR, 10, 24);
        this.monitor(a + 3, KIT_FLOOR, 'bubble');
        break;
      }
    }
    this.report.pieces.push({ piece, tx0: a, tx1: a + len - 1 });
    this.tx += len;
  }

  private segBoss(): void {
    const a = this.tx;
    this.flat(a, this.width - 1);
    this.report.bossTx = a + 17;
  }

  build(): LevelData {
    for (const s of this.spec.segments) {
      switch (s.k) {
        case 'start':
          this.segStart(s.len);
          break;
        case 'run':
          this.segRun(s.len, s.enemies, s.monitor);
          break;
        case 'checkpoint':
          this.segCheckpoint();
          break;
        case 'loop':
          this.segLoop();
          break;
        case 'hill':
          this.segHill(s.len);
          break;
        case 'split':
          this.segSplit(s.len, Boolean(s.giantRing), s.valley);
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
    // Finale: one-screen arena; Act 1 drops the signpost, Act 2 opens the Animal Capsule
    const homeX = this.report.bossTx * T;
    const floorY = KIT_FLOOR * T;
    if (this.spec.act === 2) placeCapsule(level, homeX + 150, floorY);
    placeBoss(level, this.spec.boss, homeX, floorY);
    this.objects.scenery.push({ x: homeX - 186, y: floorY, kind: this.spec.props[0] });
    this.objects.scenery.push({ x: homeX + 186, y: floorY, kind: this.spec.props[1] });
    return level;
  }
}

/** Width (tiles) a recipe needs: the sum of its segments plus a 34-tile boss arena. */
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
  for (const s of segments) {
    if (s.k === 'start' || s.k === 'run' || s.k === 'hill' || s.k === 'split') w += s.len;
    else if (s.k === 'checkpoint') w += 6;
    else if (s.k === 'loop') w += 36;
    else if (s.k === 'piece') w += pieceLen[s.piece];
    else if (s.k === 'boss') w += 34;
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
