import { PHYS, SensorDir } from '../engine/constants';
import { Player, ShieldType } from '../engine/player';
import { TerrainMap } from '../engine/terrain';
import { isZoneBossKind, resetZoneBoss, updateZoneBoss } from './zoneBosses';
import type { ZoneBossKind } from './zoneBosses';
import { PLUGIN_PROJECTILE_SKINS, PLUGIN_SOUNDS, getBadnikPlugin, getGimmickPlugin, pluginConfigDefaults } from './plugins';
import type { BadnikInstance, GimmickInstance, PluginProjectile } from './plugins';

export interface RingObj {
  x: number;
  y: number;
  vx: number;
  vy: number;
  collected: boolean;
  scattered: boolean;
  life: number;
  pickupDelay: number;
}

export interface SpringObj {
  x: number;
  y: number;
  dir: 'up' | 'right' | 'up_right';
  color: 'red' | 'yellow';
  animTimer: number;
}

export interface DashPadObj {
  x: number;
  y: number;
  dir: 1 | -1;
  cooldown: number;
}

export interface SpikeObj {
  x: number;
  y: number;
}

export type MonitorKind = 'ring' | 'shoes' | 'flame' | 'bubble' | 'lightning' | 'invincibility';

export interface MonitorObj {
  x: number;
  y: number;
  kind: MonitorKind;
  broken: boolean;
}

export interface CheckpointObj {
  x: number;
  y: number;
  activated: boolean;
  spinTimer?: number;
  bonusPortalTimer?: number;
  bonusUsed?: boolean;
}

export interface BumperObj {
  x: number;
  y: number;
  hitTimer: number;
  hitsLeft: number;
}

export interface PushBlockObj {
  x: number;
  y: number; // bottom-center floor Y
  vx: number;
  vy: number;
  pushSfxTick?: number;
}

export interface RockObj {
  x: number;
  y: number;
}

export interface BreakableWallObj {
  x: number;
  y: number; // bottom-center Y
  broken: boolean;
}

export interface BridgeObj {
  x: number; // left edge X
  y: number; // rest top surface Y
  logCount: number;
  logOffsets: number[];
}

export interface MovingPlatformObj {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  ampX: number;
  ampY: number;
  speed: number;
  phase: number;
}

export interface CollapsingLedgeObj {
  x: number; // center X
  y: number; // top surface Y
  width: number; // default 64
  state: 'intact' | 'shaking' | 'collapsed';
  timer: number;
  respawnTimer: number;
}

export interface SwingingPlatformObj {
  pivotX: number;
  pivotY: number;
  chainLinks: number; // e.g. 4..6 links * 16px
  maxAngle: number;   // radians, e.g. 1.05
  speed: number;
  phase: number;
  x: number;
  y: number;
}

export interface SpeedTubeObj {
  x: number; // center X
  y: number; // center Y
  w: number;
  h: number;
  exitDir: 1 | -1;
  boostSpeed: number;
}

export interface GiantRingObj {
  x: number;
  y: number;
  collected: boolean;
  flashTimer: number;
}

export interface AirBubblerObj {
  x: number;
  y: number; // floor Y
  timer: number;
}

export interface WaterBubbleObj {
  x: number;
  y: number;
  baseX: number;
  vy: number;
  phase: number;
  big: boolean;
  life: number;
}

export interface EnemyObj {
  x: number;
  y: number;
  startX: number;
  startY: number;
  vx: number;
  vy?: number;
  patrolRange: number;
  kind: 'motobug' | 'buzzbomber' | 'chopper' | 'crabmeat' | 'coconuts' | 'newtron' | 'sol' | 'masher';
  alive: boolean;
  phase: number;
  facing?: 1 | -1;
  cloakAlpha?: number;
  aiState?: 'roam' | 'hover' | 'fire';
  aiTimer?: number;
  fireCooldown?: number;
  smokeTimer?: number;
}

/**
 * Badnik di un plugin (`registerBadnikPlugin`). Nel livello si salvano tipo, posizione e
 * parametri; l'istanza viva nasce da `create` la prima volta che serve, così un livello caricato
 * prima che il plugin sia registrato si aggancia da solo appena il plugin arriva.
 */
export interface PluginBadnikObj {
  kind: string;
  startX: number;
  startY: number;
  config: Record<string, number>;
  inst: BadnikInstance | null;
}

/** Gimmick di un plugin (`registerGimmickPlugin`): stesso schema dei badnik plugin. */
export interface PluginGimmickObj {
  kind: string;
  startX: number;
  startY: number;
  config: Record<string, number>;
  inst: GimmickInstance | null;
}

/** Plugin che hanno lanciato un errore: un plugin difettoso si spegne, il gioco continua. */
const failedPlugins = new Set<string>();
/** Gimmick spenti dopo un errore (i badnik usano `alive = false`). */
const disabledGimmicks = new WeakSet<GimmickInstance>();

function reportPluginFailure(id: string, err: unknown): void {
  if (failedPlugins.has(id)) return;
  failedPlugins.add(id);
  console.error(`[plugin] "${id}" ha generato un errore ed è stato disattivato in questo livello:`, err);
}

/** Crea l'istanza viva se manca e il plugin è registrato; null se il plugin non c'è (o fallisce). */
export function ensurePluginBadnik(obj: PluginBadnikObj): BadnikInstance | null {
  if (obj.inst) return obj.inst;
  const plugin = getBadnikPlugin(obj.kind);
  if (!plugin) return null;
  try {
    obj.inst = plugin.create(obj.startX, obj.startY, { ...pluginConfigDefaults(plugin.config), ...obj.config });
  } catch (err) {
    reportPluginFailure(`badnik:${obj.kind}`, err);
    obj.inst = { x: obj.startX, y: obj.startY, vx: 0, vy: 0, alive: false, data: {} };
  }
  return obj.inst;
}

export function ensurePluginGimmick(obj: PluginGimmickObj): GimmickInstance | null {
  if (obj.inst) return obj.inst;
  const plugin = getGimmickPlugin(obj.kind);
  if (!plugin) return null;
  try {
    obj.inst = plugin.create(obj.startX, obj.startY, { ...pluginConfigDefaults(plugin.config), ...obj.config });
  } catch (err) {
    reportPluginFailure(`gimmick:${obj.kind}`, err);
    obj.inst = { x: obj.startX, y: obj.startY, data: {} };
    disabledGimmicks.add(obj.inst);
  }
  return obj.inst;
}

export interface ProjectileObj {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity?: number;
  life: number;
  fireball?: boolean;
  bounceFloor?: boolean;
  crabOrb?: boolean;
  coconut?: boolean;
  plasmaBolt?: boolean;
  /** Volcano Foundry: falling magma rock that splits into two bouncing fireballs on impact. */
  magmaBomb?: boolean;
  /** Volcano Foundry Act 2: rock shaken loose from the ceiling; shatters on the floor. */
  debris?: boolean;
  /** Zone 4–8 boss shots: look of the projectile. */
  skin?: ProjectileSkin;
  /** Rolls along the floor (giant snowballs) instead of falling through it. */
  rollFloor?: boolean;
  /** Breaks on the floor: 'shatter' = debris only, 'seed' = 3 thorns, 'mine' = blast + 2 fireballs. */
  burst?: 'shatter' | 'seed' | 'mine';
  /** Steers towards the hero (scarabs, missiles): acceleration in px/f². */
  homing?: number;
  /** Hit radius (default 6). */
  radius?: number;
  /** Plugin shots: pop in a small puff when they land on the floor. */
  popOnFloor?: boolean;
}

export type ProjectileSkin =
  | 'icicle'
  | 'snowball'
  | 'seed'
  | 'thorn'
  | 'sand'
  | 'scarab'
  | 'neon'
  | 'spark'
  | 'mine'
  | 'missile'
  /** Plugin: sfera runica delle rovine. */
  | 'glyph'
  /** Plugin: lampo laser orizzontale. */
  | 'laser'
  /** Plugin: scheggia di ghiaccio. */
  | 'shard';

/**
 * Volcano Foundry Act 2 "LA LAVA SALE!": once the hero passes `triggerX` the ground rumbles,
 * then the act's lava surface climbs towards `topY`; past `stopX` (the shaft exit) it sinks back.
 */
export interface LavaRiseObj {
  triggerX: number;
  stopX: number;
  /** Resting lava surface (the act's normal lava level). */
  baseY: number;
  /** Highest surface the lava reaches. */
  topY: number;
  /** Rising speed in px per frame. */
  speed: number;
  /** Warning rumble before the lava starts moving. */
  rumbleFrames: number;
  state: 'idle' | 'rumble' | 'rising' | 'sinking' | 'done';
  timer: number;
}

/** Sinking speed once the hero has escaped the shaft (px per frame). */
export const LAVA_SINK_SPEED = 2;

/** Volcano Foundry conveyor belt: one-way solid top that carries whoever stands on it. */
export interface ConveyorObj {
  x: number; // center X
  y: number; // top surface Y
  width: number;
  speed: number; // px per frame, negative = leftwards
  scroll: number; // animation offset
}

/** Volcano Foundry floor vent that periodically erupts a column of fire. */
export interface FlameJetObj {
  x: number; // center X
  y: number; // floor Y (vent sits on the floor)
  period: number; // frames per full cycle
  activeFrames: number; // frames the fire column is lethal
  height: number; // fire column height in px
  timer: number;
  /** Fortress Zone laser gate: same rhythm, but the Flame Shield does not protect from it. */
  laser?: boolean;
}

/** Glacier Zone: slippery ice sheet laid on a flat floor (low traction, long skids). */
export interface IceSheetObj {
  x: number; // center X
  y: number; // floor surface Y
  width: number;
}

/** Jungle Zone: swinging liana; grab its handle in mid-air, jump off with the swing momentum. */
export interface VineObj {
  pivotX: number;
  pivotY: number;
  length: number; // px from pivot to handle
  maxAngle: number; // radians
  speed: number;
  phase: number;
  x: number; // handle X
  y: number; // handle Y
}

/** The hero hangs this far below the vine handle (hands on the handle). */
export const VINE_HANG_OFFSET = 16;

/** Desert Zone: quicksand pool. Standing in it slows the hero and swallows him: jump out in time! */
export interface QuicksandObj {
  x: number; // center X
  y: number; // sand surface Y
  width: number;
  /** Runtime: how deep the hero has sunk (px). */
  sink: number;
}

/** Depth at which the quicksand swallows the hero. */
export const QUICKSAND_DEATH_DEPTH = 40;

/** A hero who keeps walking floats this deep: shallow enough to step back onto the bank. */
export const QUICKSAND_WALK_DEPTH = 6;

/** Quicksand pools sit on a pit this deep (deeper than the death depth plus the floor sensors). */
export const QUICKSAND_PIT_DEPTH = 64;

/** Neon Zone: neon sign platform that switches on and off on a rhythm (solid only while lit). */
export interface NeonPlatformObj {
  x: number; // center X
  y: number; // top surface Y
  width: number;
  period: number; // frames per full cycle
  onFrames: number; // frames lit (solid)
  timer: number;
}

export const NEON_WARNING_FRAMES = 30;

/** Neon platform cycle phase (shared by gameplay, renderer and editor preview). */
export function neonPlatformState(np: NeonPlatformObj): 'on' | 'warning' | 'off' {
  if (np.timer >= np.onFrames) return 'off';
  return np.timer >= np.onFrames - NEON_WARNING_FRAMES ? 'warning' : 'on';
}

/** Fortress Zone: anti-gravity field, a full-height column where gravity is scaled (floaty jumps). */
export interface GravityZoneObj {
  x: number; // center X
  width: number;
  scale: number; // gravity multiplier (0.3 .. 1)
}

export const FLAME_JET_WARNING_FRAMES = 36;

/** Current phase of a flame jet cycle (shared by gameplay, renderer and editor preview). */
export function flameJetPhase(fj: FlameJetObj): 'idle' | 'warning' | 'active' {
  const activeStart = fj.period - fj.activeFrames;
  if (fj.timer >= activeStart) return 'active';
  if (fj.timer >= activeStart - FLAME_JET_WARNING_FRAMES) return 'warning';
  return 'idle';
}

/** Current lethal height of the fire column (grows over the first frames of the eruption). */
export function flameJetHeight(fj: FlameJetObj): number {
  if (flameJetPhase(fj) !== 'active') return 0;
  const t = fj.timer - (fj.period - fj.activeFrames) + 1;
  return Math.round(fj.height * Math.min(1, t / 6));
}

/** Boss "EGGMOBILE INFERNO" flamethrower geometry (relative to the hull). */
export const INFERNO_FLAME_REACH = 108;
export const INFERNO_FLAME_OFFSET_Y = 12;

/** Boss "EGGMOBILE VULCAN" forge hammer geometry (relative to the hull centre). */
export const VULCAN_HEAD_W = 44;
export const VULCAN_HEAD_TOP = 34;
export const VULCAN_HEAD_BOTTOM = 60;
/** Hull hit box half-size (wide and flat, so standing next to the wedged hammer is safe). */
export const VULCAN_HULL_HALF_W = 30;
export const VULCAN_HULL_HALF_H = 20;
export const VULCAN_AIM_FRAMES = 46;
export const VULCAN_AIM_FRAMES_ENRAGED = 30;

export interface BossObj {
  name: string;
  kind?: 'giganorbi' | 'eggmobile' | 'eggmobile_laser' | 'eggmobile_flame' | 'eggmobile_hammer' | ZoneBossKind;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  arenaMinX: number;
  arenaMaxX: number;
  triggerX: number;
  hp: number;
  maxHp: number;
  spikeCount: number;
  spikeOrbitAngle: number;
  chainLinks?: number;
  ballAngle?: number;
  ballX?: number;
  ballY?: number;
  laserState?: 'sweep' | 'aim' | 'beam';
  laserTimer?: number;
  laserX?: number;
  flameState?: 'patrol' | 'charge' | 'blast';
  flameTimer?: number;
  bombCount?: number;
  /** EGGMOBILE VULCAN: patrol → aim (telegraph) → slam → stuck in the floor → rise. */
  hammerState?: 'patrol' | 'aim' | 'slam' | 'stuck' | 'rise';
  hammerTimer?: number;
  /** X where the hammer is going to land (shown on the floor while aiming). */
  hammerX?: number;
  /** Zone 4–8 bosses: attack state machine (see zoneBosses.ts). */
  zState?: string;
  zTimer?: number;
  zCount?: number;
  /** Zone 4–8 bosses: telegraphed target X (and a mirrored second one in phase 2). */
  aimX?: number;
  aimX2?: number;
  /** Zone 4–8 bosses: free-flight velocity (pinball bounce, eruption). */
  vx?: number;
  vy?: number;
  facing?: 1 | -1;
  enraged?: boolean;
  phase: number;
  state: 'sleeping' | 'intro' | 'active' | 'dying' | 'defeated';
  hurtTimer: number;
  attackTimer: number;
  diveTimer: number;
  defeatTimer: number;
  dropSignpostOnDefeat: boolean;
}

/**
 * Riporta il boss allo stato di inizio livello (addormentato, vita piena, a casa).
 * Unico punto di reset: caricamento del livello, editor e respawn del giocatore.
 */
export function resetBoss(b: BossObj): void {
  const links = b.chainLinks ?? 4;
  b.x = b.homeX;
  b.y = b.homeY - 82;
  b.hp = b.maxHp;
  b.spikeOrbitAngle = 0;
  b.ballAngle = 0;
  b.ballX = b.homeX;
  b.ballY = b.homeY + 20 + links * 16;
  b.laserState = 'sweep';
  b.laserTimer = 96;
  b.laserX = b.homeX;
  b.flameState = 'patrol';
  b.flameTimer = 0;
  b.bombCount = 0;
  b.hammerState = 'patrol';
  b.hammerTimer = 0;
  b.hammerX = b.homeX;
  b.facing = -1;
  b.enraged = false;
  b.phase = 0;
  b.state = 'sleeping';
  b.hurtTimer = 0;
  b.attackTimer = 0;
  b.diveTimer = 0;
  b.defeatTimer = 0;
  if (isZoneBossKind(b.kind)) resetZoneBoss(b);
}

export interface CapsuleObj {
  x: number;
  y: number; // ground floor Y
  opened: boolean;
  openTimer: number;
}

export interface CritterObj {
  x: number;
  y: number;
  vx: number;
  vy: number;
  sprite: 'spr_animal_flicky' | 'spr_animal_pocky' | 'spr_animal_ricky';
  life: number;
}

export interface SignpostObj {
  x: number;
  y: number;
  groundY?: number;
  vy?: number;
  falling?: boolean;
  hidden?: boolean;
  triggered: boolean;
  spinTimer: number;
}

export interface SceneryProp {
  x: number;
  y: number;
  kind: 'sunflower_ghz' | 'purple_flower' | 'palm' | 'waterfall' | 'ruins_pillar' | 'lavafall' | 'foundry_stack' | ZoneSceneryKind;
}

/** Zone 4–8 background props (drawn behind the terrain edge like the others). */
export type ZoneSceneryKind = 'ice_crystal' | 'pine_snow' | 'jungle_fern' | 'jungle_totem' | 'cactus' | 'obelisk' | 'neon_sign' | 'neon_lamp' | 'fortress_pylon' | 'fortress_antenna';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity?: number;
  life: number;
  maxLife?: number;
  color: string;
  size: number;
  kind?: 'dot' | 'score' | 'sprite' | 'card' | 'debris';
  sprite?: string;
  startFrame?: number;
  fixedFrame?: number;
  frameDelay?: number;
  facing?: 1 | -1;
  text?: string;
}

export type ObjectEvent =
  | 'ring'
  | 'spring'
  | 'dash_pad'
  | 'bumper'
  | 'push'
  | 'bonus_warp'
  | 'laser_beam'
  | 'explosion'
  | 'boss_start'
  | 'boss_hit'
  | 'boss_explode'
  | 'boss_defeated'
  | 'wall_break'
  | 'break_ledge'
  | 'checkpoint'
  | 'giant_ring'
  | 'hurt'
  | 'hurt_spikes'
  | 'ring_scatter'
  | 'projectile'
  | 'act_clear'
  | 'extra_life'
  | 'shield_flame'
  | 'shield_bubble'
  | 'shield_lightning'
  | 'flame_jet'
  | 'lava_rumble'
  | 'boss_slam';

const COMBO_SCORES = [100, 200, 500, 1000];

export class LevelObjects {
  rings: RingObj[] = [];
  springs: SpringObj[] = [];
  dashPads: DashPadObj[] = [];
  spikes: SpikeObj[] = [];
  monitors: MonitorObj[] = [];
  checkpoints: CheckpointObj[] = [];
  bumpers: BumperObj[] = [];
  pushBlocks: PushBlockObj[] = [];
  rocks: RockObj[] = [];
  breakableWalls: BreakableWallObj[] = [];
  bridges: BridgeObj[] = [];
  movingPlatforms: MovingPlatformObj[] = [];
  collapsingLedges: CollapsingLedgeObj[] = [];
  swingingPlatforms: SwingingPlatformObj[] = [];
  speedTubes: SpeedTubeObj[] = [];
  giantRings: GiantRingObj[] = [];
  airBubblers: AirBubblerObj[] = [];
  waterBubbles: WaterBubbleObj[] = [];
  conveyors: ConveyorObj[] = [];
  flameJets: FlameJetObj[] = [];
  /** Zone 4 Glacier: slippery ice sheets. */
  iceSheets: IceSheetObj[] = [];
  /** Zone 5 Jungle: swinging lianas. */
  vines: VineObj[] = [];
  /** Zone 6 Desert: quicksand pools. */
  quicksands: QuicksandObj[] = [];
  /** Zone 7 Neon: blinking neon platforms. */
  neonPlatforms: NeonPlatformObj[] = [];
  /** Zone 8 Fortress: anti-gravity columns. */
  gravityZones: GravityZoneObj[] = [];
  /** Vine the hero is hanging from (null = none). */
  private heldVine: VineObj | null = null;
  /** Volcano Foundry lava surface Y (solid, burns on contact); null = no lava. */
  lavaLevelY: number | null = null;
  /** Volcano Foundry Act 2 rising-lava escape (moves `lavaLevelY`); null = static lava. */
  lavaRise: LavaRiseObj | null = null;
  enemies: EnemyObj[] = [];
  /** Badnik e gimmick dei plugin (vedi `plugins.ts`). */
  pluginBadniks: PluginBadnikObj[] = [];
  pluginGimmicks: PluginGimmickObj[] = [];
  /** Contatore di frame passato ai plugin come `tick`. */
  private pluginTick = 0;
  projectiles: ProjectileObj[] = [];
  critters: CritterObj[] = [];
  scenery: SceneryProp[] = [];
  particles: Particle[] = [];
  boss: BossObj | null = null;
  capsule: CapsuleObj | null = null;
  signpost: SignpostObj | null = null;

  events: ObjectEvent[] = [];
  private skidDustTick = 0;

  addBumper(x: number, y: number): void {
    this.bumpers.push({ x, y, hitTimer: 0, hitsLeft: 10 });
  }

  /** Badnik di un plugin; i parametri mancanti prendono i valori di default del plugin. */
  addPluginBadnik(kind: string, x: number, y: number, config: Record<string, number> = {}): PluginBadnikObj {
    const obj: PluginBadnikObj = { kind, startX: x, startY: y, config: { ...config }, inst: null };
    this.pluginBadniks.push(obj);
    return obj;
  }

  addPluginGimmick(kind: string, x: number, y: number, config: Record<string, number> = {}): PluginGimmickObj {
    const obj: PluginGimmickObj = { kind, startX: x, startY: y, config: { ...config }, inst: null };
    this.pluginGimmicks.push(obj);
    return obj;
  }

  addPushBlock(x: number, y: number): void {
    this.pushBlocks.push({ x, y, vx: 0, vy: 0, pushSfxTick: 0 });
  }

  addConveyor(centerX: number, topY: number, width = 128, speed = 2): void {
    this.conveyors.push({ x: centerX, y: topY, width, speed, scroll: 0 });
  }

  addFlameJet(x: number, floorY: number, period = 150, activeFrames = 54, height = 80, timer = 0): void {
    this.flameJets.push({ x, y: floorY, period, activeFrames, height, timer });
  }

  addIceSheet(centerX: number, floorY: number, width = 160): void {
    this.iceSheets.push({ x: centerX, y: floorY, width });
  }

  addVine(pivotX: number, pivotY: number, length = 96, maxAngle = 0.85, speed = 0.035, phase = 0): void {
    const v: VineObj = { pivotX, pivotY, length, maxAngle, speed, phase, x: pivotX, y: pivotY + length };
    LevelObjects.placeVine(v);
    this.vines.push(v);
  }

  /** Recomputes the vine handle from its current phase. */
  static placeVine(v: VineObj): void {
    const ang = Math.sin(v.phase) * v.maxAngle;
    v.x = v.pivotX + Math.sin(ang) * v.length;
    v.y = v.pivotY + Math.cos(ang) * v.length;
  }

  addQuicksand(centerX: number, surfaceY: number, width = 128): void {
    this.quicksands.push({ x: centerX, y: surfaceY, width, sink: 0 });
  }

  addNeonPlatform(centerX: number, topY: number, width = 64, period = 150, onFrames = 100, timer = 0): void {
    this.neonPlatforms.push({ x: centerX, y: topY, width, period, onFrames, timer: timer % Math.max(1, period) });
  }

  addGravityZone(centerX: number, width = 128, scale = 0.45): void {
    this.gravityZones.push({ x: centerX, width, scale });
  }

  /** Fortress laser gate: a flame-jet rhythm that ignores the Flame Shield. */
  addLaserGate(x: number, floorY: number, period = 150, activeFrames = 54, height = 96, timer = 0): void {
    this.flameJets.push({ x, y: floorY, period, activeFrames, height, timer, laser: true });
  }

  /** Rising lava between `triggerX` and `stopX`; the act's current lava level becomes its resting level. */
  setLavaRise(triggerX: number, stopX: number, topY: number, speed = 0.6, rumbleFrames = 70): void {
    if (this.lavaLevelY === null) return;
    this.lavaRise = {
      triggerX,
      stopX,
      baseY: this.lavaLevelY,
      topY,
      speed,
      rumbleFrames,
      state: 'idle',
      timer: 0,
    };
  }

  /** Back to resting lava (respawn / restart): the escape can be retried from the start. */
  /** Respawn: empty the quicksand pools and let go of any vine. */
  resetZoneGimmicks(): void {
    for (const qs of this.quicksands) qs.sink = 0;
    this.heldVine = null;
  }

  resetLavaRise(): void {
    const lr = this.lavaRise;
    if (!lr) return;
    lr.state = 'idle';
    lr.timer = 0;
    if (this.lavaLevelY !== null) this.lavaLevelY = lr.baseY;
  }

  private updateLavaRise(player: Player): void {
    const lr = this.lavaRise;
    if (!lr || this.lavaLevelY === null) return;
    const escaped = !player.dead && player.x >= lr.stopX;
    switch (lr.state) {
      case 'idle':
        if (!player.dead && player.x >= lr.triggerX) {
          if (escaped) {
            lr.state = 'done';
          } else {
            lr.state = 'rumble';
            lr.timer = lr.rumbleFrames;
            this.events.push('lava_rumble');
          }
        }
        break;
      case 'rumble':
        lr.timer--;
        if (escaped) lr.state = 'sinking';
        else if (lr.timer <= 0) lr.state = 'rising';
        break;
      case 'rising':
        this.lavaLevelY = Math.max(lr.topY, this.lavaLevelY - lr.speed);
        if (escaped) lr.state = 'sinking';
        break;
      case 'sinking':
        this.lavaLevelY = Math.min(lr.baseY, this.lavaLevelY + LAVA_SINK_SPEED);
        if (this.lavaLevelY >= lr.baseY) lr.state = 'done';
        break;
      case 'done':
        break;
    }
  }

  /** Rock dust where a ceiling rock shatters. */
  /** Zone 4–8 gimmicks (ice sheets, vines, quicksand, neon platforms, anti-gravity fields). */
  private updateZoneGimmicks(player: Player, sidekick?: Player): void {
    const actors: Player[] = sidekick ? [player, sidekick] : [player];

    // Glacier ice sheets: low traction while the feet are on the sheet
    for (const ice of this.iceSheets) {
      const halfW = ice.width / 2;
      for (const a of actors) {
        if (a.dead || !a.grounded) continue;
        const feetY = a.y + a.heightRadius;
        if (Math.abs(a.x - ice.x) <= halfW && feetY >= ice.y - 6 && feetY <= ice.y + 6) a.iceTimer = 2;
      }
    }

    // Jungle vines: swing; grab in mid-air; the hero rides the handle until he jumps
    for (const v of this.vines) {
      const prevX = v.x;
      const prevY = v.y;
      v.phase += v.speed;
      LevelObjects.placeVine(v);
      if (this.heldVine === v && player.vineHold) {
        player.vineHold.vx = v.x - prevX;
        player.vineHold.vy = v.y - prevY;
        player.x = v.x;
        player.y = v.y + VINE_HANG_OFFSET;
      }
    }
    if (this.heldVine && !player.vineHold) this.heldVine = null;
    if (!this.heldVine && !player.vineHold && !player.dead && !player.grounded && !player.hurt && player.vineCooldown === 0) {
      for (const v of this.vines) {
        if (Math.abs(player.x - v.x) < 16 && Math.abs(player.y - VINE_HANG_OFFSET - v.y) < 18) {
          this.heldVine = v;
          player.attachToVine(0, 0);
          player.x = v.x;
          player.y = v.y + VINE_HANG_OFFSET;
          this.events.push('push');
          break;
        }
      }
    }

    // Desert quicksand: a sinking surface; slow, weak jumps, swallowed at QUICKSAND_DEATH_DEPTH
    for (const qs of this.quicksands) {
      const halfW = qs.width / 2;
      const top = qs.y + qs.sink;
      if (this.isStandingOnSolidTop(player, qs.x, top, halfW - 4, 6)) {
        player.landOnSolidObject(top);
        player.quicksandTimer = 2;
        // Standing still sinks; walking keeps the hero afloat near the surface (and slowly lifts him back up)
        const moving = Math.abs(player.gsp) > 1.2;
        const maxSink = player.isSuper || player.invincibilityTimer > 0 ? 8 : QUICKSAND_DEATH_DEPTH;
        if (moving) {
          qs.sink =
            qs.sink > QUICKSAND_WALK_DEPTH
              ? Math.max(QUICKSAND_WALK_DEPTH, qs.sink - 0.25)
              : Math.min(QUICKSAND_WALK_DEPTH, qs.sink + 0.12);
        } else {
          qs.sink = Math.min(maxSink, qs.sink + 0.3);
        }
        if (Math.floor(qs.sink * 4) % 6 === 0 && this.particles.length < 260) {
          this.particles.push({
            x: player.x + (Math.floor(qs.sink * 7) % 3 - 1) * 6,
            y: qs.y - 2,
            vx: (Math.floor(qs.sink * 13) % 3 - 1) * 0.4,
            vy: -0.9,
            gravity: 0.08,
            life: 18,
            color: '#e8c070',
            size: 2,
            kind: 'dot',
          });
        }
        if (qs.sink >= QUICKSAND_DEATH_DEPTH && !player.dead) {
          player.die();
        }
      } else {
        qs.sink = Math.max(0, qs.sink - 1.2);
      }
      if (sidekick && this.isStandingOnSolidTop(sidekick, qs.x, qs.y, halfW - 4)) {
        sidekick.landOnSolidObject(qs.y);
        sidekick.quicksandTimer = 2;
      }
    }

    // Neon platforms: solid top only while lit
    for (const np of this.neonPlatforms) {
      np.timer = (np.timer + 1) % Math.max(1, np.period);
      if (neonPlatformState(np) === 'off') continue;
      const halfW = np.width / 2;
      for (const a of actors) {
        if (this.isStandingOnSolidTop(a, np.x, np.y, halfW)) a.landOnSolidObject(np.y);
      }
    }

    // Fortress anti-gravity fields
    for (const a of actors) {
      let scale = 1;
      for (const gz of this.gravityZones) {
        if (Math.abs(a.x - gz.x) <= gz.width / 2) scale = Math.min(scale, gz.scale);
      }
      a.gravityScale = scale;
    }
  }

/** Zone 4–8 boss shots breaking on the floor. */
  private burstProjectile(pr: ProjectileObj, floorY: number): void {
    if (pr.burst === 'seed') {
      // Seed pod: three thorns spring out of the ground
      for (const k of [-1, 0, 1]) {
        this.projectiles.push({
          x: pr.x + k * 4,
          y: floorY - 6,
          vx: k * 1.6,
          vy: k === 0 ? -4.4 : -3.4,
          gravity: 0.18,
          life: 70,
          skin: 'thorn',
          radius: 5,
        });
      }
      this.events.push('projectile');
    } else if (pr.burst === 'mine') {
      this.spawnExplosion(pr.x, floorY - 10);
      for (const dir of [-1, 1]) {
        this.projectiles.push({
          x: pr.x + dir * 6,
          y: floorY - 6,
          vx: dir * 2.2,
          vy: -2.6,
          gravity: 0.16,
          life: 90,
          fireball: true,
          bounceFloor: true,
        });
      }
      this.events.push('explosion');
      return;
    }
    const icy = pr.skin === 'icicle' || pr.skin === 'snowball';
    const colors = icy ? ['#e8f8ff', '#88c8f0'] : pr.skin === 'sand' ? ['#e8c070', '#a87838'] : ['#ffe860', '#ff60d0'];
    for (let k = 0; k < 6; k++) {
      this.particles.push({
        x: pr.x + (k - 2.5) * 3,
        y: floorY - 4,
        vx: (k - 2.5) * 0.6,
        vy: -1.8 - (k % 3) * 0.5,
        gravity: 0.15,
        life: 24,
        color: colors[k % 2],
        size: 3,
        kind: 'dot',
      });
    }
    this.events.push('break_ledge');
  }

  private shatterDebris(x: number, floorY: number): void {
    for (let i = 0; i < 6; i++) {
      this.particles.push({
        x: x + (i - 2.5) * 3,
        y: floorY - 4,
        vx: (i - 2.5) * 0.6,
        vy: -1.8 - (i % 3) * 0.5,
        gravity: 0.15,
        life: 24,
        color: i % 2 === 0 ? '#5a3a34' : '#ff7a14',
        size: 3,
        kind: 'dot',
      });
    }
    this.events.push('break_ledge');
  }

  /** Two bouncing fireballs + blast where a magma bomb lands. */
  private splitMagmaBomb(x: number, y: number): void {
    for (const dir of [-1, 1]) {
      this.projectiles.push({
        x: x + dir * 6,
        y: y - 6,
        vx: dir * 2.1,
        vy: -3.4,
        gravity: 0.16,
        life: 96,
        fireball: true,
        bounceFloor: true,
      });
    }
    this.spawnExplosion(x, y - 8);
    this.events.push('projectile');
  }

  /** World-space trailing Super Sonic sparkle star (S3&K iconic trail!) */
  spawnSuperSparkle(x: number, y: number): void {
    this.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4 - 0.15,
      life: 18,
      maxLife: 18,
      color: '#ffe848',
      size: 24,
      kind: 'sprite',
      sprite: 'spr_super_star',
    });
  }

  /** Radial burst of golden stars when entering Super Flight or Super Dash! */
  spawnSuperDashBurst(x: number, y: number): void {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * 2.6,
        vy: Math.sin(a) * 2.6,
        life: 16,
        maxLife: 16,
        color: '#fff890',
        size: 24,
        kind: 'sprite',
        sprite: 'spr_super_star',
      });
    }
  }

  /** Biome-themed landing / skid kick-up particles (snow, sand, magma embers, neon sparks, leaves!). */
  spawnBiomeBurst(x: number, feetY: number, biome: string | undefined, count = 5): void {
    const palettes: Record<string, [string, string]> = {
      ice: ['#ffffff', '#80ecff'],
      desert: ['#ffe484', '#dc8c2c'],
      foundry: ['#ff8c18', '#ffd860'],
      neon: ['#ff24a4', '#24f4ff'],
      fortress: ['#d8e8f8', '#38ecff'],
      jungle: ['#9cf438', '#28b030'],
      ruins: ['#88f0ff', '#e8c060'],
      emerald: ['#9cf438', '#f0f8d0'],
    };
    const [colA, colB] = palettes[biome ?? 'emerald'] ?? palettes.emerald;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 10,
        y: feetY - 2,
        vx: side * (0.6 + Math.random() * 1.4),
        vy: -(0.8 + Math.random() * 1.6),
        gravity: 0.11,
        life: 16 + Math.floor(Math.random() * 8),
        maxLife: 24,
        color: i % 2 === 0 ? colA : colB,
        size: i % 3 === 0 ? 3 : 2,
        kind: 'dot',
      });
    }
  }

  spawnLandDust(x: number, feetY: number): void {
    // Frames 0..2 of spr_explosion_dust are an orange badnik blast flash; pure white dust dissipates across frames 3..18!
    this.particles.push({
      x,
      y: feetY - 8,
      vx: 0,
      vy: -0.12,
      life: 32,
      maxLife: 32,
      color: '#ffffff',
      size: 32,
      kind: 'sprite',
      sprite: 'spr_explosion_dust',
      startFrame: 3,
      frameDelay: 2,
    });
  }

  addRing(x: number, y: number): void {
    this.rings.push({ x, y, vx: 0, vy: 0, collected: false, scattered: false, life: 999999, pickupDelay: 0 });
  }

  addRingLine(x0: number, y0: number, count: number, dx = 24, dy = 0): void {
    for (let i = 0; i < count; i++) {
      this.addRing(x0 + i * dx, y0 + i * dy);
    }
  }

  addRingArc(cx: number, cy: number, radius: number, startAngle: number, endAngle: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const a = startAngle + (endAngle - startAngle) * t;
      this.addRing(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    }
  }

  addBridge(leftX: number, topY: number, logCount: number): void {
    this.bridges.push({
      x: leftX,
      y: topY,
      logCount,
      logOffsets: new Array(logCount).fill(0),
    });
  }

  addCollapsingLedge(centerX: number, topY: number, width = 64): void {
    this.collapsingLedges.push({
      x: centerX,
      y: topY,
      width,
      state: 'intact',
      timer: 0,
      respawnTimer: 0,
    });
  }

  addSwingingPlatform(pivotX: number, pivotY: number, chainLinks = 5, maxAngle = 1.0, speed = 0.032, phase = 0): void {
    const len = chainLinks * 16;
    const ang = Math.sin(phase) * maxAngle;
    this.swingingPlatforms.push({
      pivotX,
      pivotY,
      chainLinks,
      maxAngle,
      speed,
      phase,
      x: pivotX + Math.sin(ang) * len,
      y: pivotY + Math.cos(ang) * len,
    });
  }

  spawnDropDashDust(x: number, feetY: number, facing: 1 | -1): void {
    this.particles.push({
      x: x - facing * 4,
      y: feetY,
      vx: -facing * 0.4,
      vy: 0,
      life: 20,
      maxLife: 20,
      color: '#ffffff',
      size: 32,
      kind: 'sprite',
      sprite: 'spr_drop_dash_dust',
      frameDelay: 2,
      facing,
    });
  }

  spawnWaterSplash(x: number, waterY: number): void {
    this.particles.push({
      x,
      y: waterY + 2,
      vx: 0,
      vy: 0,
      life: 21,
      maxLife: 21,
      color: '#ffffff',
      size: 32,
      kind: 'sprite',
      sprite: 'spr_water_splash',
      frameDelay: 3,
    });
  }

  spawnExplosion(x: number, y: number, scoreText?: string): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 24,
      maxLife: 24,
      color: '#ffffff',
      size: 32,
      kind: 'sprite',
      sprite: 'spr_explosion',
      frameDelay: 4,
    });
    if (scoreText) {
      this.particles.push({
        x: x - 8,
        y: y - 10,
        vx: 0,
        vy: -0.65,
        life: 48,
        color: '#ffffff',
        size: 8,
        kind: 'score',
        text: scoreText,
      });
    }
  }

  spawnCritter(x: number, y: number): void {
    const types: CritterObj['sprite'][] = ['spr_animal_flicky', 'spr_animal_pocky', 'spr_animal_ricky'];
    const sprite = types[Math.floor(Math.random() * types.length)];
    const dir = Math.random() < 0.5 ? -1 : 1;
    this.critters.push({
      x,
      y,
      vx: dir * (1.2 + Math.random() * 0.8),
      vy: -4.2,
      sprite,
      life: 240,
    });
  }

  spawnLightningSparks(x: number, y: number): void {
    const dirs = [
      [-2.2, -2.2],
      [2.2, -2.2],
      [-2.2, 2.2],
      [2.2, 2.2],
    ];
    for (const [vx, vy] of dirs) {
      this.particles.push({
        x,
        y,
        vx,
        vy,
        life: 20,
        maxLife: 20,
        color: '#ffffff',
        size: 16,
        kind: 'sprite',
        sprite: 'spr_shield_sparkle',
        frameDelay: 4,
      });
    }
  }

  spawnWallDebris(x: number, yBottom: number, pushDir: 1 | -1): void {
    const colors = ['#c86c18', '#98480c', '#e89c30', '#582408'];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 2; col++) {
        this.particles.push({
          x: x - 8 + col * 16,
          y: yBottom - 8 - row * 16,
          vx: pushDir * (2.2 + col * 1.4 + Math.random() * 1.2),
          vy: -2.0 - row * 0.8 - Math.random() * 1.2,
          gravity: 0.22,
          life: 55,
          color: colors[(row + col) % colors.length],
          size: 12,
          kind: 'debris',
        });
      }
    }
  }

  spawnLedgeCrumble(cx: number, topY: number, width: number): void {
    const cols = Math.max(2, Math.floor(width / 16));
    const startX = cx - width / 2 + 8;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < 2; r++) {
        this.particles.push({
          x: startX + c * 16,
          y: topY + 8 + r * 14,
          vx: (c - cols / 2) * 0.25,
          vy: -0.4 + r * 0.3,
          gravity: 0.22,
          life: 60 + c * 4,
          color: r === 0 ? '#28b828' : '#b86018',
          size: 14,
          kind: 'debris',
        });
      }
    }
  }

  spawnRingSparkle(x: number, y: number): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 20,
      maxLife: 20,
      color: '#ffd820',
      size: 16,
      kind: 'sprite',
      sprite: 'spr_sparkle',
      frameDelay: 5,
    });
  }

  scatterRings(x: number, y: number, count: number): void {
    const n = Math.min(32, count);
    for (let i = 0; i < n; i++) {
      const ringIdx = Math.floor(i / 2);
      const angle = (101.25 - ringIdx * 11.25) * (Math.PI / 180);
      const speed = i < 16 ? 4 : 2;
      const sign = i % 2 === 0 ? 1 : -1;
      this.rings.push({
        x,
        y: y - 4,
        vx: Math.cos(angle) * speed * sign,
        vy: -Math.sin(angle) * speed,
        collected: false,
        scattered: true,
        life: 256,
        pickupDelay: 40,
      });
    }
  }

  /** Fire hazards (lava, flame jets, Inferno flamethrower) cannot hurt these heroes. */
  isFireproof(p: Player): boolean {
    return p.shield === 'flame' || p.isSuper || p.invincibilityTimer > 0;
  }

  /** Helper: smooth solid-top landing & continuous standing check (prevents 2-frame rock/monitor micro-bounce!) */
  private isStandingOnSolidTop(player: Player, objX: number, topY: number, halfW: number, extraDown = 0): boolean {
    if (player.dead || player.ysp < 0) return false;
    const feetY = player.y + player.heightRadius;
    return (
      Math.abs(player.x - objX) <= halfW + player.widthRadius - 2 &&
      feetY >= topY - 4 &&
      feetY <= topY + 12 + extraDown
    );
  }

  update(
    player: Player,
    terrain: TerrainMap,
    state: {
      score: number;
      rings: number;
      lives?: number;
      nextLifeRings?: number;
      respawnX: number;
      respawnY: number;
      actClear: boolean;
    },
    waterLevelY?: number,
    sidekick?: Player,
    pushInputDir: -1 | 0 | 1 = 0
  ): void {
    this.events.length = 0;

    // 0. Physical Sagging Log Bridges
    for (const br of this.bridges) {
      const spanW = br.logCount * 16;
      const onSpanX = player.x >= br.x - 4 && player.x <= br.x + spanW + 4;
      let playerOnBridge = false;
      let playerLogT = 0.5;
      let activeDip = 0;

      if (onSpanX && !player.dead) {
        playerLogT = Math.max(0, Math.min(1, (player.x - br.x) / spanW));
        const maxSag = Math.sin(playerLogT * Math.PI) * 16;
        const surfaceY = br.y + maxSag;
        const feetY = player.y + player.heightRadius;
        if (player.ysp >= 0 && feetY >= br.y - 6 && feetY <= surfaceY + 14) {
          player.landOnSolidObject(surfaceY);
          playerOnBridge = true;
          activeDip = maxSag;
        }
      }

      if (sidekick && !sidekick.dead && sidekick.x >= br.x - 4 && sidekick.x <= br.x + spanW + 4) {
        const sT = Math.max(0, Math.min(1, (sidekick.x - br.x) / spanW));
        const sSurf = br.y + Math.sin(sT * Math.PI) * 12;
        const sFeet = sidekick.y + sidekick.heightRadius;
        if (sidekick.ysp >= 0 && sFeet >= br.y - 6 && sFeet <= sSurf + 14) {
          sidekick.landOnSolidObject(sSurf);
        }
      }

      for (let i = 0; i < br.logCount; i++) {
        let target = 0;
        if (playerOnBridge) {
          const logT = (i + 0.5) / br.logCount;
          const distRatio =
            logT <= playerLogT
              ? playerLogT > 0.001
                ? logT / playerLogT
                : 0
              : playerLogT < 0.999
                ? (1 - logT) / (1 - playerLogT)
                : 0;
          target = Math.sin(Math.max(0, Math.min(1, distRatio)) * (Math.PI / 2)) * activeDip;
        }
        br.logOffsets[i] += (target - br.logOffsets[i]) * 0.35;
      }
    }

    // 0b. Moving Floating EHZ Platforms
    for (const mp of this.movingPlatforms) {
      const prevX = mp.x;
      const prevY = mp.y;
      mp.phase += mp.speed;
      mp.x = mp.baseX + Math.sin(mp.phase) * mp.ampX;
      mp.y = mp.baseY + Math.cos(mp.phase) * mp.ampY;
      const dxMove = mp.x - prevX;
      const dyMove = mp.y - prevY;
      const topY = mp.y - 10;

      if (this.isStandingOnSolidTop(player, mp.x, topY, 32, Math.max(0, dyMove))) {
        player.x += dxMove;
        player.landOnSolidObject(topY);
      }
      if (sidekick && this.isStandingOnSolidTop(sidekick, mp.x, topY, 32, Math.max(0, dyMove))) {
        sidekick.x += dxMove;
        sidekick.landOnSolidObject(topY);
      }
    }

    // 0c. Collapsing Ledges (crumble cleanly 26 frames after stepping on them!)
    for (const cl of this.collapsingLedges) {
      if (cl.state === 'collapsed') {
        cl.respawnTimer--;
        if (cl.respawnTimer <= 0) {
          cl.state = 'intact';
          cl.timer = 0;
        }
        continue;
      }

      const halfW = cl.width / 2;
      if (this.isStandingOnSolidTop(player, cl.x, cl.y, halfW)) {
        player.landOnSolidObject(cl.y);
        if (cl.state === 'intact') {
          cl.state = 'shaking';
          cl.timer = 26;
        }
      }
      if (sidekick && this.isStandingOnSolidTop(sidekick, cl.x, cl.y, halfW)) {
        sidekick.landOnSolidObject(cl.y);
      }

      if (cl.state === 'shaking') {
        cl.timer--;
        if (cl.timer <= 0) {
          cl.state = 'collapsed';
          cl.respawnTimer = 300;
          this.spawnLedgeCrumble(cl.x, cl.y, cl.width);
          this.events.push('break_ledge');
        }
      }
    }

    // 0d. Swinging Pendulum Platforms (chain + arc momentum!)
    for (const sw of this.swingingPlatforms) {
      const prevX = sw.x;
      const prevY = sw.y;
      sw.phase += sw.speed;
      const len = sw.chainLinks * 16;
      const ang = Math.sin(sw.phase) * sw.maxAngle;
      sw.x = sw.pivotX + Math.sin(ang) * len;
      sw.y = sw.pivotY + Math.cos(ang) * len;
      const dxMove = sw.x - prevX;
      const dyMove = sw.y - prevY;
      const topY = sw.y - 8;

      if (this.isStandingOnSolidTop(player, sw.x, topY, 24, Math.max(0, dyMove))) {
        player.x += dxMove;
        player.landOnSolidObject(topY);
      }
      if (sidekick && this.isStandingOnSolidTop(sidekick, sw.x, topY, 24, Math.max(0, dyMove))) {
        sidekick.x += dxMove;
        sidekick.landOnSolidObject(topY);
      }
    }

    // 0e. High-Speed S-Tubes (force rolling tunnel momentum!)
    for (const tb of this.speedTubes) {
      if (
        !player.dead &&
        Math.abs(player.x - tb.x) < tb.w / 2 &&
        Math.abs(player.y - tb.y) < tb.h / 2
      ) {
        if (!player.rolling) {
          player.rolling = true;
          this.events.push('dash_pad');
        }
        player.tubeTimer = 24;
        player.facing = tb.exitDir;
        player.gsp = tb.boostSpeed * tb.exitDir;
        player.xsp = player.gsp;
        player.controlLock = 14;
      }
    }

    // 0e2. Volcano Foundry Conveyor Belts (one-way solid top that carries the rider with wall check)
    for (const cv of this.conveyors) {
      cv.scroll = (cv.scroll + cv.speed) % 1024;
      const halfW = cv.width / 2;
      if (this.isStandingOnSolidTop(player, cv.x, cv.y, halfW)) {
        player.landOnSolidObject(cv.y);
        const dir = cv.speed >= 0 ? SensorDir.RIGHT : SensorDir.LEFT;
        const wallHit = terrain.castSensor(
          player.x + (cv.speed >= 0 ? PHYS.PUSH_RADIUS : -PHYS.PUSH_RADIUS) + cv.speed,
          player.y,
          dir,
          player.layer,
          true
        );
        if (!wallHit.found || wallHit.distance >= 0) {
          player.x += cv.speed;
        }
      }
      if (sidekick && this.isStandingOnSolidTop(sidekick, cv.x, cv.y, halfW)) {
        sidekick.landOnSolidObject(cv.y);
        sidekick.x += cv.speed;
      }
    }

    // 0e3. Volcano Foundry Flame Jets (idle -> smoking warning -> lethal fire column)
    for (const fj of this.flameJets) {
      const prevPhase = flameJetPhase(fj);
      fj.timer = (fj.timer + 1) % Math.max(1, fj.period);
      const ph = flameJetPhase(fj);
      if (ph === 'active' && prevPhase !== 'active' && Math.abs(player.x - fj.x) < 260) {
        this.events.push(fj.laser ? 'laser_beam' : 'flame_jet');
      }
      if (ph !== 'active' || player.dead) continue;
      const colH = flameJetHeight(fj);
      if (
        Math.abs(player.x - fj.x) < player.widthRadius + 9 &&
        player.y + player.heightRadius > fj.y - colH &&
        player.y - player.heightRadius < fj.y &&
        (fj.laser || !this.isFireproof(player)) &&
        player.instaShieldTimer === 0
      ) {
        this.damagePlayer(player, fj.x, state, false);
      }
    }

    // 0e3b. Zone 4–8 gimmicks: ice, vines, quicksand, neon platforms, anti-gravity
    this.updateZoneGimmicks(player, sidekick);

    // 0e4. Volcano Foundry Lava: a solid surface that burns (Flame Shield / Super / Invincible walk on it)
    this.updateLavaRise(player);
    if (this.lavaLevelY !== null) {
      const lavaY = this.lavaLevelY;
      const touchLava = (actor: Player, canBurn: boolean) => {
        if (actor.dead || actor.ysp < 0) return;
        if (actor.y + actor.heightRadius < lavaY) return;
        if (!canBurn) {
          // CPU sidekick: pits are walled steel shafts it cannot jump out of, so it flies back to the leader
          if (actor.flying) return;
          actor.landOnSolidObject(lavaY);
          actor.rescueRequested = true;
          return;
        }
        if (actor.hurt || actor.invulnTimer > 0 || this.isFireproof(actor)) {
          actor.landOnSolidObject(lavaY);
          return;
        }
        this.damagePlayer(actor, actor.x - actor.facing * 8, state, false);
        if (actor.dead) return;
        // Bounce high out of the magma, like the official lava hazards
        actor.y = lavaY - actor.heightRadius;
        actor.ysp = -7.5;
        actor.grounded = false;
        for (let i = 0; i < 4; i++) {
          this.particles.push({
            x: actor.x + (i - 1.5) * 6,
            y: lavaY - 2,
            vx: (i - 1.5) * 0.5,
            vy: -1.6 - i * 0.3,
            gravity: 0.12,
            life: 26,
            color: i % 2 === 0 ? '#ffb030' : '#ff5010',
            size: 3,
            kind: 'dot',
          });
        }
      };
      touchLava(player, true);
      if (sidekick) touchLava(sidekick, false);
    }

    // 0f. Underwater Air Bubblers & Rising Breathable Bubbles!
    if (waterLevelY !== undefined) {
      for (const ab of this.airBubblers) {
        ab.timer++;
        if (ab.timer === 45 || ab.timer === 85) {
          this.waterBubbles.push({
            x: ab.x,
            y: ab.y - 8,
            baseX: ab.x,
            vy: -0.65,
            phase: Math.random() * 6,
            big: false,
            life: 260,
          });
        } else if (ab.timer >= 120) {
          ab.timer = 0;
          this.waterBubbles.push({
            x: ab.x,
            y: ab.y - 10,
            baseX: ab.x,
            vy: -0.75,
            phase: Math.random() * 6,
            big: true,
            life: 320,
          });
        }
      }

      for (let i = this.waterBubbles.length - 1; i >= 0; i--) {
        const wb = this.waterBubbles[i];
        wb.phase += 0.08;
        wb.y += wb.vy;
        wb.x = wb.baseX + Math.sin(wb.phase) * 5;
        wb.life--;
        if (wb.life <= 0 || wb.y <= waterLevelY + 2) {
          this.waterBubbles.splice(i, 1);
          continue;
        }
        if (
          wb.big &&
          player.underwater &&
          !player.dead &&
          Math.hypot(player.x - wb.x, player.y - wb.y) < 18
        ) {
          player.breatheAirBubble();
          this.particles.push({
            x: wb.x,
            y: wb.y,
            vx: 0,
            vy: 0,
            life: 12,
            maxLife: 12,
            color: '#ffffff',
            size: 32,
            kind: 'sprite',
            sprite: 'spr_bubble_burst',
            frameDelay: 6,
          });
          this.waterBubbles.splice(i, 1);
        }
      }
    }

    // 1. Rings (with Lightning Shield magnet, scattered bounce, and 100-ring 1UP!)
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      if (r.collected) continue;

      if (r.scattered) {
        r.life--;
        if (r.pickupDelay > 0) r.pickupDelay--;
        if (r.life <= 0) {
          this.rings.splice(i, 1);
          continue;
        }
        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.09375;
        if (r.vy > 0) {
          const hit = terrain.castSensor(r.x, r.y + 8, SensorDir.DOWN, 0, false);
          if (hit.found && hit.distance <= 0 && hit.distance >= -12) {
            r.y += hit.distance;
            r.vy *= -0.75;
          } else if (this.lavaLevelY !== null && r.y + 8 >= this.lavaLevelY) {
            r.y = this.lavaLevelY - 8;
            r.vy *= -0.75;
          }
        }
      } else if (player.shield === 'lightning' && !player.hurt && !player.dead) {
        const dx = player.x - r.x;
        const dy = player.y - r.y;
        const dist = Math.hypot(dx, dy);
        if (dist < PHYS.LIGHTNING_MAGNET_RADIUS && dist > 1) {
          r.x += (dx / dist) * 5.5;
          r.y += (dy / dist) * 5.5;
        }
      }

      const checkRingPickup = (actor: Player) => {
        if (r.collected || r.pickupDelay > 0 || actor.hurt || actor.dead) return;
        const dx = Math.abs(actor.x - r.x);
        const dy = Math.abs(actor.y - r.y);
        if (dx < actor.widthRadius + 8 && dy < actor.heightRadius + 8) {
          r.collected = true;
          state.rings++;
          state.score += 10;
          this.spawnRingSparkle(r.x, r.y);
          this.events.push('ring');

          const threshold = state.nextLifeRings ?? 100;
          if (state.rings >= threshold) {
            if (state.lives !== undefined) state.lives++;
            state.nextLifeRings = threshold + 100;
            this.events.push('extra_life');
          }
        }
      };
      checkRingPickup(player);
      if (sidekick) checkRingPickup(sidekick);
    }

    // 1b. Hidden Giant Rings (Special Stage Chaos Emerald portal!)
    for (const gr of this.giantRings) {
      if (gr.flashTimer > 0) gr.flashTimer--;
      if (gr.collected || player.dead) continue;
      if (Math.hypot(player.x - gr.x, player.y - gr.y) < 30) {
        gr.collected = true;
        gr.flashTimer = 24;
        this.events.push('giant_ring');
      }
    }

    // 2. Springs
    for (const s of this.springs) {
      if (s.animTimer > 0) s.animTimer--;
      if (player.dead) continue;
      const dx = Math.abs(player.x - s.x);
      const dy = player.y - s.y;
      if (s.dir === 'up') {
        if (dx < 18 && dy > -34 && dy < 4 && player.ysp >= -1) {
          player.launchFromSpring(0, s.color === 'red' ? -16 : -10);
          s.animTimer = 20;
          this.events.push('spring');
        }
      } else if (s.dir === 'up_right') {
        if (Math.abs(player.x - s.x) < 20 && Math.abs(player.y - (s.y - 14)) < 22) {
          const spd = s.color === 'red' ? 11.5 : 8.5;
          player.launchFromSpring(spd, -spd, 14);
          s.animTimer = 20;
          this.events.push('spring');
        }
      } else {
        if (Math.abs(player.x - s.x) < 16 && Math.abs(player.y - (s.y - 16)) < 20) {
          player.launchFromSpring(s.color === 'red' ? 16 : 10, 0, 16);
          s.animTimer = 20;
          this.events.push('spring');
        }
      }
    }

    // 2b. Speed Dash Pads (16-bit Booster Pad with speed sparks + dash_pad SFX!)
    for (const dp of this.dashPads) {
      if (dp.cooldown > 0) dp.cooldown--;
      if (player.dead || dp.cooldown > 0) continue;
      if (
        player.grounded &&
        Math.abs(player.x - dp.x) < 24 &&
        Math.abs(player.y + player.heightRadius - dp.y) < 14
      ) {
        player.gsp = 13.5 * dp.dir;
        player.facing = dp.dir;
        player.controlLock = 14;
        dp.cooldown = 16;
        this.spawnRingSparkle(dp.x, dp.y - 10);
        this.events.push('dash_pad');
      }
    }

    // 2c. Pinball Bumpers (radial 7.0 px/f bounce, +10 score while hitsLeft > 0!)
    for (const bp of this.bumpers) {
      if (bp.hitTimer > 0) bp.hitTimer--;
      if (player.dead || bp.hitTimer > 10) continue;
      const dx = player.x - bp.x;
      const dy = player.y - bp.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 16 + player.widthRadius) {
        const ang = dist > 0.01 ? Math.atan2(dy, dx) : -Math.PI / 2;
        player.xsp = Math.cos(ang) * 7.0;
        player.ysp = Math.sin(ang) * 7.0;
        player.gsp = player.xsp;
        player.grounded = false;
        player.gliding = false;
        player.glideSliding = false;
        player.flying = false;
        player.x = bp.x + Math.cos(ang) * (17 + player.widthRadius);
        player.y = bp.y + Math.sin(ang) * (17 + player.widthRadius);
        bp.hitTimer = 16;
        if (bp.hitsLeft > 0) {
          bp.hitsLeft--;
          state.score += 10;
        }
        this.spawnRingSparkle(bp.x + Math.cos(ang) * 14, bp.y + Math.sin(ang) * 14);
        this.events.push('bumper');
      }
    }

    // 2d. Pushable Temple / Emerald Blocks (32x32 solid block with gravity & side pushing!)
    for (let i = 0; i < this.pushBlocks.length; i++) {
      const pb = this.pushBlocks[i];
      // Gravity & floor snapping
      const hL = terrain.castSensor(pb.x - 12, pb.y, SensorDir.DOWN, 0, false);
      const hR = terrain.castSensor(pb.x + 12, pb.y, SensorDir.DOWN, 0, false);
      let floorDist: number | null = null;
      if (hL.found && hR.found) floorDist = Math.min(hL.distance, hR.distance);
      else if (hL.found) floorDist = hL.distance;
      else if (hR.found) floorDist = hR.distance;

      if (floorDist !== null && floorDist <= 2 && floorDist >= -12) {
        pb.y += floorDist;
        pb.vy = 0;
      } else {
        pb.vy = Math.min(8, pb.vy + 0.21875);
        pb.y += pb.vy;
      }

      if (player.dead) continue;
      const halfW = 16;
      const halfH = 16;
      const topY = pb.y - 32;
      const cy = pb.y - 16;
      const dx = player.x - pb.x;
      const dy = player.y - cy;

      if (this.isStandingOnSolidTop(player, pb.x, topY, halfW, Math.max(0, pb.vy))) {
        player.landOnSolidObject(topY);
      } else {
        const overlapX = player.widthRadius + halfW - Math.abs(dx);
        const overlapY = player.heightRadius + halfH - Math.abs(dy);
        if (overlapX >= -0.5 && overlapY > 0) {
          if (overlapX > 0 && overlapY <= overlapX && dy > 0 && player.ysp < 0) {
            player.y = cy + halfH + player.heightRadius;
            player.ysp = 0;
          } else if (player.y + player.heightRadius > topY + 6) {
            const pushDir: 1 | -1 = dx < 0 ? 1 : -1;
            const wallHit = terrain.castSensor(
              pb.x + pushDir * 16,
              cy,
              pushDir === 1 ? SensorDir.RIGHT : SensorDir.LEFT,
              0,
              false
            );
            const blockedByWall = wallHit.found && wallHit.distance <= 1;
            const blockedByOther = this.pushBlocks.some(
              (other, oi) =>
                oi !== i &&
                Math.abs(other.y - pb.y) < 28 &&
                (pushDir === 1
                  ? other.x > pb.x && other.x - pb.x <= 33
                  : other.x < pb.x && pb.x - other.x <= 33)
            );
            const tryingToPush = player.grounded && pushInputDir === pushDir;

            if (tryingToPush && !blockedByWall && !blockedByOther) {
              pb.x += pushDir * 0.9;
              player.x = pb.x - pushDir * (halfW + player.widthRadius);
              player.gsp = pushDir * 0.9;
              player.xsp = player.gsp;
              player.pushing = true;
              pb.pushSfxTick = (pb.pushSfxTick ?? 0) + 1;
              if (pb.pushSfxTick % 18 === 1) {
                this.events.push('push');
              }
            } else {
              player.x = pb.x - pushDir * (halfW + player.widthRadius);
              if (pushDir === 1 ? player.gsp > 0 : player.gsp < 0) {
                player.gsp = 0;
              }
              player.pushing = tryingToPush && (blockedByWall || blockedByOther);
              if (pushDir === 1 ? player.xsp > 0 : player.xsp < 0) {
                player.xsp = 0;
              }
            }
          }
        }
      }
      if (sidekick && this.isStandingOnSolidTop(sidekick, pb.x, topY, halfW, Math.max(0, pb.vy))) {
        sidekick.landOnSolidObject(topY);
      }
    }

    // 3. Monitors (smooth solid-top standing without micro-bounce!)
    const cardFrames: Record<MonitorKind, number> = {
      ring: 2,
      shoes: 3,
      bubble: 5,
      flame: 6,
      lightning: 7,
      invincibility: 8,
    };
    for (const m of this.monitors) {
      if (m.broken || player.dead) continue;
      const mx = m.x;
      const my = m.y - 15;
      const topY = my - 15;
      const dx = player.x - mx;
      const dy = player.y - my;
      const hitRad = player.instaShieldTimer > 0 ? 10 : 0;
      const overlapX = player.widthRadius + 14 + hitRad - Math.abs(dx);
      const overlapY = player.heightRadius + 15 + hitRad - Math.abs(dy);
      const touchingTop = this.isStandingOnSolidTop(player, mx, topY, 14 + hitRad);

      const hitFromBelow = overlapX > 0 && overlapY > 0 && dy > 6 && player.ysp < 0;
      const canBreak =
        player.rolling ||
        player.jumping ||
        player.spindashing ||
        player.gliding ||
        player.glideSliding ||
        player.isSuper ||
        player.instaShieldTimer > 0 ||
        player.flameDashTimer > 0 ||
        player.invincibilityTimer > 0 ||
        player.bubbleDropping ||
        hitFromBelow;

      if (((overlapX > 0 && overlapY > 0) || touchingTop) && canBreak) {
        m.broken = true;
        if (!player.grounded && player.ysp >= 0) {
          player.ysp = -Math.max(4.5, Math.abs(player.ysp));
        } else if (hitFromBelow) {
          player.ysp = Math.abs(player.ysp) * 0.5;
        }
        this.applyMonitorReward(m.kind, player, state);
        this.spawnExplosion(mx, my);
        this.particles.push({
          x: mx,
          y: my - 4,
          vx: 0,
          vy: -1.1,
          life: 44,
          maxLife: 44,
          color: '#ffffff',
          size: 16,
          kind: 'card',
          sprite: 'spr_item_card',
          fixedFrame: cardFrames[m.kind],
        });
        this.events.push('explosion');
      } else if (touchingTop) {
        player.landOnSolidObject(topY);
      } else if (overlapX > 0 && overlapY > 0 && player.y + player.heightRadius > topY + 6) {
        if (dx < 0) {
          player.x = mx - 14 - player.widthRadius;
          if (player.gsp > 0) {
            player.gsp = 0;
            player.pushing = true;
          }
          if (player.xsp > 0) player.xsp = 0;
        } else {
          player.x = mx + 14 + player.widthRadius;
          if (player.gsp < 0) {
            player.gsp = 0;
            player.pushing = true;
          }
          if (player.xsp < 0) player.xsp = 0;
        }
      }
    }

    // 3b. Solid Rocks (FIXED: butter-smooth standing on top with zero 2-frame bounce!)
    for (const rk of this.rocks) {
      if (player.dead) continue;
      const rx = rk.x;
      const halfW = 20;
      const halfH = 14;
      const ry = rk.y - halfH;
      const topY = rk.y - halfH * 2;
      const dx = player.x - rx;
      const dy = player.y - ry;

      if (this.isStandingOnSolidTop(player, rx, topY, halfW)) {
        player.landOnSolidObject(topY);
      } else {
        const overlapX = player.widthRadius + halfW - Math.abs(dx);
        const overlapY = player.heightRadius + halfH - Math.abs(dy);
        if (overlapX > 0 && overlapY > 0) {
          if (overlapY <= overlapX && dy > 0 && player.ysp < 0) {
            player.y = ry + halfH + player.heightRadius;
            player.ysp = 0;
          } else if (player.y + player.heightRadius > topY + 6) {
            if (dx < 0) {
              player.x = rx - halfW - player.widthRadius;
              if (player.gsp > 0) {
                player.gsp = 0;
                player.pushing = true;
              }
              if (player.xsp > 0) player.xsp = 0;
            } else {
              player.x = rx + halfW + player.widthRadius;
              if (player.gsp < 0) {
                player.gsp = 0;
                player.pushing = true;
              }
              if (player.xsp < 0) player.xsp = 0;
            }
          }
        }
      }
    }

    // 3c. Breakable Checkered Walls (shatter on fast roll / spindash / Knuckles / Super / Flame Dash!)
    for (const bw of this.breakableWalls) {
      if (bw.broken || player.dead) continue;
      const wx = bw.x;
      const halfW = 16;
      const halfH = 32;
      const wy = bw.y - halfH;
      const topY = bw.y - halfH * 2;
      const dx = player.x - wx;
      const dy = player.y - wy;
      const overlapX = player.widthRadius + halfW - Math.abs(dx);
      const overlapY = player.heightRadius + halfH - Math.abs(dy);

      const fastRoll = player.rolling && Math.abs(player.gsp) >= 4.0;
      const knucklesSmash =
        player.character === 'knuckles' &&
        (overlapX < overlapY || player.gliding || player.glideSliding || Math.abs(player.gsp) > 0.2);
      const canSmash =
        fastRoll ||
        knucklesSmash ||
        player.isSuper ||
        player.spindashing ||
        player.flameDashTimer > 0 ||
        player.invincibilityTimer > 0;

      if (overlapX > 0 && overlapY > 0 && canSmash && player.y + player.heightRadius > topY + 8) {
        bw.broken = true;
        const pushDir: 1 | -1 = dx < 0 ? 1 : -1;
        this.spawnWallDebris(wx, bw.y, pushDir);
        this.events.push('wall_break');
      } else if (this.isStandingOnSolidTop(player, wx, topY, halfW)) {
        player.landOnSolidObject(topY);
      } else if (overlapX > 0 && overlapY > 0 && player.y + player.heightRadius > topY + 6) {
        if (dx < 0) {
          player.x = wx - halfW - player.widthRadius;
          if (player.gsp > 0) {
            player.gsp = 0;
            player.pushing = true;
          }
          if (player.xsp > 0) player.xsp = 0;
        } else {
          player.x = wx + halfW + player.widthRadius;
          if (player.gsp < 0) {
            player.gsp = 0;
            player.pushing = true;
          }
          if (player.xsp < 0) player.xsp = 0;
        }
      }
    }

    // 4. Authentic 1:1 Mega Drive Vertical Spikes!
    // SOLID BLOCK ON LEFT/RIGHT SIDES (NO DAMAGE when walking into side — stops & pushes!),
    // LETHAL ONLY ON THE SHARP TOP TIPS when landing/falling from above!
    for (const sp of this.spikes) {
      if (player.dead) continue;
      const sx = sp.x;
      const halfW = 14;
      const halfH = 16;
      const sy = sp.y - halfH;
      const topY = sp.y - 32;
      const dx = player.x - sx;
      const dy = player.y - sy;
      const feetY = player.y + player.heightRadius;

      // Top tips check FIRST
      if (
        Math.abs(dx) <= halfW + player.widthRadius - 3 &&
        player.ysp >= 0 &&
        feetY >= topY - 3 &&
        feetY <= topY + 12
      ) {
        // Chi è già stato colpito (rimbalzo all'indietro) atterra sulle punte come su un blocco,
        // come nell'originale: prima ci passava attraverso e finiva dentro la spina.
        if (
          !player.hurt &&
          player.instaShieldTimer === 0 &&
          player.invulnTimer === 0 &&
          player.invincibilityTimer === 0 &&
          !player.isSuper
        ) {
          this.damagePlayer(player, sx, state, true);
        } else {
          player.landOnSolidObject(topY);
        }
      } else {
        // Solid side wall check (ZERO damage when bumping into the side of spikes!)
        const overlapX = player.widthRadius + halfW - Math.abs(dx);
        const overlapY = player.heightRadius + halfH - Math.abs(dy);
        if (overlapX > 0 && overlapY > 0 && feetY > topY + 6) {
          // Una spina contro un muro non spinge l'eroe dentro il terreno (cadrebbe fuori dal mondo):
          // lo spinge dall'altra parte, oppure, se è chiuso da tutte e due, lo posa sulle punte.
          const intoWall = (side: -1 | 1) => {
            const hit = terrain.castSensor(
              sx + side * (halfW + player.widthRadius),
              player.y,
              side === 1 ? SensorDir.RIGHT : SensorDir.LEFT,
              player.layer,
              true
            );
            return hit.found && hit.distance < 0;
          };
          let pushLeft = dx < 0;
          if (intoWall(pushLeft ? -1 : 1)) pushLeft = !pushLeft;
          if (intoWall(pushLeft ? -1 : 1)) {
            if (
              !player.hurt &&
              player.instaShieldTimer === 0 &&
              player.invulnTimer === 0 &&
              player.invincibilityTimer === 0 &&
              !player.isSuper
            ) {
              this.damagePlayer(player, sx, state, true);
            } else {
              player.landOnSolidObject(topY);
            }
          } else if (pushLeft) {
            player.x = sx - halfW - player.widthRadius;
            if (player.gsp > 0) {
              player.gsp = 0;
              player.pushing = true;
            }
            if (player.xsp > 0) player.xsp = 0;
          } else {
            player.x = sx + halfW + player.widthRadius;
            if (player.gsp < 0) {
              player.gsp = 0;
              player.pushing = true;
            }
            if (player.xsp < 0) player.xsp = 0;
          }
        }
      }
    }

    // 5. Checkpoints (Starpost + S3&K 25-Ring Bonus Stage Portal!)
    for (const cp of this.checkpoints) {
      if (cp.spinTimer && cp.spinTimer > 0) cp.spinTimer--;
      if (cp.bonusPortalTimer && cp.bonusPortalTimer > 0) {
        cp.bonusPortalTimer--;
        if (
          !player.dead &&
          !player.grounded &&
          Math.hypot(player.x - cp.x, player.y - (cp.y - 68)) < 24
        ) {
          cp.bonusPortalTimer = 0;
          cp.bonusUsed = true;
          this.events.push('bonus_warp');
        }
      }
      if (cp.activated || player.dead) continue;
      if (Math.abs(player.x - cp.x) < 16 && Math.abs(player.y - (cp.y - 28)) < 36) {
        cp.activated = true;
        cp.spinTimer = 36;
        state.respawnX = cp.x;
        state.respawnY = cp.y - 24;
        if (state.rings >= 25 && !cp.bonusUsed) {
          cp.bonusPortalTimer = 420;
        }
        this.events.push('checkpoint');
      }
    }

    // 6. Smarter Badniks (Moto Bug, Buzz Bomber, Chopper, AND Crabmeat!)
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.phase += 0.08;

      if (e.kind === 'motobug') {
        e.x += e.vx;
        if (Math.abs(e.x - e.startX) > e.patrolRange) {
          e.vx *= -1;
        }
        const floorHit = terrain.castSensor(e.x, e.y + 14, SensorDir.DOWN, 0, false);
        if (floorHit.found && floorHit.distance >= -12 && floorHit.distance <= 12) {
          e.y += floorHit.distance;
        }
        e.smokeTimer = (e.smokeTimer ?? 0) + 1;
        if (e.smokeTimer >= 18) {
          e.smokeTimer = 0;
          this.particles.push({
            x: e.x - Math.sign(e.vx) * 16,
            y: e.y - 2,
            vx: -Math.sign(e.vx) * 0.25,
            vy: -0.3,
            life: 24,
            maxLife: 24,
            color: '#ffffff',
            size: 8,
            kind: 'sprite',
            sprite: 'spr_moto_bug_smoke',
            frameDelay: 3,
          });
        }
      } else if (e.kind === 'crabmeat') {
        // Authentic Green Hill Crabmeat: patrols ledge, stops, fires twin arcing plasma orbs!
        if (e.fireCooldown && e.fireCooldown > 0) e.fireCooldown--;
        const stateAI = e.aiState ?? 'roam';
        if (stateAI === 'roam') {
          e.x += e.vx;
          const floorHit = terrain.castSensor(e.x, e.y + 15, SensorDir.DOWN, 0, false);
          if (floorHit.found && floorHit.distance >= -12 && floorHit.distance <= 12) {
            e.y += floorHit.distance;
          }
          if (Math.abs(e.x - e.startX) > e.patrolRange) {
            e.vx *= -1;
            e.aiState = 'hover';
            e.aiTimer = 32;
          }
        } else if (stateAI === 'hover') {
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.aiState = 'fire';
            e.aiTimer = 28;
            if (Math.abs(player.x - e.x) < 220) {
              // Fire twin arcing plasma orbs left & right!
              this.projectiles.push({
                x: e.x - 16,
                y: e.y - 10,
                vx: -1.6,
                vy: -3.5,
                gravity: 0.14,
                life: 110,
                crabOrb: true,
              });
              this.projectiles.push({
                x: e.x + 16,
                y: e.y - 10,
                vx: 1.6,
                vy: -3.5,
                gravity: 0.14,
                life: 110,
                crabOrb: true,
              });
              this.events.push('projectile');
            }
          }
        } else if (stateAI === 'fire') {
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.aiState = 'roam';
          }
        }
      } else if (e.kind === 'buzzbomber') {
        if (e.fireCooldown && e.fireCooldown > 0) e.fireCooldown--;
        const stateAI = e.aiState ?? 'roam';

        if (stateAI === 'roam') {
          e.x += e.vx;
          e.y = e.startY + Math.sin(e.phase) * 6;
          if (Math.abs(e.x - e.startX) > e.patrolRange) {
            e.vx *= -1;
          }
          const distX = player.x - e.x;
          const distY = player.y - e.y;
          if (
            !player.dead &&
            (!e.fireCooldown || e.fireCooldown <= 0) &&
            Math.abs(distX) < 120 &&
            Math.abs(distX) > 28 &&
            distY > 0 &&
            distY < 130
          ) {
            e.aiState = 'hover';
            e.aiTimer = 24;
            e.vx = Math.abs(e.vx) * (distX >= 0 ? 1 : -1);
          }
        } else if (stateAI === 'hover') {
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.aiState = 'fire';
            e.aiTimer = 20;
            const dir = Math.sign(e.vx) || -1;
            this.projectiles.push({
              x: e.x + dir * 14,
              y: e.y + 10,
              vx: dir * 2.2,
              vy: 2.2,
              life: 140,
            });
            this.events.push('projectile');
          }
        } else if (stateAI === 'fire') {
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.aiState = 'roam';
            e.fireCooldown = 140;
          }
        }
      } else if (e.kind === 'chopper') {
        e.vy = (e.vy ?? -7.0) + 0.16;
        e.y += e.vy;
        if (e.y >= e.startY) {
          e.y = e.startY;
          e.vy = -7.0;
        }
      } else if (e.kind === 'coconuts') {
        // Authentic Sonic 2 Emerald Hill palm-climbing monkey with overhead windup before throwing!
        if (e.fireCooldown && e.fireCooldown > 0) e.fireCooldown--;
        e.facing = player.x >= e.x ? 1 : -1;
        const stateAI = e.aiState ?? 'roam';
        if (stateAI === 'roam') {
          const climbSpeed = e.vy ?? 0.75;
          e.y += climbSpeed;
          const range = Math.max(18, e.patrolRange || 34);
          if (Math.abs(e.y - e.startY) > range) {
            e.vy = -climbSpeed;
          }
          if (
            !player.dead &&
            (!e.fireCooldown || e.fireCooldown <= 0) &&
            Math.abs(player.x - e.x) < 160 &&
            Math.abs(player.y - e.y) < 140
          ) {
            // Brief 12-frame arm windup before releasing coconut
            e.aiState = 'hover';
            e.aiTimer = 12;
          }
        } else if (stateAI === 'hover') {
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.aiState = 'fire';
            e.aiTimer = 16;
            this.projectiles.push({
              x: e.x + e.facing * 12,
              y: e.y + 4,
              vx: e.facing * 2.2,
              vy: -3.2,
              gravity: 0.13,
              life: 130,
              coconut: true,
            });
            e.fireCooldown = 110;
            this.events.push('projectile');
          }
        } else {
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.aiState = 'roam';
          }
        }
      } else if (e.kind === 'newtron') {
        // Authentic Sonic 1 GHZ camouflaging chameleon!
        if (e.fireCooldown && e.fireCooldown > 0) e.fireCooldown--;
        const stateAI = e.aiState ?? 'roam';
        if (stateAI === 'roam') {
          e.cloakAlpha = Math.max(0.22, (e.cloakAlpha ?? 0.22) - 0.04);
          if (
            !player.dead &&
            (!e.fireCooldown || e.fireCooldown <= 0) &&
            Math.abs(player.x - e.x) < 175 &&
            Math.abs(player.y - e.y) < 120
          ) {
            e.facing = player.x >= e.x ? 1 : -1;
            e.aiState = 'hover';
            e.aiTimer = 24;
          }
        } else if (stateAI === 'hover') {
          e.cloakAlpha = Math.min(1, (e.cloakAlpha ?? 0.22) + 0.05);
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.cloakAlpha = 1;
            e.aiState = 'fire';
            e.aiTimer = 32;
            const dir = e.facing ?? (player.x >= e.x ? 1 : -1);
            this.projectiles.push({
              x: e.x + dir * 16,
              y: e.y - 4,
              vx: dir * 3.0,
              vy: 0,
              life: 120,
              plasmaBolt: true,
            });
            this.events.push('projectile');
          }
        } else if (stateAI === 'fire') {
          e.cloakAlpha = 1;
          e.aiTimer = (e.aiTimer ?? 1) - 1;
          if (e.aiTimer <= 0) {
            e.aiState = 'roam';
            e.fireCooldown = 120;
          }
        }
      } else if (e.kind === 'sol') {
        // Authentic Sonic 1 Star Light / Ruins fire-orbiting Sol badnik!
        e.x += e.vx;
        e.y = e.startY + Math.sin(e.phase * 0.7) * 8;
        if (Math.abs(e.x - e.startX) > Math.max(16, e.patrolRange)) {
          e.vx *= -1;
        }
        e.facing = e.vx >= 0 ? 1 : -1;
        if (
          !player.dead &&
          player.shield !== 'flame' &&
          player.instaShieldTimer === 0 &&
          player.invulnTimer === 0 &&
          player.invincibilityTimer === 0 &&
          !player.isSuper
        ) {
          for (let fi = 0; fi < 4; fi++) {
            const ang = e.phase * 1.15 + fi * (Math.PI / 2);
            const fx = e.x + Math.cos(ang) * 26;
            const fy = e.y + Math.sin(ang) * 26;
            if (Math.hypot(player.x - fx, player.y - fy) < 8 + player.widthRadius) {
              this.damagePlayer(player, fx, state, false);
              break;
            }
          }
        }
      } else if (e.kind === 'masher') {
        // Authentic Sonic 2 Emerald Hill / Hydro Ruins snapping piranha!
        const prevY = e.y;
        e.vy = (e.vy ?? -6.8) + 0.15;
        e.y += e.vy;
        if (
          waterLevelY !== undefined &&
          ((prevY >= waterLevelY && e.y < waterLevelY) || (prevY <= waterLevelY && e.y > waterLevelY))
        ) {
          this.spawnWaterSplash(e.x, waterLevelY);
        }
        if (e.y >= e.startY) {
          e.y = e.startY;
          e.vy = -6.8;
        }
      }

      if (player.dead) continue;

      // Sidekick Tails can also bash badniks safely!
      if (sidekick && sidekick.isAttacking) {
        if (Math.abs(sidekick.x - e.x) < 22 && Math.abs(sidekick.y - e.y) < 22) {
          e.alive = false;
          state.score += 100;
          this.spawnExplosion(e.x, e.y, '100');
          this.spawnCritter(e.x, e.y);
          this.events.push('explosion');
          continue;
        }
      }

      const extra = player.instaShieldTimer > 0 ? 12 : 0;
      const bodyCenterY = e.kind === 'coconuts' ? e.y + 8 : e.y;
      const dx = Math.abs(player.x - e.x);
      const dy = Math.abs(player.y - bodyCenterY);
      if (dx < player.widthRadius + 15 + extra && dy < player.heightRadius + 13 + extra) {
        const tailsPropellerHit = player.character === 'tails' && player.flying && bodyCenterY < player.y + 4;
        if (player.isAttacking || tailsPropellerHit) {
          e.alive = false;
          const pts = COMBO_SCORES[Math.min(COMBO_SCORES.length - 1, player.comboCount)];
          player.comboCount++;
          state.score += pts;
          if (!player.grounded && !player.gliding && !player.flying && player.ysp > 0) {
            player.ysp = -Math.max(4.5, Math.abs(player.ysp));
          }
          this.spawnExplosion(e.x, e.y, pts.toString());
          this.spawnCritter(e.x, e.y);
          this.events.push('explosion');
        } else {
          this.damagePlayer(player, e.x, state, false);
        }
      }
    }

    // 6a. Badnik e gimmick dei plugin
    this.pluginTick++;
    this.updatePluginGimmicks(player, terrain, sidekick);
    this.updatePluginBadniks(player, terrain, state, sidekick);

    // 6b. Enemy & Boss Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      if (pr.homing && !player.dead) {
        const ang = Math.atan2(player.y - pr.y, player.x - pr.x);
        pr.vx += Math.cos(ang) * pr.homing;
        pr.vy += Math.sin(ang) * pr.homing;
        const spd = Math.hypot(pr.vx, pr.vy);
        if (spd > 3.2) {
          pr.vx *= 3.2 / spd;
          pr.vy *= 3.2 / spd;
        }
      }
      pr.x += pr.vx;
      pr.y += pr.vy;
      if (pr.gravity) pr.vy += pr.gravity;
      const pr_r = pr.radius ?? 6;
      if (pr.rollFloor && pr.vy >= 0) {
        const hit = terrain.castSensor(pr.x, pr.y + pr_r, SensorDir.DOWN, 0, false);
        if (hit.found && hit.distance <= 2 && hit.distance >= -16) {
          pr.y += hit.distance;
          pr.vy = 0;
        }
      }
      if (pr.burst && pr.vy > 0) {
        const hit = terrain.castSensor(pr.x, pr.y + pr_r, SensorDir.DOWN, 0, false);
        if (hit.found && hit.distance <= 0 && hit.distance >= -16) {
          this.projectiles.splice(i, 1);
          this.burstProjectile(pr, pr.y + pr_r + hit.distance);
          continue;
        }
      }
      if (pr.bounceFloor && pr.vy > 0) {
        const hit = terrain.castSensor(pr.x, pr.y + 6, SensorDir.DOWN, 0, false);
        if (hit.found && hit.distance <= 0 && hit.distance >= -14) {
          pr.y += hit.distance;
          pr.vy = -2.2;
        }
      }
      if (pr.magmaBomb && pr.vy > 0) {
        const hit = terrain.castSensor(pr.x, pr.y + 7, SensorDir.DOWN, 0, false);
        const onLava = this.lavaLevelY !== null && pr.y + 7 >= this.lavaLevelY;
        if ((hit.found && hit.distance <= 0 && hit.distance >= -16) || onLava) {
          const groundY = onLava && !(hit.found && hit.distance <= 0) ? this.lavaLevelY! : pr.y + 7 + hit.distance;
          this.projectiles.splice(i, 1);
          this.splitMagmaBomb(pr.x, groundY);
          continue;
        }
      }
      if (pr.debris && pr.vy > 0) {
        const hit = terrain.castSensor(pr.x, pr.y + 7, SensorDir.DOWN, 0, false);
        if (hit.found && hit.distance <= 0 && hit.distance >= -16) {
          this.projectiles.splice(i, 1);
          this.shatterDebris(pr.x, pr.y + 7 + hit.distance);
          continue;
        }
      }
      if (pr.popOnFloor && pr.vy > 0) {
        const hit = terrain.castSensor(pr.x, pr.y + 4, SensorDir.DOWN, 0, false);
        if (hit.found && hit.distance <= 0 && hit.distance >= -16) {
          this.projectiles.splice(i, 1);
          this.popPluginProjectile(pr.x, pr.y + 4 + hit.distance, pr.skin);
          continue;
        }
      }
      pr.life--;
      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }
      if (
        !player.dead &&
        Math.abs(player.x - pr.x) < player.widthRadius + pr_r &&
        Math.abs(player.y - pr.y) < player.heightRadius + pr_r
      ) {
        const isFireProj = Boolean(pr.fireball || pr.magmaBomb);
        if (
          player.isSuper ||
          player.instaShieldTimer > 0 ||
          player.invincibilityTimer > 0 ||
          (player.shield === 'flame' && isFireProj)
        ) {
          this.projectiles.splice(i, 1);
        } else {
          this.damagePlayer(player, pr.x, state, false);
          this.projectiles.splice(i, 1);
        }
      }
    }

    // 6c. Rescued Critters
    for (let i = this.critters.length - 1; i >= 0; i--) {
      const c = this.critters[i];
      c.life--;
      if (c.life <= 0) {
        this.critters.splice(i, 1);
        continue;
      }
      c.x += c.vx;
      c.y += c.vy;
      c.vy += c.sprite === 'spr_animal_flicky' ? 0.08 : 0.18;
      if (c.vy > 0) {
        const hit = terrain.castSensor(c.x, c.y + 10, SensorDir.DOWN, 0, false);
        if (hit.found && hit.distance <= 0 && hit.distance >= -14) {
          c.y += hit.distance;
          c.vy = c.sprite === 'spr_animal_flicky' ? -2.4 : -3.8;
        }
      }
    }

    // 6d. Mini-Boss Arena & AI (Giganorbi / Eggmobile Wrecking-Ball / Eggmobile Poseidon Laser!)
    if (this.boss && this.boss.state !== 'defeated') {
      const b = this.boss;
      if (b.hurtTimer > 0) b.hurtTimer--;
      const isEggmobile = b.kind === 'eggmobile';
      const isPoseidon = b.kind === 'eggmobile_laser';
      const isInferno = b.kind === 'eggmobile_flame';
      const isVulcan = b.kind === 'eggmobile_hammer';
      const chainLen = (b.chainLinks ?? 4) * 16;

      if (b.state === 'sleeping') {
        if (!player.dead && player.x >= b.triggerX) {
          b.state = 'intro';
          b.x = b.homeX;
          b.y = b.homeY - 120;
          b.facing = -1;
          b.enraged = false;
          if (isEggmobile) {
            b.ballAngle = 0;
            b.ballX = b.x;
            b.ballY = b.y + 20 + chainLen;
          } else if (isPoseidon) {
            b.laserState = 'sweep';
            b.laserTimer = 96;
            b.laserX = b.homeX;
          } else if (isInferno) {
            b.flameState = 'patrol';
            b.flameTimer = 0;
            b.bombCount = 0;
          } else if (isVulcan) {
            b.hammerState = 'patrol';
            b.hammerTimer = 0;
            b.hammerX = b.homeX;
            b.phase = 0;
            b.attackTimer = 0;
          } else if (isZoneBossKind(b.kind)) {
            resetZoneBoss(b);
          }
          this.events.push('boss_start');
        }
      } else if (b.state === 'intro') {
        if (player.x < b.arenaMinX + 12) {
          player.x = b.arenaMinX + 12;
          if (player.xsp < 0) player.xsp = 0;
          if (player.gsp < 0) player.gsp = 0;
        }
        if (player.x > b.arenaMaxX - 12) {
          player.x = b.arenaMaxX - 12;
          if (player.xsp > 0) player.xsp = 0;
          if (player.gsp > 0) player.gsp = 0;
        }
        b.y += (b.homeY - b.y) * 0.08;
        b.spikeOrbitAngle += 0.05;
        if (isEggmobile) {
          b.ballAngle = 0;
          b.ballX = b.x;
          b.ballY = b.y + 20 + chainLen;
        } else if (isPoseidon) {
          b.laserState = 'sweep';
          b.laserTimer = 96;
          b.laserX = b.x;
        }
        if (Math.abs(b.y - b.homeY) < 3) {
          b.y = b.homeY;
          b.state = 'active';
        }
      } else if (b.state === 'active') {
        if (player.x < b.arenaMinX + 12) {
          player.x = b.arenaMinX + 12;
          if (player.xsp < 0) player.xsp = 0;
          if (player.gsp < 0) player.gsp = 0;
        }
        if (player.x > b.arenaMaxX - 12) {
          player.x = b.arenaMaxX - 12;
          if (player.xsp > 0) player.xsp = 0;
          if (player.gsp > 0) player.gsp = 0;
        }

        if (isZoneBossKind(b.kind)) {
          updateZoneBoss(this, b, player, state);
        } else if (isVulcan) {
          this.updateVulcan(b, player, state);
        } else if (isInferno) {
          // EGGMOBILE INFERNO: Volcano Foundry magma-bomber with a low-sweeping flamethrower!
          const enraged = b.hp <= Math.ceil(b.maxHp / 2);
          b.enraged = enraged;
          const floorY = b.homeY + 112;
          const fState = b.flameState ?? 'patrol';
          const prevBx = b.x;

          if (fState === 'patrol') {
            b.phase += 0.026 * (enraged ? 1.35 : 1.0);
            const targetX = b.homeX + Math.sin(b.phase) * 120;
            const targetY = b.homeY + Math.sin(b.phase * 2) * 10;
            b.x += (targetX - b.x) * 0.08;
            b.y += (targetY - b.y) * 0.08;
            if (Math.abs(b.x - prevBx) > 0.15) b.facing = b.x > prevBx ? 1 : -1;
            b.attackTimer++;
            if (b.attackTimer >= (enraged ? 68 : 92)) {
              b.attackTimer = 0;
              this.projectiles.push({
                x: b.x,
                y: b.y + 26,
                vx: Math.max(-1.6, Math.min(1.6, (player.x - b.x) * 0.012)),
                vy: 0.4,
                gravity: 0.16,
                life: 240,
                magmaBomb: true,
              });
              this.events.push('projectile');
              b.bombCount = (b.bombCount ?? 0) + 1;
              if (b.bombCount >= (enraged ? 2 : 3)) {
                b.bombCount = 0;
                b.flameState = 'charge';
                b.flameTimer = enraged ? 34 : 46;
              }
            }
          } else if (fState === 'charge') {
            // Telegraph: drop to flamethrower height and turn towards the hero while the nozzle glows
            b.flameTimer = (b.flameTimer ?? 1) - 1;
            b.y += (floorY - 58 - b.y) * 0.12;
            b.facing = player.x < b.x ? -1 : 1;
            if (b.flameTimer <= 0) {
              b.flameState = 'blast';
              b.flameTimer = enraged ? 64 : 52;
              this.events.push('flame_jet');
            }
          } else {
            // Blast: horizontal fire jet skimming the floor — jump over it or roll/crouch under it!
            b.flameTimer = (b.flameTimer ?? 1) - 1;
            const dir = b.facing ?? -1;
            b.x = Math.max(b.arenaMinX + 40, Math.min(b.arenaMaxX - 40, b.x + dir * (enraged ? 0.9 : 0.6)));
            b.y += (floorY - 58 - b.y) * 0.12;
            if (!player.dead && !this.isFireproof(player) && player.instaShieldTimer === 0) {
              const nearX = b.x + dir * 34;
              const farX = nearX + dir * INFERNO_FLAME_REACH;
              const flameY = b.y + INFERNO_FLAME_OFFSET_Y;
              const minX = Math.min(nearX, farX);
              const maxX = Math.max(nearX, farX);
              if (
                player.x + player.widthRadius > minX &&
                player.x - player.widthRadius < maxX &&
                Math.abs(player.y - flameY) < player.heightRadius + 11
              ) {
                this.damagePlayer(player, b.x, state, false);
              }
            }
            if (b.flameTimer <= 0) {
              b.flameState = 'patrol';
              b.attackTimer = 0;
            }
          }

          if (!player.dead) {
            const dx = player.x - b.x;
            const dy = player.y - b.y;
            const dist = Math.hypot(dx, dy);
            const extra = player.instaShieldTimer > 0 ? 10 : 0;
            if (dist < 32 + player.widthRadius + extra) {
              if (player.isAttacking && b.hurtTimer === 0) {
                b.hp--;
                b.hurtTimer = 34;
                player.gliding = false;
                player.glideSliding = false;
                player.xsp = (dx < 0 ? -1 : 1) * 3.8;
                player.ysp = dy < 10 ? -5.8 : 4.2;
                player.grounded = false;
                this.events.push('boss_hit');

                if (b.hp <= 0) {
                  b.state = 'dying';
                  b.flameState = 'patrol';
                  b.defeatTimer = 96;
                  state.score += 1000;
                  this.spawnExplosion(b.x, b.y, '1000');
                  this.events.push('boss_explode');
                }
              } else if (!player.isAttacking && b.hurtTimer === 0) {
                this.damagePlayer(player, b.x, state, false);
              }
            }
          }
        } else if (isPoseidon) {
          // EGGMOBILE POSEIDON: Hydro Ruins Act 2 Laser-Beam Final Boss!
          const enraged = b.hp <= Math.ceil(b.maxHp / 2);
          b.enraged = enraged;
          const speedMult = enraged ? 1.45 : 1.0;
          const lState = b.laserState ?? 'sweep';
          b.laserTimer = (b.laserTimer ?? 96) - 1;
          const prevBx = b.x;

          if (lState === 'sweep') {
            b.phase += 0.03 * speedMult;
            const targetX = b.homeX + Math.sin(b.phase) * 110;
            const targetY = b.homeY + Math.sin(b.phase * 2) * 12;
            b.x += (targetX - b.x) * 0.09;
            b.y += (targetY - b.y) * 0.09;
            if (b.laserTimer <= 0) {
              b.laserState = 'aim';
              b.laserTimer = enraged ? 18 : 28;
              b.laserX = Math.max(b.arenaMinX + 44, Math.min(b.arenaMaxX - 44, b.x));
            }
          } else if (lState === 'aim') {
            const aimX = b.laserX ?? b.x;
            b.x += (aimX - b.x) * 0.25;
            b.y += (b.homeY - 4 - b.y) * 0.15;
            if (b.laserTimer <= 0) {
              b.laserState = 'beam';
              b.laserTimer = 24;
              b.laserX = b.x;
              this.events.push('laser_beam');
              // Twin floor-skimming aqua-plasma shockwaves left & right (NOT fireball so Flame Shield cannot cheese Poseidon!)
              const floorImpactY = b.homeY + 104;
              const waveSpd = enraged ? 3.2 : 2.3;
              this.projectiles.push({
                x: b.laserX - 10,
                y: floorImpactY,
                vx: -waveSpd,
                vy: -2.2,
                gravity: 0.14,
                life: 110,
                skin: 'neon',
                bounceFloor: true,
              });
              this.projectiles.push({
                x: b.laserX + 10,
                y: floorImpactY,
                vx: waveSpd,
                vy: -2.2,
                gravity: 0.14,
                life: 110,
                skin: 'neon',
                bounceFloor: true,
              });
            }
          } else if (lState === 'beam') {
            // Phase 2 tracking plasma sweep gently follows the player!
            if (enraged && !player.dead) {
              const step = Math.max(-0.95, Math.min(0.95, (player.x - b.x) * 0.04));
              b.x = Math.max(b.arenaMinX + 44, Math.min(b.arenaMaxX - 44, b.x + step));
            }
            b.laserX = b.x;
            if (
              !player.dead &&
              Math.abs(player.x - b.laserX) < 12 + player.widthRadius &&
              player.y >= b.y + 16 &&
              player.y <= b.homeY + 124 &&
              player.instaShieldTimer === 0 &&
              player.invulnTimer === 0 &&
              player.invincibilityTimer === 0 &&
              !player.isSuper
            ) {
              this.damagePlayer(player, b.laserX, state, false);
            }
            if (b.laserTimer <= 0) {
              b.laserState = 'sweep';
              b.laserTimer = enraged ? 68 : 104;
            }
          }

          if (Math.abs(b.x - prevBx) > 0.15) {
            b.facing = b.x > prevBx ? 1 : -1;
          }

          if (!player.dead) {
            const dx = player.x - b.x;
            const dy = player.y - b.y;
            const dist = Math.hypot(dx, dy);
            const extra = player.instaShieldTimer > 0 ? 10 : 0;
            if (dist < 32 + player.widthRadius + extra) {
              if (player.isAttacking && b.hurtTimer === 0) {
                b.hp--;
                b.hurtTimer = 34;
                player.gliding = false;
                player.glideSliding = false;
                player.xsp = (dx < 0 ? -1 : 1) * 3.8;
                player.ysp = dy < 10 ? -5.8 : 4.2;
                player.grounded = false;
                this.events.push('boss_hit');

                if (b.hp <= 0) {
                  b.state = 'dying';
                  b.laserState = 'sweep';
                  b.defeatTimer = 96;
                  state.score += 1000;
                  this.spawnExplosion(b.x, b.y, '1000');
                  this.events.push('boss_explode');
                }
              } else if (!player.isAttacking && b.hurtTimer === 0) {
                this.damagePlayer(player, b.x, state, false);
              }
            }
          }
        } else if (isEggmobile) {
          const enraged = b.hp <= Math.ceil(b.maxHp / 2);
          b.enraged = enraged;
          const speedMult = enraged ? 1.42 : 1.0;
          b.phase += 0.028 * speedMult;
          b.attackTimer++;

          const prevBx = b.x;
          const targetX = b.homeX + Math.sin(b.phase) * 112;
          let targetY = b.homeY + Math.sin(b.phase * 2) * 16;
          if (b.diveTimer > 0) {
            b.diveTimer--;
            targetY = b.homeY + 34;
          } else if (enraged && b.attackTimer >= 100) {
            b.attackTimer = 0;
            b.diveTimer = 42;
            const dir = player.x < b.x ? -1 : 1;
            this.projectiles.push({
              x: b.x + dir * 18,
              y: b.y + 12,
              vx: dir * 2.4,
              vy: -1.6,
              gravity: 0.11,
              life: 140,
              fireball: true,
            });
            this.projectiles.push({
              x: b.x - dir * 12,
              y: b.y + 12,
              vx: -dir * 1.9,
              vy: -1.8,
              gravity: 0.11,
              life: 140,
              fireball: true,
            });
            this.events.push('projectile');
          }

          b.x += (targetX - b.x) * 0.085;
          b.y += (targetY - b.y) * 0.085;
          if (Math.abs(b.x - prevBx) > 0.15) {
            b.facing = b.x > prevBx ? 1 : -1;
          }

          // Pendulum Wrecking Ball!
          const maxSwing = enraged ? 1.18 : 0.88;
          b.ballAngle = Math.sin(b.phase * (enraged ? 1.48 : 1.05)) * maxSwing;
          b.ballX = b.x + Math.sin(b.ballAngle) * chainLen;
          b.ballY = b.y + 20 + Math.cos(b.ballAngle) * chainLen;

          if (!player.dead) {
            // Wrecking ball collision (lethal solid hazard!)
            const bdist = Math.hypot(player.x - b.ballX, player.y - b.ballY);
            if (
              bdist < 17 + player.widthRadius &&
              player.instaShieldTimer === 0 &&
              player.invulnTimer === 0 &&
              player.invincibilityTimer === 0 &&
              !player.isSuper
            ) {
              this.damagePlayer(player, b.ballX, state, true);
            }

            // Eggmobile hull collision (jump-attack target!)
            const dx = player.x - b.x;
            const dy = player.y - b.y;
            const dist = Math.hypot(dx, dy);
            const extra = player.instaShieldTimer > 0 ? 10 : 0;
            if (dist < 32 + player.widthRadius + extra) {
              if (player.isAttacking && b.hurtTimer === 0) {
                b.hp--;
                b.hurtTimer = 34;
                player.gliding = false;
                player.glideSliding = false;
                player.xsp = (dx < 0 ? -1 : 1) * 3.8;
                player.ysp = dy < 10 ? -5.8 : 4.2;
                player.grounded = false;
                this.events.push('boss_hit');

                if (b.hp <= 0) {
                  b.state = 'dying';
                  b.defeatTimer = 96;
                  state.score += 1000;
                  this.spawnExplosion(b.x, b.y, '1000');
                  this.events.push('boss_explode');
                }
              } else if (!player.isAttacking && b.hurtTimer === 0) {
                this.damagePlayer(player, b.x, state, false);
              }
            }
          }
        } else {
          // GIGANORBI MK.II (Emerald Coast Act 2) — now with true Phase 2 Overdrive!
          const enraged = b.hp <= Math.ceil(b.maxHp / 2);
          b.enraged = enraged;
          const speedMult = (b.maxHp >= 8 ? 1.25 : 1.0) * (enraged ? 1.28 : 1.0);
          b.phase += 0.03 * speedMult;
          b.spikeOrbitAngle += 0.055 * speedMult;
          b.attackTimer++;

          const targetX = b.homeX + Math.sin(b.phase) * 116;
          let targetY = b.homeY + Math.sin(b.phase * 2) * 26;
          const attackInterval = enraged ? 86 : 110;
          if (b.diveTimer > 0) {
            b.diveTimer--;
            targetY = b.homeY + (enraged ? 58 : 52);
          } else if (b.attackTimer >= attackInterval) {
            b.attackTimer = 0;
            b.diveTimer = enraged ? 48 : 54;
            const dir = player.x < b.x ? -1 : 1;
            this.projectiles.push({
              x: b.x,
              y: b.y + 18,
              vx: dir * (enraged ? 2.8 : 2.4),
              vy: 1.8,
              life: 160,
              fireball: true,
            });
            if (b.maxHp >= 8) {
              this.projectiles.push({
                x: b.x,
                y: b.y + 18,
                vx: -dir * (enraged ? 2.4 : 2.0),
                vy: 2.1,
                life: 160,
                fireball: true,
              });
            }
            if (enraged) {
              // Phase 2 center downward burst completing a 3-way fireball fan!
              this.projectiles.push({
                x: b.x,
                y: b.y + 20,
                vx: 0,
                vy: 2.4,
                life: 160,
                fireball: true,
              });
            }
            this.events.push('projectile');
          }

          b.x += (targetX - b.x) * 0.08;
          b.y += (targetY - b.y) * 0.08;

          const orbitR = enraged ? 46 + Math.sin(b.phase * 4) * 8 : 46;
          if (!player.dead) {
            for (let i = 0; i < b.spikeCount; i++) {
              const ang = b.spikeOrbitAngle + (i * Math.PI * 2) / b.spikeCount;
              const depth = Math.sin(ang);
              if (depth > 0.2) {
                const sx = b.x + Math.cos(ang) * orbitR;
                const sy = b.y + depth * 18;
                if (
                  Math.abs(player.x - sx) < player.widthRadius + 12 &&
                  Math.abs(player.y - sy) < player.heightRadius + 12 &&
                  player.instaShieldTimer === 0
                ) {
                  this.damagePlayer(player, sx, state, true);
                }
              }
            }

            const dx = player.x - b.x;
            const dy = player.y - b.y;
            const dist = Math.hypot(dx, dy);
            const extra = player.instaShieldTimer > 0 ? 10 : 0;
            if (dist < 30 + player.widthRadius + extra) {
              if (player.isAttacking && b.hurtTimer === 0) {
                b.hp--;
                b.hurtTimer = 34;
                player.gliding = false;
                player.glideSliding = false;
                player.xsp = (dx < 0 ? -1 : 1) * 3.6;
                player.ysp = dy < 10 ? -5.6 : 4.2;
                player.grounded = false;
                this.events.push('boss_hit');

                if (b.hp <= 0) {
                  b.state = 'dying';
                  b.defeatTimer = 96;
                  state.score += 1000;
                  this.spawnExplosion(b.x, b.y, '1000');
                  this.events.push('boss_explode');
                }
              } else if (!player.isAttacking && b.hurtTimer === 0) {
                this.damagePlayer(player, b.x, state, false);
              }
            }
          }
        }
      } else if (b.state === 'dying') {
        if (player.x < b.arenaMinX + 12) {
          player.x = b.arenaMinX + 12;
          if (player.xsp < 0) player.xsp = 0;
          if (player.gsp < 0) player.gsp = 0;
        }
        if (player.x > b.arenaMaxX - 12) {
          player.x = b.arenaMaxX - 12;
          if (player.xsp > 0) player.xsp = 0;
          if (player.gsp > 0) player.gsp = 0;
        }
        b.defeatTimer--;
        b.y += 0.35;
        if (b.defeatTimer % 10 === 0) {
          this.spawnExplosion(
            b.x + (Math.random() - 0.5) * 56,
            b.y + (Math.random() - 0.5) * 48
          );
          this.events.push('boss_explode');
        }
        if (b.defeatTimer <= 0) {
          b.state = 'defeated';
          this.spawnExplosion(b.x, b.y);
          for (let i = 0; i < 4; i++) this.spawnCritter(b.x, b.y);
          this.events.push('boss_defeated');

          if (b.dropSignpostOnDefeat && this.signpost) {
            this.signpost.hidden = false;
            this.signpost.falling = true;
            this.signpost.x = Math.max(b.arenaMinX + 80, Math.min(b.arenaMaxX - 80, b.homeX + 40));
            this.signpost.y = b.homeY - 140;
            this.signpost.vy = 1.5;
            this.signpost.spinTimer = 110;
          }
        }
      }
    }

    // 6e. End-of-Act-2 Animal Capsule
    if (this.capsule) {
      const cap = this.capsule;
      if (cap.opened) {
        cap.openTimer++;
      } else if (!player.dead) {
        const cx = cap.x;
        const capTopY = cap.y - 64;
        const btnTopY = capTopY - 12;
        const dx = player.x - cx;
        const dy = player.y - (cap.y - 32);
        // The capsule button stays locked while the boss fight is in progress (editor levels may place it inside the arena;
        // the arena trigger line always comes before it, so the boss is awake by the time the player reaches it).
        const bossPending =
          this.boss !== null &&
          (this.boss.state === 'intro' || this.boss.state === 'active' || this.boss.state === 'dying') &&
          cx >= this.boss.arenaMinX &&
          cx <= this.boss.arenaMaxX;

        if (
          !bossPending &&
          Math.abs(dx) < 22 &&
          player.y + player.heightRadius >= btnTopY - 4 &&
          player.y + player.heightRadius <= capTopY + 14 &&
          player.ysp >= 0
        ) {
          cap.opened = true;
          cap.openTimer = 1;
          player.ysp = -5.5;
          this.spawnExplosion(cx, capTopY + 12, '1000');
          state.score += 1000;
          state.actClear = true;
          for (let i = 0; i < 12; i++) {
            this.spawnCritter(cx + (Math.random() - 0.5) * 40, cap.y - 36 - Math.random() * 20);
          }
          this.events.push('boss_explode');
          this.events.push('act_clear');
        } else if (this.isStandingOnSolidTop(player, cx, capTopY, 32)) {
          player.landOnSolidObject(capTopY);
        } else if (Math.abs(dx) < 32 + player.widthRadius && Math.abs(dy) < 32 + player.heightRadius) {
          if (dx < 0) {
            player.x = cx - 32 - player.widthRadius;
            if (player.gsp > 0) player.gsp = 0;
            if (player.xsp > 0) player.xsp = 0;
          } else {
            player.x = cx + 32 + player.widthRadius;
            if (player.gsp < 0) player.gsp = 0;
            if (player.xsp < 0) player.xsp = 0;
          }
        }
      }
    }

    // 7. Goal Signpost
    if (this.signpost && !this.signpost.hidden) {
      const sg = this.signpost;
      if (sg.falling) {
        sg.vy = (sg.vy ?? 0) + 0.16;
        sg.y += sg.vy;
        const floorY = sg.groundY ?? 26 * 16;
        if (sg.y >= floorY) {
          sg.y = floorY;
          sg.falling = false;
          sg.triggered = true;
          sg.spinTimer = 90;
          state.actClear = true;
          this.events.push('act_clear');
        }
      } else if (!sg.triggered && !player.dead) {
        if (player.x >= sg.x) {
          sg.triggered = true;
          sg.spinTimer = 110;
          state.actClear = true;
          this.events.push('act_clear');
        }
      } else if (sg.spinTimer > 0) {
        sg.spinTimer--;
        if (sg.spinTimer % 8 === 0) {
          this.spawnRingSparkle(
            sg.x + (Math.random() - 0.5) * 44,
            sg.y - 32 + (Math.random() - 0.5) * 32
          );
        }
      }
    }

    // 8. Deterministic Skid Dust (every 5 frames instead of jittery Math.random!)
    if (player.skidding) {
      this.skidDustTick++;
      if (this.skidDustTick % 5 === 1) {
        this.particles.push({
          x: player.x,
          y: player.y + player.heightRadius - 4,
          vx: -player.facing * 0.4,
          vy: -0.3,
          life: 16,
          maxLife: 16,
          color: '#e8f0ff',
          size: 16,
          kind: 'sprite',
          sprite: 'spr_skid_dust',
          frameDelay: 4,
        });
      }
    } else {
      this.skidDustTick = 0;
    }

    // 9. Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.gravity) p.vy += p.gravity;
      if (p.kind === 'card' && p.life < 22) {
        p.vy = 0;
      }
      p.life--;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  private applyMonitorReward(
    kind: MonitorKind,
    player: Player,
    state: { rings: number; score: number; lives?: number; nextLifeRings?: number }
  ): void {
    if (kind === 'ring') {
      state.rings += 10;
      state.score += 100;
      this.events.push('ring');
      const threshold = state.nextLifeRings ?? 100;
      if (state.rings >= threshold) {
        if (state.lives !== undefined) state.lives++;
        state.nextLifeRings = threshold + 100;
        this.events.push('extra_life');
      }
    } else if (kind === 'shoes') {
      player.speedShoesTimer = PHYS.SPEED_SHOES_FRAMES;
    } else if (kind === 'invincibility') {
      player.invincibilityTimer = PHYS.INVINCIBILITY_FRAMES;
    } else {
      player.shield = kind as ShieldType;
      if (kind === 'flame') this.events.push('shield_flame');
      else if (kind === 'bubble') this.events.push('shield_bubble');
      else if (kind === 'lightning') this.events.push('shield_lightning');
    }
  }

  /**
   * EGGMOBILE VULCAN (Volcano Foundry Act 2): hovers over the arena, locks onto the hero (glowing
   * hammer + floor marker), slams its forge hammer into the floor sending two shockwave fireballs
   * along the ground, then stays wedged low for a moment: the best time to hit the hull.
   * Phase 2 (≤ 50% HP): shorter aim, faster waves and two ceiling rocks shaken loose by each slam.
   */
  private updateVulcan(b: BossObj, player: Player, state: { rings: number; score: number }): void {
    const enraged = b.hp <= Math.ceil(b.maxHp / 2);
    b.enraged = enraged;
    const floorY = b.homeY + 112;
    const slamY = floorY - VULCAN_HEAD_BOTTOM;
    const minX = b.arenaMinX + 40;
    const maxX = b.arenaMaxX - 40;
    const hState = b.hammerState ?? 'patrol';
    const prevBx = b.x;

    if (hState === 'patrol') {
      b.phase += 0.024 * (enraged ? 1.4 : 1);
      const targetX = b.homeX + Math.sin(b.phase) * 116;
      const targetY = b.homeY + Math.sin(b.phase * 2) * 8;
      b.x += (targetX - b.x) * 0.07;
      b.y += (targetY - b.y) * 0.08;
      b.attackTimer++;
      if (b.attackTimer >= (enraged ? 64 : 96) && !player.dead) {
        b.attackTimer = 0;
        b.hammerState = 'aim';
        b.hammerTimer = enraged ? VULCAN_AIM_FRAMES_ENRAGED : VULCAN_AIM_FRAMES;
        b.hammerX = Math.max(minX, Math.min(maxX, player.x));
      }
    } else if (hState === 'aim') {
      // Telegraph: glide over the marked spot and lift slightly while the hammer glows
      b.hammerTimer = (b.hammerTimer ?? 1) - 1;
      const aimX = b.hammerX ?? b.x;
      b.x += (aimX - b.x) * 0.16;
      b.y += (b.homeY - 8 - b.y) * 0.12;
      if (b.hammerTimer <= 0) {
        b.x = aimX;
        b.hammerState = 'slam';
        b.hammerTimer = 0;
      }
    } else if (hState === 'slam') {
      b.hammerTimer = (b.hammerTimer ?? 0) + 1;
      b.y = Math.min(slamY, b.y + Math.min(10, 2 + b.hammerTimer * 1.1));
      // The falling hammer head crushes whoever is under it
      if (!player.dead && player.instaShieldTimer === 0) {
        const headTop = b.y + VULCAN_HEAD_TOP;
        const headBottom = b.y + VULCAN_HEAD_BOTTOM;
        if (
          Math.abs(player.x - b.x) < VULCAN_HEAD_W / 2 + player.widthRadius - 2 &&
          player.y + player.heightRadius > headTop &&
          player.y - player.heightRadius < headBottom
        ) {
          this.damagePlayer(player, b.x, state, true);
        }
      }
      if (b.y >= slamY) {
        b.y = slamY;
        b.hammerState = 'stuck';
        b.hammerTimer = enraged ? 44 : 64;
        const waveSpd = enraged ? 3.0 : 2.3;
        for (const dir of [-1, 1]) {
          this.projectiles.push({
            x: b.x + dir * (VULCAN_HEAD_W / 2 + 4),
            y: floorY - 8,
            vx: dir * waveSpd,
            vy: -2.0,
            gravity: 0.14,
            life: 120,
            fireball: true,
            bounceFloor: true,
          });
        }
        if (enraged) {
          for (const dir of [-1, 1]) {
            const rx = Math.max(b.arenaMinX + 24, Math.min(b.arenaMaxX - 24, player.x + dir * 84));
            const ry = b.homeY - 84;
            this.projectiles.push({
              x: rx,
              y: ry,
              vx: 0,
              vy: 0.1,
              gravity: 0.11,
              life: 190,
              debris: true,
            });
            // Visible ceiling dust telegraph right where each rock detaches!
            for (let k = 0; k < 4; k++) {
              this.particles.push({
                x: rx + (k - 1.5) * 6,
                y: ry + 8,
                vx: (k - 1.5) * 0.4,
                vy: 0.6 + (k % 2) * 0.4,
                gravity: 0.04,
                life: 24,
                color: k % 2 === 0 ? '#ffd860' : '#d0b0a0',
                size: 3,
                kind: 'dot',
              });
            }
          }
        }
        for (let i = 0; i < 6; i++) {
          this.particles.push({
            x: b.x + (i - 2.5) * 8,
            y: floorY - 3,
            vx: (i - 2.5) * 0.7,
            vy: -1.2 - (i % 2) * 0.6,
            gravity: 0.1,
            life: 22,
            color: i % 2 === 0 ? '#c8c0b8' : '#ffb030',
            size: 3,
            kind: 'dot',
          });
        }
        this.events.push('boss_slam');
      }
    } else if (hState === 'stuck') {
      b.hammerTimer = (b.hammerTimer ?? 1) - 1;
      if (b.hammerTimer <= 0) b.hammerState = 'rise';
    } else {
      b.y += (b.homeY - b.y) * 0.09;
      if (Math.abs(b.y - b.homeY) < 2) {
        b.y = b.homeY;
        b.hammerState = 'patrol';
        b.attackTimer = 0;
        // Resume the patrol sweep from where the slam left the hull (no sudden swoop)
        b.phase = Math.asin(Math.max(-1, Math.min(1, (b.x - b.homeX) / 116)));
      }
    }

    if (Math.abs(b.x - prevBx) > 0.15) b.facing = b.x > prevBx ? 1 : -1;

    if (player.dead) return;
    const dx = player.x - b.x;
    const dy = player.y - b.y;
    const extra = player.instaShieldTimer > 0 ? 10 : 0;
    if (
      Math.abs(dx) < VULCAN_HULL_HALF_W + player.widthRadius + extra &&
      Math.abs(dy) < VULCAN_HULL_HALF_H + player.heightRadius + extra
    ) {
      if (player.isAttacking && b.hurtTimer === 0) {
        b.hp--;
        b.hurtTimer = 34;
        player.gliding = false;
        player.glideSliding = false;
        player.xsp = (dx < 0 ? -1 : 1) * 3.8;
        player.ysp = dy < 10 ? -5.8 : 4.2;
        player.grounded = false;
        this.events.push('boss_hit');
        if (b.hp <= 0) {
          b.state = 'dying';
          b.defeatTimer = 96;
          state.score += 1000;
          this.spawnExplosion(b.x, b.y, '1000');
          this.events.push('boss_explode');
        }
      } else if (!player.isAttacking && b.hurtTimer === 0) {
        this.damagePlayer(player, b.x, state, false);
      }
    }
  }

  private updatePluginGimmicks(player: Player, terrain: TerrainMap, sidekick?: Player): void {
    const actors = sidekick ? [player, sidekick] : [player];
    for (const g of this.pluginGimmicks) {
      const plugin = getGimmickPlugin(g.kind);
      const inst = plugin ? ensurePluginGimmick(g) : null;
      if (!plugin || !inst || disabledGimmicks.has(inst)) continue;
      try {
        plugin.step(inst, {
          player,
          terrain,
          tick: this.pluginTick,
          sidekick,
          playSound: (sound) => {
            if ((PLUGIN_SOUNDS as readonly string[]).includes(sound)) this.events.push(sound);
          },
        });
      } catch (err) {
        reportPluginFailure(`gimmick:${g.kind}`, err);
        disabledGimmicks.add(inst);
        continue;
      }
      // Piattaforme dei plugin: stessa regola delle piattaforme mobili del gioco.
      const solid = inst.solid;
      let carrying = 0;
      if (solid && Number.isFinite(solid.topY) && Number.isFinite(solid.halfW) && solid.halfW > 0) {
        // Limiti di sicurezza: un piano largo al massimo 512 px, che si sposta al massimo di 32 px per frame.
        const halfW = Math.min(256, solid.halfW);
        const dx = Number.isFinite(solid.dx) ? Math.max(-32, Math.min(32, solid.dx as number)) : 0;
        const dy = Number.isFinite(solid.dy) ? Math.max(-32, Math.min(32, solid.dy as number)) : 0;
        // Lo spostamento vale per questo frame soltanto: un plugin che non lo riscrive non trascina nessuno.
        solid.dx = 0;
        solid.dy = 0;
        for (const a of actors) {
          // Chi stava sopra prima che il piano si muovesse: si controlla sulla posizione vecchia.
          if (!this.isStandingOnSolidTop(a, inst.x - dx, solid.topY - dy, halfW, Math.max(0, dy))) continue;
          carrying++;
          // Fermo e già appoggiato al terreno alla stessa altezza (piano a filo del pavimento): non serve agganciarlo.
          if (dx === 0 && dy === 0 && a.grounded && !a.standingOnObject && Math.abs(a.y + a.heightRadius - solid.topY) < 0.5) continue;
          a.x += dx;
          a.landOnSolidObject(solid.topY);
        }
      }
      inst.carrying = carrying;
    }
  }

  private updatePluginBadniks(
    player: Player,
    terrain: TerrainMap,
    state: { score: number; rings: number },
    sidekick?: Player
  ): void {
    for (const b of this.pluginBadniks) {
      const plugin = getBadnikPlugin(b.kind);
      const e = plugin ? ensurePluginBadnik(b) : null;
      if (!plugin || !e || !e.alive) continue;
      try {
        plugin.step(e, {
          player,
          terrain,
          tick: this.pluginTick,
          damagePlayer: (sourceX, isSpike = false) => this.damagePlayer(player, sourceX, state, isSpike),
          awardScore: (points, x, y) => this.awardPluginScore(state, points, x, y),
          spawnProjectile: (p) => this.spawnPluginProjectile(p),
        });
      } catch (err) {
        reportPluginFailure(`badnik:${b.kind}`, err);
        e.alive = false;
        continue;
      }
      if (!e.alive || player.dead || !Number.isFinite(e.x) || !Number.isFinite(e.y)) continue;
      // Sepolto o nascosto: in questo momento non si tocca.
      if (e.intangible) continue;

      // Stesse regole dei badnik classici: chi arriva in attacco vince, gli altri si fanno male.
      // Un badnik corazzato (punte fuori, metallo rovente) ferisce anche chi attacca, salvo invincibilità e Super.
      const r = Math.max(4, plugin.hitboxRadius);
      const armored = e.armored === true;
      if (!armored && sidekick && sidekick.isAttacking && Math.abs(sidekick.x - e.x) < r + 7 && Math.abs(sidekick.y - e.y) < r + 7) {
        this.defeatPluginBadnik(e, state, 100);
        continue;
      }
      const extra = player.instaShieldTimer > 0 ? 12 : 0;
      const dx = Math.abs(player.x - e.x);
      const dy = Math.abs(player.y - e.y);
      // Il raggio in più dell'insta-shield allunga solo l'attacco: ci si fa male solo a contatto.
      const touching = dx < player.widthRadius + r && dy < player.heightRadius + r;
      if (dx < player.widthRadius + r + extra && dy < player.heightRadius + r + extra) {
        const tailsPropellerHit = player.character === 'tails' && player.flying && e.y < player.y + 4;
        const unstoppable = player.isSuper || player.invincibilityTimer > 0;
        if (armored && !unstoppable) {
          if (touching) this.damagePlayer(player, e.x, state, false);
        } else if (player.isAttacking || tailsPropellerHit || (armored && unstoppable)) {
          const pts = COMBO_SCORES[Math.min(COMBO_SCORES.length - 1, player.comboCount)];
          player.comboCount++;
          if (!player.grounded && !player.gliding && !player.flying && player.ysp > 0) {
            player.ysp = -Math.max(4.5, Math.abs(player.ysp));
          }
          this.defeatPluginBadnik(e, state, pts);
        } else if (touching) {
          this.damagePlayer(player, e.x, state, false);
        }
      }
    }
  }

  private defeatPluginBadnik(e: BadnikInstance, state: { score: number }, points: number): void {
    e.alive = false;
    state.score += points;
    this.spawnExplosion(e.x, e.y, points.toString());
    this.spawnCritter(e.x, e.y);
    this.events.push('explosion');
  }

  private awardPluginScore(state: { score: number }, points: number, x: number, y: number): void {
    if (!Number.isFinite(points) || points <= 0) return;
    const pts = Math.min(100000, Math.round(points));
    state.score += pts;
    this.particles.push({ x: x - 8, y: y - 10, vx: 0, vy: -0.65, life: 48, color: '#ffffff', size: 8, kind: 'score', text: String(pts) });
  }

  /** Colpo di un badnik plugin; numeri non validi o troppi colpi a schermo vengono ignorati. */
  private spawnPluginProjectile(p: PluginProjectile): void {
    if (this.projectiles.length >= 200) return;
    if (![p.x, p.y, p.vx, p.vy].every(Number.isFinite)) return;
    const life = Number.isFinite(p.life) ? Math.max(1, Math.min(600, Math.round(p.life!))) : 120;
    this.projectiles.push({
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      gravity: Number.isFinite(p.gravity) ? p.gravity : undefined,
      life,
      radius: Number.isFinite(p.radius) ? Math.max(2, Math.min(32, p.radius!)) : undefined,
      skin: typeof p.skin === 'string' && (PLUGIN_PROJECTILE_SKINS as readonly string[]).includes(p.skin) ? p.skin : undefined,
      popOnFloor: p.breakOnFloor === true ? true : undefined,
    });
    this.events.push('projectile');
  }

  /** Sbuffo di un colpo dei plugin che tocca terra. */
  private popPluginProjectile(x: number, floorY: number, skin: ProjectileSkin | undefined): void {
    const color = skin === 'glyph' ? '#7ff6ff' : skin === 'shard' ? '#cfeeff' : skin === 'laser' ? '#ff4fd8' : '#ffe14a';
    for (let i = 0; i < 4; i++) {
      this.particles.push({
        x: x + (i - 1.5) * 2,
        y: floorY - 2,
        vx: (i - 1.5) * 0.5,
        vy: -1 - (i % 2) * 0.4,
        gravity: 0.12,
        life: 14,
        color,
        size: 2,
        kind: 'dot',
      });
    }
  }

  damagePlayer(
    player: Player,
    sourceX: number,
    state: { rings: number },
    isSpike: boolean
  ): void {
    if (player.dead || player.isSuper || player.invulnTimer > 0 || player.invincibilityTimer > 0 || player.hurt) return;

    if (player.shield === 'none' && state.rings === 0) {
      player.die();
      return;
    }

    if (!player.applyHurt(sourceX)) return;
    if (player.shield !== 'none') {
      player.shield = 'none';
      this.events.push(isSpike ? 'hurt_spikes' : 'hurt');
    } else if (state.rings > 0) {
      this.scatterRings(player.x, player.y, state.rings);
      state.rings = 0;
      this.events.push('ring_scatter');
    }
  }
}
