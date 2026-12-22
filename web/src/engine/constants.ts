// Exact Sonic 3 & Knuckles / Mega Drive physics constants (60 Hz fixed step)
// Source: Sonic Physics Guide (SPG)

export const SCREEN_WIDTH = 424;   // 16:9 Genesis widescreen (same as Sonic 3 A.I.R. & Sonic Mania)
export const SCREEN_HEIGHT = 240;
export const TILE_SIZE = 16;
/**
 * Di quanto si sposta la camera guardando in alto e accucciandosi (dopo `PHYS.LOOK_DELAY_FRAMES`, 2 px per frame, e
 * torna indietro alla stessa velocità): 104 e 88 px come nella pagina «Camera» della Sonic Physics Guide (prima 88 e
 * 72). Gli stessi valori, con il ritardo di 120 frame, sono in Orbinaut Framework (`scr_player_camera.gml`).
 */
export const CAMERA_LOOK_UP = 104;
export const CAMERA_LOOK_DOWN = 88;
/**
 * Altezza dell'eroe nell'inquadratura, dall'alto: 16 px sopra il centro dello schermo. Sui 224 px del Mega Drive fa
 * i 96 px della SPG; con i nostri 240 fa 104 (Orbinaut Framework fa lo stesso conto). Prima era il 44% dell'altezza.
 */
export const CAMERA_FOCAL_Y = SCREEN_HEIGHT / 2 - 16;

export const FIXED_DT = 1 / 60;

/**
 * Gli oggetti che camminano sul terreno (Motobug, Crabmeat) seguono il pavimento solo se il sensore lo trova fra −13 e
 * 13 px dai piedi (SPG, «Solid Tiles», rifiuto della distanza): oltre, il gradino è troppo alto o il vuoto troppo
 * profondo, e la stessa soglia scarta le distanze da 16 a 32 che valgono «nessun blocco».
 */
export const OBJECT_FLOOR_RANGE = 13;

export const PHYS = {
  // Ground movement
  ACC: 0.046875,            // 12 / 256
  DEC: 0.5,                 // 128 / 256
  DEC_SUPER: 1.0,           // 256 / 256 (Super Sonic, SPG)
  FRC: 0.046875,            // 12 / 256
  TOP: 6.0,                 // Normal ground top speed
  TOP_SHOES: 12.0,          // Speed Shoes top speed
  ACC_SHOES: 0.09375,       // Speed Shoes acceleration
  FRC_SHOES: 0.09375,       // Speed Shoes friction

  // Rolling
  ROLL_FRC: 0.0234375,      // 6 / 256: metà dell'accelerazione, in ogni stato (scarpe, Super, acqua)
  ROLL_DEC: 0.125,          // 32 / 256
  ROLL_MIN_START: 0.5,      // Min |gsp| to start rolling on S3&K (0.5 in S3&K, 1.03125 in S1)
  ROLL_MIN_KEEP: 0.5,       // Unroll when |gsp| < 0.5

  // Slopes
  SLP: 0.125,               // 32 / 256 normal standing slope factor
  SLP_ROLL_UP: 0.078125,    // 20 / 256 rolling uphill
  SLP_ROLL_DOWN: 0.3125,    // 80 / 256 rolling downhill

  // Air movement
  AIR_ACC: 0.09375,         // 24 / 256
  AIR_ACC_SHOES: 0.1875,
  GRV: 0.21875,             // 56 / 256
  HURT_GRV: 0.1875,         // 48 / 256
  JMP: 6.5,                 // Jump impulse
  JMP_RELEASE: -4.0,        // Variable jump cut velocity
  JMP_KNUCKLES: 6.0,        // Knuckles jumps lower than Sonic/Tails
  QUICKSAND_JMP_FACTOR: 0.82, // Jumping out of quicksand loses some impulse
  MAX_SPEED: 16.0,          // Terminal velocity / max ground speed

  // Slip & fall off steep walls/ceilings
  FALL_SPEED: 2.5,
  CONTROL_LOCK_FRAMES: 30,

  // Spindash (S3&K)
  SPINDASH_REV_INC: 2.0,
  SPINDASH_REV_MAX: 8.0,
  SPINDASH_BASE_SPEED: 8.0,

  // Sonic 3 & Knuckles Insta-Shield & Elemental Shields
  INSTA_SHIELD_FRAMES: 14,  // SPG: attivo 14 fotogrammi, l'animazione ne dura 6
  INSTA_SHIELD_ANIM_FRAMES: 6,
  /** Con l'Insta-Shield la scatola dell'eroe per colpire diventa di raggio 24 nei due versi (SPG, «Special Abilities»). */
  INSTA_SHIELD_RADIUS: 24,
  /** Scatola dell'eroe per gli oggetti (SPG): raggio orizzontale 8, verticale il raggio d'altezza meno 3. */
  HITBOX_WIDTH_RADIUS: 8,
  HITBOX_HEIGHT_INSET: 3,
  FLAME_DASH_SPEED: 8.0,
  BUBBLE_DROP_SPEED: 8.0,
  BUBBLE_BOUNCE_SPEED: -7.5,
  LIGHTNING_JUMP_SPEED: -5.5,
  LIGHTNING_MAGNET_RADIUS: 64,

  // Sonic Mania Drop Dash & Sonic CD Super Peel-Out
  DROP_DASH_CHARGE_FRAMES: 20,
  DROP_DASH_SPEED: 8.0,
  DROP_DASH_SPEED_SUPER: 12.0,
  DROP_DASH_MAX: 12.0,
  DROP_DASH_MAX_SUPER: 13.0,
  PEEL_OUT_CHARGE_FRAMES: 30,
  PEEL_OUT_SPEED: 12.0,

  // Super Sonic (S3&K + Free 8-Way Flight & Super Dash)
  TOP_SUPER: 10.0,
  ACC_SUPER: 0.1875,
  AIR_ACC_SUPER: 0.375,     // 96 / 256
  JMP_SUPER: 8.0,
  SUPER_FLY_ACC: 0.34,
  SUPER_FLY_MAX_X: 8.0,
  SUPER_FLY_MAX_Y: 5.8,
  SUPER_FLY_DRAG: 0.92,
  SUPER_DASH_SPEED: 13.0,
  SUPER_DASH_FRAMES: 16,
  SUPER_DASH_COOLDOWN: 40,
  SUPER_DASH_RING_COST: 3,
  SUPER_FLY_RING_TICKS: 35,

  // Volo di Tails (SPG): gravità 8/256; premendo il salto −32/256 finché la salita non supera 1
  TAILS_FLY_GRV: 0.03125,
  TAILS_FLY_LIFT: -0.125,
  TAILS_FLY_LIFT_UNTIL: -1.0,
  /** Una pressione spinge al più 30 fotogrammi (Orbinaut Framework, ascend_timer fino a 31; la SPG non lo dice). */
  TAILS_FLY_LIFT_FRAMES: 30,
  TAILS_FLY_FRAMES: 480,

  // Planata di Knuckles (SPG, uguale sott'acqua): partenza 4, accelerazione 4/256 fino a 24; virata di 2 (byte) al
  // fotogramma; scivolata con attrito 32/256
  GLIDE_START: 4.0,
  GLIDE_ACC: 0.015625,
  GLIDE_TOP: 24.0,
  GLIDE_TURN_STEP: 2,
  GLIDE_SLIDE_FRC: 0.125,

  // Authentic Mega Drive Underwater Physics (S3&K)
  UNDERWATER_GRV: 0.0625,         // 16 / 256
  UNDERWATER_JMP: 3.5,
  UNDERWATER_JMP_KNUCKLES: 3.0,
  UNDERWATER_JMP_RELEASE: -2.0,
  UNDERWATER_AIR_FRAMES: 1080,    // 18 seconds before drowning

  // Player hitbox radii (exact SPG)
  STAND_WIDTH_RADIUS: 9,
  STAND_HEIGHT_RADIUS: 19,
  TAILS_STAND_HEIGHT_RADIUS: 15,  // Tails è più basso (SPG); in palla 14 come gli altri
  ROLL_WIDTH_RADIUS: 7,
  ROLL_HEIGHT_RADIUS: 14,
  PUSH_RADIUS: 10,

  // Invulnerability / timers / modern platformer feel (Celeste / Mania)
  HURT_INVULN_FRAMES: 120,
  INVINCIBILITY_FRAMES: 1200, // 20 seconds
  SPEED_SHOES_FRAMES: 1200,   // 20 seconds
  LOOK_DELAY_FRAMES: 120,     // 2 seconds before camera pans up/down
  // Aggiunte moderne, non nei giochi originali: opzioni del menu, attive di serie
  COYOTE_FRAMES: 4,           // ~67ms grace jump window after stepping off a ledge
  JUMP_BUFFER_FRAMES: 5,      // ~83ms pre-landing jump buffer when falling
} as const;

export const enum CollisionMode {
  FLOOR = 0,       // 0..32 and 224..255
  RIGHT_WALL = 1,  // 33..95
  CEILING = 2,     // 96..160
  LEFT_WALL = 3,   // 161..223
}

export const enum SensorDir {
  DOWN = 0,
  RIGHT = 1,
  UP = 2,
  LEFT = 3,
}

export function byteAngleToRad(byteAngle: number): number {
  return ((byteAngle & 0xff) / 256) * Math.PI * 2;
}

export function radToByteAngle(rad: number): number {
  let norm = (rad / (Math.PI * 2)) % 1;
  if (norm < 0) norm += 1;
  return Math.round(norm * 256) & 0xff;
}

export function angleToMode(byteAngle: number): CollisionMode {
  const a = byteAngle & 0xff;
  if (a <= 32 || a >= 224) return CollisionMode.FLOOR;
  if (a <= 95) return CollisionMode.RIGHT_WALL;
  if (a <= 160) return CollisionMode.CEILING;
  return CollisionMode.LEFT_WALL;
}

/**
 * L'angolo arrotondato a 90° (0, 64, 128, 192), con i 45° esatti che vanno come nella tabella delle modalità della
 * SPG: 32 e 224 al pavimento, 96 e 160 al soffitto.
 */
export function cardinalAngle(byteAngle: number): number {
  return angleToMode(byteAngle) * 64;
}

export function angleDiff(a: number, b: number): number {
  let d = ((a - b) & 0xff);
  if (d > 128) d -= 256;
  return Math.abs(d);
}
