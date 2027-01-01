import { ZONE_BADNIK_TIERS } from '../src/game/campaignBadniks';
import { TILE_SIZE as T } from '../src/engine/constants';
import { flat, RockCanvas, straightRoad, type Curve } from '../src/engine/rockCanvas';
import { TerrainMap } from '../src/engine/terrain';
import { TILE } from '../src/engine/tiles';
import type { BiomeId } from '../src/game/biome';
import { placeBoss, placeCapsule } from '../src/game/editorOps';
import type { LevelData, LoopPlacement } from '../src/game/levelEmeraldCoast';
import { CAMPAIGN_SCENERY, type BadnikKind, type MonitorKind, type SceneryKind } from '../src/game/objectTypes';
import { LevelObjects } from '../src/game/objects';
import { RAW_STAGE_BUILDERS } from '../src/game/stageBuilders';
import type { BuiltInStageId } from '../src/game/stages';
import { kiteRouteConfig } from '../src/game/zoneGimmicks';

type Point = [number, number];
type Path = [Point, Point, ...Point[]];
type Lift = 'kite' | 'pipe' | 'piston' | 'arc' | 'bounce' | 'spring' | 'jet' | 'dive';
type Prize = Exclude<MonitorKind, 'ring'> | 'special' | 'diamond';
const palette: Record<BiomeId, SceneryKind[]> = {
  emerald: ['palm', 'sunflower_ghz', 'harbor_sail', 'purple_flower'],
  ruins: ['ruins_pillar', 'purple_flower', 'ruins_pillar', 'jungle_fern'],
  foundry: ['foundry_stack', 'steam_gauge', 'fortress_pylon'],
  ice: ['ice_crystal', 'pine_snow', 'aurora_lamp'],
  jungle: ['jungle_fern', 'jungle_totem', 'purple_flower', 'palm'],
  desert: ['cactus', 'obelisk', 'sand_clock'],
  neon: ['neon_sign', 'neon_lamp', 'neon_arrow'],
  fortress: ['fortress_pylon', 'fortress_antenna', 'docking_lights'],
};

/** Tavolo da disegno in tile. Il tracciato inferiore rimane indipendente dai tetti.
 * Le rampe, i bordi e le aperture sono espliciti. Si esportano solo dati dell'editor. */
export class Course {
  readonly o = new LevelObjects();
  readonly loops: LoopPlacement[] = [];
  readonly width: number;
  readonly rock: RockCanvas;
  readonly terrain: TerrainMap;
  readonly biome: BiomeId;
  readonly road: Curve;
  private roofs: { left: number; right: number; top: Curve }[] = [];
  private reserved: Point[] = [];
  private clearances: Point[] = [];
  private decks: [number, number, number][] = [];
  private old: LevelData;

  constructor(id: BuiltInStageId, profile: Path, readonly sea?: number) {
    this.old = RAW_STAGE_BUILDERS[id]();
    this.biome = (this.old.biome ?? 'emerald') as BiomeId;
    this.width = profile[profile.length - 1][0];
    this.terrain = new TerrainMap(this.width, 104);
    this.rock = new RockCanvas(this.width, 104);
    this.road = straightRoad(profile, 3);
    this.rock.fill(0, this.width, this.road);
  }

  prop(x: number, y: number, kind: SceneryKind) {
    this.o.scenery.push({ kind, x: x * T, y: Math.round(y * T) });
  }
  signal(x: number, y: number, large = false) {
    this.prop(x, y, CAMPAIGN_SCENERY[this.biome][large ? 0 : 1]);
  }
  row(x: number, y: number, count: number) {
    this.o.addRingLine(x * T, y * T - 22, count, 2 * T, 0);
  }
  trail(points: Point[]) {
    for (const [x, y] of points) this.o.addRing(x * T, y * T);
  }
  prize(x: number, y: number, kind: Prize) {
    if (kind === 'diamond') this.trail([[x - 2, y - 3], [x, y - 5], [x + 2, y - 3], [x, y - 1.5]]);
    else if (kind === 'special') this.o.giantRings.push({ x: x * T, y: (y - 3) * T, collected: false, flashTimer: 0 });
    else this.o.monitors.push({ x: x * T, y: y * T, kind, broken: false });
    this.reserve(x, 4);
  }
  /** Zona di riatterraggio. Lascia spazio per la guida di anelli disegnata a mano. */
  landing(...areas: Point[]) {
    this.clearances.push(...areas);
  }
  reserve(x: number, half: number) {
    this.reserved.push([x - half, x + half]);
  }
  plugin(kind: string, x: number, y: number, config: Record<string, number> = {}) {
    this.o.addPluginGimmick(kind, x * T, y * T, config);
    this.reserve(x, 5);
  }
  pad(x: number, y = this.road(x)) {
    this.o.dashPads.push({ x: x * T, y: y * T, dir: 1, cooldown: 0 });
    this.reserve(x, 4);
  }
  boost(x: number, y: number, speed = 14, sweep = 0) {
    this.plugin('boost-hoop', x, y - 22 / T, { angle: 45, speed, size: 16, sweep });
  }
  spring(x: number, y: number, red = false) {
    this.o.springs.push({ x: x * T, y: y * T, dir: 'up', color: red ? 'red' : 'yellow', animTimer: 0 });
    this.reserve(x, 5);
  }
  /** Molla inclinata sulla strada. Quella in otto direzioni è piena da dietro e fermerebbe chi arriva di corsa. */
  slant(x: number, red = false) {
    this.o.springs.push({ x: x * T, y: this.road(x) * T, dir: 'up_right', color: red ? 'red' : 'yellow', animTimer: 0 });
    this.reserve(x, 5);
  }
  loop(centerTx: number, radiusTiles = 8) {
    const bottomFloorTy = this.road(centerTx);
    this.loops.push({ centerTx, bottomFloorTy, radiusTiles });
    this.pad(centerTx - radiusTiles - 5);
    this.reserve(centerTx, radiusTiles + 7);
    this.o.addRingArc((centerTx + .5) * T, (bottomFloorTy - radiusTiles) * T, (radiusTiles - 3) * T, Math.PI, 2 * Math.PI, 9);
  }
  deck(left: number, right: number, y: number) {
    this.decks.push([left, right, y]);
    for (const x of [left + 1, right - 2]) {
      const h = Math.min(12, this.road(x) - y);
      if (h > 0) this.o.addBackWall(x * T, y * T, T, Math.round(h * T));
    }
  }
  crumble(left: number, right: number, y: number) {
    this.o.addCollapsingLedge((left + right) * T / 2, y * T, (right - left) * T, 'planks');
    this.row(left + 2, y, Math.min(5, Math.floor((right - left - 2) / 2)));
  }
  lock(x: number, y: number, distance: number, channel: number, seconds = 0) {
    this.plugin('switch', x, y - .5, { channel, mode: seconds ? 3 : 0, seconds: seconds || 3 });
    this.plugin('door', x + distance, y - 1, { height: 5, channel, speed: 5 });
  }
  current(x: number, y: number, w: number, h: number, dir = 0) {
    this.plugin('water-current', x, y, { width: w, height: h, dir, speed: 8 });
  }
  pipe(x: number, y: number, legs: Point[], speed = 12) {
    const route: Record<string, number> = { speed };
    legs.forEach(([dx, dy], i) => { route['dx' + (i + 1)] = dx; route['dy' + (i + 1)] = dy; });
    this.plugin('path-tube', x, y, route);
  }
  kite(x: number, y: number, legs: Point[], speed = 7) {
    this.plugin('sea-kite', x, y - 1, kiteRouteConfig(legs, speed));
    for (const [dx, dy] of legs) {
      this.trail([[x + dx / 2, y - 1 + dy / 2], [x + dx, y - 1 + dy]]);
      x += dx;
      y += dy;
    }
  }
  /** La riva viene scavata fin sotto il ponte. Si può risalire dal fondo anche dopo il crollo. */
  inlet(x: number, fragile = false) {
    const y = this.road(x), water = this.sea!;
    const bed = straightRoad([[x, water + 7], [x + 12, water + 7], [x + 31, y], [x + 34, y]]);
    this.rock.carve(x, x + 31, flat(y), bed);
    if (fragile) this.crumble(x, x + 18, y);
    else this.o.addBridge(x * T, y * T, 18);
    this.deck(x + 18, x + 31, y);
    this.prop(x + 1, y + 1, 'waterfall');
    this.foe('chopper', x + 10.5, water + 1.5);
    this.current(x + 13, water + 4, 18, 5);
    this.row(x + 3, y, 5);
    this.reserve(x + 15, 18);
  }
  foe(kind: BadnikKind, tx: number, ty: number) {
    const x = tx * T, y = ty * T, fish = kind === 'chopper';
    this.o.enemies.push({
      kind, x, y, startX: x, startY: y, alive: true, phase: 0,
      vx: fish ? 0 : -.8, vy: fish ? -7 : 0, patrolRange: fish ? 0 : 40
    });
  }
  /** Anticamera a volta bassa, solo dove c'è spazio per un agguato visibile. */
  lair(x: number) {
    const y = this.road(x);
    this.island([[x - 8, y - 10], [x + 8, y - 10]], 4);
    if (this.biome === 'ice') this.o.addPluginBadnik('icicle-drop', x * T, (y - 6) * T + 8);
    else this.o.addPluginBadnik('thread-spider', x * T, (y - 6) * T + 14, { length: 56 });
    this.reserve(x, 10);
    this.row(x - 5, y - 10, 5);
  }
  /** La base è sfalsata rispetto al tetto per creare aggetti e rientranze. */
  island(path: Path, depth = 6) {
    const left = path[0][0], right = path[path.length - 1][0], top = straightRoad(path);
    this.rock.fill(left, right, top, x => top(x) + Math.min(depth, 3 + Math.floor(Math.min(x - left, right - x) / 4)));
    this.roofs.push({ left, right, top });
    return top;
  }
  /** La quota della prima mensola determina il dislivello; la via bassa resta sempre libera. */
  fork(lift: Lift, x: number, path: Path, prize?: Prize) {
    const y = this.road(x), [start, h] = path[0], dx = start - x;
    this.signal(x - 5, this.road(x - 5));
    this.reserve(x, 9);
    switch (lift) {
      case 'kite': this.kite(x, y, [[10, -8], [dx - 18, h - y + 5], [12, 3]]); break;
      case 'pipe':
        // Bocca alta da prendere con un salto. Il gomito di uscita lascia spazio per atterrare.
        this.pipe(x, y - 4, [[6, 0], [6, -6], [0, h - y + 8], [dx - 9, 0]]);
        this.trail([[x - 7, y - 2], [x - 5, y - 3], [x - 3, y - 4]]);
        break;
      case 'piston':
        this.plugin('steam-piston', x, y - 1, { rise: (y - h) * T, speed: 150, wait: 80 });
        this.deck(x + 2, start, h);
        break;
      case 'arc':
        this.boost(x, y, 15);
        this.trail([[x + 4, y - 5], [x + 8, y - 8], [x + 12, y - 11], [x + 16, y - 13]]);
        break;
      case 'bounce':
        this.plugin('vine-hammock', x, y - 1, { width: 64, power: 130 });
        this.deck(x + 5, start, h);
        break;
      case 'spring':
        this.spring(x, y, true);
        this.deck(x + 4, start, h);
        break;
      case 'jet':
        this.current(x + 3, (y + h) / 2 - 1, 8, y - h + 4, 90);
        this.deck(x + 8, start, h);
        break;
      case 'dive':
        this.crumble(x, start, h);
        break;
    }
    const top = this.island(path);
    const [end] = path[path.length - 1];
    this.signal(start + 6, top(start + 6), true);
    if (prize) this.prize(end - 7, top(end - 7), prize);
  }
  /** Nemici del bioma su un piano o sotto una volta. */
  patrol(...columns: number[]) {
    const data: Partial<Record<BiomeId, [string, number]>> = {
      emerald: ['skimmer', 104], ruins: ['glyph-sentry', 11], foundry: ['slag-roller', 9],
      desert: ['dune-lurker', 12], neon: ['strobe-drone', 24], fortress: ['grav-mine', 56],
    };
    for (const x of columns) {
      if (!data[this.biome]) { this.lair(x); continue; }
      const [kind, height] = data[this.biome]!;
      const cfg: Record<string, number> = ['skimmer', 'slag-roller', 'dune-lurker', 'strobe-drone'].includes(kind) ? { patrol: 48 } : {};
      this.o.addPluginBadnik(kind, x * T, this.road(x) * T - height, cfg);
      this.reserve(x, 8);
    }
  }

  // Gruppi discontinui su entrambi i percorsi. Rispetta gli spazi di lettura riservati sopra.
  private dress(left: number, right: number, top: Curve, upper: boolean) {
    const colors = palette[this.biome];
    const blocked = (x: number) => this.reserved.some(([a, b]) => x >= a && x <= b);
    const floor = (x: number) => Math.round(top(x) * T);
    let i = 0;
    for (let x = left + 3; x < right - 2; x += [7, 11, 5, 9, 6][(i++ + left) % 5]) {
      if (!upper && blocked(x)) continue;
      if (Math.abs(top(x - 1) - top(x + 1)) > .6) continue;
      this.prop(x, top(x), colors[(x + i) % colors.length]);
      // Piccole famiglie di oggetti. La sagoma grande segnala il bivio e resta ben distinta.
      if ((x + i) % 3 !== 0 && x + 3 < right && Math.abs(top(x + 3) - top(x)) < .6)
        this.prop(x + 3, top(x + 3), colors[(x + i + 1) % colors.length]);
    }
    let j = 0;
    for (let x = left + (upper ? 11 : 9); x < right - 7; x += [16, 21, 24, 17, 14][(j++ + left) % 5]) {
      if ((blocked(x) && !upper) || this.clearances.some(([l, r]) => x >= l && x <= r)) continue;
      for (let k = 0; k < 4; k++) {
        const at = x + k * 2;
        if ((!upper && blocked(at)) || this.o.rings.some(r => Math.abs(r.x - at * T) < 22 && Math.abs(r.y - floor(at) + 22) < 24)) continue;
        this.o.addRing(at * T, floor(at) - 22);
      }
    }
    let n = 0;
    for (let x = left + (upper ? 26 : 37); x < right - 9; x += [38, 27, 34, 31][(n++ + left) % 4]) {
      if ((blocked(x) && !upper) || this.clearances.some(([l, r]) => x >= l && x <= r)) continue;
      const flying = (n + left) % 3 === 0 || Math.abs(top(x - 3) - top(x + 3)) > 1.5;
      if (this.o.pluginGimmicks.some(g => Math.abs(g.startX - x * T) < 5 * T && Math.abs(g.startY - floor(x)) < 9 * T)) continue;
      if (upper && this.o.monitors.some(m => Math.abs(m.x - x * T) < 7 * T)) continue;
      this.foe(flying ? 'buzzbomber' : n % 2 ? 'crabmeat' : 'motobug', x, top(x) - (flying ? 6 : 14 / T));
    }
  }
  finish(checks: [number | Point, number | Point, number | Point]): LevelData {
    const { name, zoneName, actNumber, theme } = this.old, { o: objects, width, terrain, biome, loops } = this;
    objects.pluginBadniks.sort((a, b) => a.startX - b.startX).forEach((b, i) => {
      const tier = actNumber === 2 ? 'hard' : i === 0 ? 'intro' : 'normal';
      b.config = { ...ZONE_BADNIK_TIERS[b.kind][tier], ...b.config };
    });
    for (const at of checks) {
      const [x, y] = typeof at === 'number' ? [at, this.road(at)] : at;
      objects.checkpoints.push({ x: x * T, y: y * T, activated: false });
      this.signal(x - 5, typeof at === 'number' ? this.road(x - 5) : y, true);
      this.reserve(x, 6);
      this.row(x + 2, y, 3);
    }
    this.signal(3, this.road(3), true);
    this.dress(0, width - 43, this.road, false);
    for (const { left, right, top } of this.roofs) this.dress(left, right, top, true);
    this.rock.stampTo(terrain);
    for (const [x0, x1, y] of this.decks)
      for (let x = x0; x < x1; x++) terrain.setTile(x, y, TILE.PLATFORM_GRASS, 'solid');
    for (const l of loops) terrain.stampLoop(l.centerTx, l.bottomFloorTy, l.radiusTiles);
    const level: LevelData = {
      name, zoneName, actNumber, biome, theme, terrain, objects, loops,
      spawnX: 5 * T, spawnY: this.road(5) * T - 22, waterLevelY: this.sea === undefined ? undefined : this.sea * T
    };
    const floor = this.road(width) * T, b = this.old.objects.boss!;
    if (this.old.objects.capsule) placeCapsule(level, (width - 8) * T, floor);
    const boss = placeBoss(level, b.kind ?? 'giganorbi', (width - 18) * T, floor);
    boss.name = b.name;
    boss.hp = boss.maxHp = b.maxHp;
    boss.chainLinks = b.chainLinks;
    boss.spikeCount = b.spikeCount;
    this.row(width - 46, this.road(width - 46), 5);
    return level;
  }
}
