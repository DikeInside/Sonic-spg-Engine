/**
 * Tipi degli oggetti di un livello (anelli, molle, nemici, boss, gimmick…), con le loro costanti
 * e le funzioni pure che li descrivono. La logica che li fa vivere è in objects.ts, che riesporta
 * tutto questo modulo: chi importa da "./objects" continua a funzionare.
 */
import { TILE } from '../engine/tiles';
import type { BiomeId } from './biome';
import type { BadnikInstance, GimmickInstance } from './plugins';
import type { ZoneBossKind } from './zoneBosses';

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

/** Dove spinge una molla. */
export type SpringDir = 'up' | 'right' | 'up_right' | 'left' | 'up_left';

export interface SpringObj {
  x: number;
  y: number;
  dir: SpringDir;
  color: 'red' | 'yellow';
  animTimer: number;
}

export interface DashPadObj {
  x: number;
  y: number;
  dir: 1 | -1;
  cooldown: number;
  /** La stessa pausa per Tails del secondo giocatore: uno non toglie la spinta all'altro. */
  cooldown2?: number;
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

/** Anelli che servono, passando dal segnapunti, perché sopra compaia il portale del bonus. */
export const BONUS_PORTAL_RINGS = 50;
/**
 * Altezza del centro del portale sopra la base del segnapunti: in cima al salto di chi salta accanto al palo (Sonic e
 * Tails arrivano a 110 px, Knuckles a 96), sopra la parabola di chi ci passa correndo e saltando per caso.
 */
export const BONUS_PORTAL_RISE = 104;
/** Raggio del portale. */
export const BONUS_PORTAL_RADIUS = 24;
/** Fotogrammi in cui il portale resta aperto. */
export const BONUS_PORTAL_FRAMES = 420;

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

/**
 * Disegno della piattaforma che crolla: `floor` la piastrella di serie, `cliff` la roccia della Zona (mensola della
 * scogliera, crolla tutta insieme), `planks` un ponte di assi su due funi che cede un'asse alla volta, sotto i piedi.
 */
export type LedgeStyle = 'floor' | 'cliff' | 'planks';
export const LEDGE_STYLES: readonly LedgeStyle[] = ['floor', 'cliff', 'planks'];
/** Fotogrammi fra il primo passo e il crollo, e fra il crollo e il ritorno (5 secondi). */
export const LEDGE_SHAKE_FRAMES = 26;
export const LEDGE_RESPAWN_FRAMES = 300;
/** Larghezza di un'asse del ponte. */
export const PLANK_WIDTH = 16;
/** Larghezza massima nell'editor (40 tile). */
export const LEDGE_MAX_WIDTH = 640;

export type CrumbleState = 'intact' | 'shaking' | 'collapsed';

/** Un'asse del ponte: crolla e torna per conto suo. */
export interface LedgePlank {
  state: CrumbleState;
  timer: number;
  respawnTimer: number;
}

export interface CollapsingLedgeObj {
  x: number; // center X
  y: number; // top surface Y
  width: number; // default 64
  style: LedgeStyle;
  state: CrumbleState;
  timer: number;
  respawnTimer: number;
  /** Solo per `planks`: un'asse ogni 16 px, da sinistra. */
  planks: LedgePlank[];
}

/** Quanto scende il disegno sotto il piano, per aspetto: l'editor lo prende e lo cancella su tutta l'altezza. */
export const LEDGE_ART_DEPTH: Readonly<Record<LedgeStyle, number>> = { floor: 31, cliff: 34, planks: 6 };

/** Lo stile letto da un file: quello che non si conosce è la piastrella di serie. */
export function ledgeStyle(v: unknown): LedgeStyle {
  return typeof v === 'string' && (LEDGE_STYLES as readonly string[]).includes(v) ? (v as LedgeStyle) : 'floor';
}

/**
 * Larghezze ammesse per aspetto: la piastrella di serie è disegnata larga 64 px e resta fra 32 e 128 come prima;
 * roccia e assi vanno da un'asse a 40 tile.
 */
export function ledgeWidthRange(style: LedgeStyle): readonly [number, number] {
  return style === 'floor' ? [32, 128] : [PLANK_WIDTH, LEDGE_MAX_WIDTH];
}

/**
 * Rifà le assi dopo un cambio di larghezza o di stile (le assi nuove sono intere). Roccia e assi non superano
 * `LEDGE_MAX_WIDTH`, anche se il file dice altro: un ponte resta di al più 40 assi. La piastrella di serie tiene la
 * larghezza del file, come prima.
 */
export function rebuildLedgePlanks(cl: CollapsingLedgeObj): void {
  if (cl.style !== 'floor') cl.width = Math.min(cl.width, LEDGE_MAX_WIDTH);
  if (cl.style !== 'planks') {
    cl.planks = [];
    return;
  }
  cl.width = Math.max(PLANK_WIDTH, Math.round(cl.width / PLANK_WIDTH) * PLANK_WIDTH);
  cl.planks = Array.from({ length: cl.width / PLANK_WIDTH }, () => ({ state: 'intact' as const, timer: 0, respawnTimer: 0 }));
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

/**
 * Mimetismo del Newtron. Lontano dall'eroe è quasi trasparente (`NEWTRON_CLOAK_MIN`); quando l'eroe arriva a una
 * schermata di distanza compare in pochi fotogrammi e resta pieno finché l'eroe gli sta vicino, anche fra un colpo e
 * l'altro; quando l'eroe se ne va torna piano trasparente. Non spara mai se non è pieno.
 */
export const NEWTRON_CLOAK_MIN = 0.35;
/** Distanza dall'eroe, in orizzontale e in verticale, entro cui il Newtron compare: poco più di mezza schermata. */
export const NEWTRON_SHOW_RANGE_X = 240;
export const NEWTRON_SHOW_RANGE_Y = 240;
/** Quanto cambia l'opacità a ogni fotogramma: compare in 7 fotogrammi, sparisce in poco più di mezzo secondo. */
export const NEWTRON_FADE_IN = 0.1;
export const NEWTRON_FADE_OUT = 0.02;

/** Opacità con cui si disegna un Newtron: il suo mimetismo, fra `NEWTRON_CLOAK_MIN` e 1. */
export function newtronAlpha(e: { cloakAlpha?: number }): number {
  const a = e.cloakAlpha ?? NEWTRON_CLOAK_MIN;
  return Number.isFinite(a) ? Math.min(1, Math.max(NEWTRON_CLOAK_MIN, a)) : 1;
}

/** I nemici classici del gioco (quelli dei plugin sono `PluginBadnikObj`). */
export const BADNIK_KINDS = ['motobug', 'buzzbomber', 'chopper', 'crabmeat', 'coconuts', 'newtron', 'sol', 'masher'] as const;
export type BadnikKind = (typeof BADNIK_KINDS)[number];

export interface EnemyObj {
  x: number;
  y: number;
  startX: number;
  startY: number;
  vx: number;
  vy?: number;
  patrolRange: number;
  kind: BadnikKind;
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
  /** Fermato dall'eroe e rimbalzato via: va dritto, attraversa il terreno e non ferisce più. */
  deflected?: boolean;
}

/** Velocità di un colpo fermato che rimbalza via dall'eroe (8 px per frame, come in S3K), e quanto dura. */
export const DEFLECT_SPEED = 8;
export const DEFLECT_FRAMES = 60;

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

/**
 * Confine della camera per una zona del livello (Milestone 8, punto 12): finché l'eroe è dentro il rettangolo,
 * l'inquadratura non ne esce. In pixel del mondo; almeno una schermata.
 */
export interface CameraZoneObj {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Misure minime di un confine della camera: una schermata (424×240). */
export const CAMERA_ZONE_MIN_W = 424;
export const CAMERA_ZONE_MIN_H = 240;
/** Lato della maniglia in alto a sinistra con cui l'editor lo prende. */
export const CAMERA_ZONE_HANDLE = 24;

/**
 * Parete di fondo (Milestone 7): la roccia della Zona, più scura, dietro il terreno e senza collisione. Regge le
 * piattaforme, riempie le gallerie e fa da pilastro, così il livello non sembra appeso al cielo. In pixel del mondo,
 * allineata alle tile (la trama combacia con quella del terreno).
 */
export interface BackWallObj {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Lato della maniglia in alto a sinistra con cui l'editor prende e cancella una parete di fondo. */
export const BACK_WALL_HANDLE = 16;

/**
 * Quante righe di tile scende una parete di fondo larga `wTiles` posata in (`tx`, `ty`): attraversa il terreno pieno
 * da cui parte (una mensola), poi scende nel vuoto fino al terreno sotto ogni colonna, la più profonda. Almeno una riga;
 * senza terreno sotto arriva al fondo del livello.
 */
export function backWallRowsToGround(
  terrain: { width: number; height: number; solid: ArrayLike<number> },
  tx: number,
  ty: number,
  wTiles: number
): number {
  const solidAt = (x: number, y: number) => terrain.solid[y * terrain.width + x] !== TILE.EMPTY;
  let deepest = ty + 1;
  for (let x = Math.max(0, tx); x < Math.min(terrain.width, tx + wTiles); x++) {
    let y = Math.max(0, ty);
    while (y < terrain.height && solidAt(x, y)) y++;
    while (y < terrain.height && !solidAt(x, y)) y++;
    deepest = Math.max(deepest, y);
  }
  return deepest - ty;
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
  /** Velocità orizzontale del cartello che cade, data dai colpi. */
  vx?: number;
  /** Limiti orizzontali del cartello che cade: l'arena del boss, dove rimbalza. */
  minX?: number;
  maxX?: number;
  /** Colpi presi mentre cadeva. */
  hits?: number;
  /** Fotogrammi prima che un altro colpo lo faccia saltare di nuovo. */
  hitCooldown?: number;
}

/** Il cartello che cade dopo il boss: gravità, salto quando lo si colpisce in volo, punti per colpo. */
export const SIGNPOST_FALL_GRAVITY = 0.16;
export const SIGNPOST_HIT_BOUNCE = -4.5;
export const SIGNPOST_HIT_COOLDOWN = 14;
export const SIGNPOST_HIT_SCORE = 100;
/** Colpi che valgono punti; dopo si può continuare a farlo saltare, ma senza punti. */
export const SIGNPOST_SCORED_HITS = 10;
/** Altezza del centro del cartello sopra la sua base (lo sprite, 48 px, sta tutto sopra la base). */
export const SIGNPOST_PANEL_RISE = 30;
/** Velocità orizzontale massima del cartello colpito. */
export const SIGNPOST_MAX_VX = 2.5;

export interface SceneryProp {
  x: number;
  y: number;
  kind: SceneryKind;
}

/** Decori del primo editor, ancora disponibili anche nelle zone senza una famiglia dedicata. */
export const CLASSIC_SCENERY = [
  'ice_crystal', 'pine_snow', 'jungle_fern', 'jungle_totem', 'cactus', 'obelisk', 'neon_sign', 'neon_lamp', 'fortress_pylon', 'fortress_antenna',
  'harbor_sail',
] as const;

/** Un punto di riferimento e un segnale di percorso per ogni bioma, entrambi senza collisione. */
export const CAMPAIGN_SCENERY = {
  emerald: ['coast_beacon', 'wind_sock'],
  ruins: ['tide_arch', 'tide_dial'],
  foundry: ['crucible', 'steam_gauge'],
  ice: ['ice_spire', 'aurora_lamp'],
  jungle: ['canopy_drum', 'glow_bloom'],
  desert: ['sun_gate', 'sand_clock'],
  neon: ['radio_tower', 'neon_arrow'],
  fortress: ['orbital_dish', 'docking_lights'],
} as const satisfies Record<BiomeId, readonly [string, string]>;
/** I due decori della grotta sono facoltativi e chiudono la palette di Emerald Coast. */
export const TIDE_SCENERY = ['tide_shell', 'tide_coral'] as const;
export type CampaignSceneryKind = (typeof CAMPAIGN_SCENERY)[BiomeId][number] | (typeof TIDE_SCENERY)[number];
export const ZONE_SCENERY_KINDS = [...CLASSIC_SCENERY, ...Object.values(CAMPAIGN_SCENERY).flat(), ...TIDE_SCENERY] as const;
export type ZoneSceneryKind = (typeof ZONE_SCENERY_KINDS)[number];

/** Tutte le scenografie del gioco. */
export const SCENERY_KINDS = [
  'sunflower_ghz', 'purple_flower', 'palm', 'waterfall', 'ruins_pillar', 'lavafall', 'foundry_stack', ...ZONE_SCENERY_KINDS,
] as const;
export type SceneryKind = (typeof SCENERY_KINDS)[number];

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
  | 'boss_slam'
  | 'signpost_hit';

/** Punteggio, anelli e vite che gli oggetti possono cambiare durante `LevelObjects.update`. */
export interface ObjectUpdateState {
  score: number;
  rings: number;
  lives?: number;
  nextLifeRings?: number;
  respawnX: number;
  respawnY: number;
  actClear: boolean;
}
