import type { Player } from '../engine/player';
import type { BossObj, ObjectEvent, Particle, ProjectileObj } from './objects';

/**
 * Bosses of Zones 4–8 (one per act). Each one is an Eggmobile variant with its own
 * weapon and telegraphed attacks; at ≤ 50% HP it switches to Phase 2 (faster, extra shots).
 * The lifecycle (sleeping → intro → active → dying → defeated), the arena lock and the
 * ending live in objects.ts; this module only runs the 'active' state.
 */
export type ZoneBossKind =
  | 'eggmobile_frost'
  | 'eggmobile_blizzard'
  | 'eggmobile_thorn'
  | 'eggmobile_mantis'
  | 'eggmobile_drill'
  | 'eggmobile_pharaoh'
  | 'eggmobile_disco'
  | 'eggmobile_pinball'
  | 'eggmobile_guardian'
  | 'eggmobile_omega';

export interface ZoneBossInfo {
  /** Default boss name (HUD). */
  name: string;
  hp: number;
  /** Inspector label. */
  label: string;
  /** Editor tool button and tooltip. */
  tool: string;
  title: string;
}

export const ZONE_BOSS_INFO: Record<ZoneBossKind, ZoneBossInfo> = {
  eggmobile_frost: {
    name: 'EGGMOBILE FROST',
    hp: 8,
    label: 'Frost (ghiaccioli)',
    tool: 'Frost',
    title: 'Boss Eggmobile Frost: ghiaccioli segnalati a terra che cadono dal cielo (Fase 2: tre alla volta)',
  },
  eggmobile_blizzard: {
    name: 'EGGMOBILE BLIZZARD',
    hp: 8,
    label: 'Blizzard (palle di neve)',
    tool: 'Blizzard',
    title: 'Boss Eggmobile Blizzard: palle di neve giganti che rotolano e picchiata radente',
  },
  eggmobile_thorn: {
    name: 'EGGMOBILE THORN',
    hp: 8,
    label: 'Thorn (baccelli di spine)',
    tool: 'Thorn',
    title: 'Boss Eggmobile Thorn: baccelli che esplodono in spine e picchiate a sorpresa',
  },
  eggmobile_mantis: {
    name: 'EGGMOBILE MANTIS',
    hp: 10,
    label: 'Mantis (cariche a falce)',
    tool: 'Mantis',
    title: 'Boss Eggmobile Mantis: cariche radenti con le falci da saltare (Fase 2: doppia carica)',
  },
  eggmobile_drill: {
    name: 'EGGMOBILE DRILL',
    hp: 8,
    label: 'Drill (trivella nella sabbia)',
    tool: 'Drill',
    title: 'Boss Eggmobile Drill: scava sotto la sabbia, ti insegue ed esplode dal suolo',
  },
  eggmobile_pharaoh: {
    name: 'EGGMOBILE PHARAOH',
    hp: 10,
    label: 'Pharaoh (scarabei e geyser)',
    tool: 'Pharaoh',
    title: 'Boss Eggmobile Pharaoh: scarabei che inseguono, geyser di sabbia, tempesta in Fase 2',
  },
  eggmobile_disco: {
    name: 'EGGMOBILE DISCO',
    hp: 8,
    label: 'Disco (raggi al neon)',
    tool: 'Disco',
    title: 'Boss Eggmobile Disco: palla stroboscopica che spara ventagli di raggi al neon',
  },
  eggmobile_pinball: {
    name: 'EGGMOBILE PINBALL',
    hp: 10,
    label: 'Pinball (rimbalzi e cariche)',
    tool: 'Pinball',
    title: 'Boss Eggmobile Pinball: rimbalza per l\'arena e carica verso di te',
  },
  eggmobile_guardian: {
    name: 'EGGMOBILE GUARDIAN',
    hp: 10,
    label: 'Guardian (cannone e mine)',
    tool: 'Guardian',
    title: 'Boss Eggmobile Guardian: raffiche di plasma mirate e mine che esplodono a terra',
  },
  eggmobile_omega: {
    name: 'EGGMOBILE OMEGA',
    hp: 12,
    label: 'Omega (boss finale)',
    tool: 'Omega',
    title: 'Boss finale Eggmobile Omega: laser, missili a ricerca e schianto al suolo',
  },
};

export const ZONE_BOSS_KINDS = Object.keys(ZONE_BOSS_INFO) as ZoneBossKind[];

/** Arena floor sits this far below the hover line (homeY), like the other Eggmobiles. */
export const ZONE_BOSS_FLOOR_OFFSET = 112;

/** EGGMOBILE PHARAOH sand geyser: total frames, of which the last ones are lethal. */
export const PHARAOH_PILLAR_FRAMES = 56;
export const PHARAOH_PILLAR_ACTIVE = 18;
/** EGGMOBILE OMEGA laser column duration. */
export const OMEGA_BEAM_FRAMES = 26;

export function isZoneBossKind(k: unknown): k is ZoneBossKind {
  return typeof k === 'string' && Object.prototype.hasOwnProperty.call(ZONE_BOSS_INFO, k);
}

export interface ZoneBossHost {
  projectiles: ProjectileObj[];
  particles: Particle[];
  events: ObjectEvent[];
  damagePlayer(player: Player, sourceX: number, state: { rings: number }, isSpike: boolean): void;
  spawnExplosion(x: number, y: number, scoreText?: string): void;
}

const START_STATE: Record<ZoneBossKind, string> = {
  eggmobile_frost: 'patrol',
  eggmobile_blizzard: 'move',
  eggmobile_thorn: 'fly',
  eggmobile_mantis: 'hover',
  eggmobile_drill: 'hover',
  eggmobile_pharaoh: 'float',
  eggmobile_disco: 'groove',
  eggmobile_pinball: 'bounce',
  eggmobile_guardian: 'patrol',
  eggmobile_omega: 'patrol',
};

/** Contact box half-size of each hull. */
const HULL: Partial<Record<ZoneBossKind, { w: number; h: number }>> = {
  eggmobile_pinball: { w: 30, h: 28 },
  eggmobile_omega: { w: 34, h: 26 },
};

/** Arena floor Y of a zone boss. */
export function zoneBossFloorY(b: BossObj): number {
  return b.homeY + ZONE_BOSS_FLOOR_OFFSET;
}

/** Back to the opening state (wake-up, editor placement, respawn). */
export function resetZoneBoss(b: BossObj): void {
  const kind = b.kind as ZoneBossKind;
  b.zState = START_STATE[kind] ?? 'patrol';
  b.zTimer = kind === 'eggmobile_mantis' ? 60 : 0;
  b.zCount = 0;
  b.aimX = b.homeX;
  b.aimX2 = undefined;
  b.vx = -1.8;
  b.vy = 1.3;
  b.phase = 0;
  b.attackTimer = 0;
  b.diveTimer = 0;
}

/** Icicle offsets around the telegraphed target (Phase 2 drops three). */
export function frostOffsets(enraged: boolean): number[] {
  return enraged ? [-44, 0, 44] : [0];
}

/** EGGMOBILE PHARAOH Phase 2 sandstorm: -1 / +1 push direction, 0 = calm. */
export function pharaohWind(b: BossObj): -1 | 0 | 1 {
  if (b.kind !== 'eggmobile_pharaoh' || !b.enraged || b.state !== 'active') return 0;
  return Math.floor((b.diveTimer ?? 0) / 200) % 2 === 0 ? -1 : 1;
}

interface Ctx {
  host: ZoneBossHost;
  b: BossObj;
  player: Player;
  state: { rings: number; score: number };
  enr: boolean;
  floor: number;
}

const clampX = (b: BossObj, x: number, margin = 40): number =>
  Math.max(b.arenaMinX + margin, Math.min(b.arenaMaxX - margin, x));

const toward = (b: BossObj, tx: number, ty: number, k: number): void => {
  b.x += (tx - b.x) * k;
  b.y += (ty - b.y) * k;
};

/** Resume a sine sweep from the current X (no sudden swoop back to the centre). */
const resumeSweep = (b: BossObj, amp: number): void => {
  b.phase = Math.asin(Math.max(-1, Math.min(1, (b.x - b.homeX) / amp)));
};

const aimAt = (x: number, y: number, p: Player, speed: number): { vx: number; vy: number } => {
  const a = Math.atan2(p.y - y, p.x - x);
  return { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed };
};

const tick = (b: BossObj): number => {
  b.zTimer = (b.zTimer ?? 0) - 1;
  return b.zTimer;
};

/** Vertical beam / geyser hazard at x. */
function columnHazard(c: Ctx, x: number, topY: number): void {
  const p = c.player;
  if (p.dead || p.instaShieldTimer > 0) return;
  if (Math.abs(p.x - x) < 12 + p.widthRadius && p.y + p.heightRadius > topY && p.y - p.heightRadius < c.floor) {
    c.host.damagePlayer(p, x, c.state, false);
  }
}

function dust(c: Ctx, x: number, y: number, color: string, n = 1): void {
  if (c.host.particles.length > 260) return;
  for (let i = 0; i < n; i++) {
    const k = ((c.b.zTimer ?? 0) + i * 7) % 5;
    c.host.particles.push({
      x: x + (k - 2) * 4,
      y,
      vx: (k - 2) * 0.5,
      vy: -1.4 - (i % 3) * 0.5,
      gravity: 0.1,
      life: 20,
      color,
      size: 3,
      kind: 'dot',
    });
  }
}

// ---------------------------------------------------------------------------
// Zone 4 — Glacier
// ---------------------------------------------------------------------------

function updateFrost(c: Ctx): void {
  const { b, player, host, enr } = c;
  const st = b.zState;
  if (st === 'patrol') {
    b.phase += 0.024 * (enr ? 1.3 : 1);
    toward(b, b.homeX + Math.sin(b.phase) * 120, b.homeY + Math.sin(b.phase * 2) * 10, 0.08);
    if (++b.attackTimer >= (enr ? 66 : 96)) {
      b.attackTimer = 0;
      b.zState = 'aim';
      b.zTimer = enr ? 28 : 40;
      b.aimX = clampX(b, player.x, 60);
    }
  } else if (st === 'aim') {
    toward(b, b.aimX ?? b.x, b.homeY - 14, 0.12);
    if (tick(b) <= 0) {
      for (const off of frostOffsets(enr)) {
        host.projectiles.push({
          x: (b.aimX ?? b.x) + off,
          y: b.y + 26,
          vx: 0,
          vy: 0.6,
          gravity: 0.2,
          life: 220,
          skin: 'icicle',
          burst: 'shatter',
          radius: 7,
        });
      }
      host.events.push('projectile');
      b.zState = 'dip';
      b.zTimer = enr ? 44 : 56;
    }
  } else {
    // Hangs low after the drop: the window to strike
    toward(b, b.x, b.homeY + 26, 0.06);
    if (tick(b) <= 0) {
      b.zState = 'patrol';
      resumeSweep(b, 120);
    }
  }
}

function updateBlizzard(c: Ctx): void {
  const { b, host, enr, floor } = c;
  const side = (b.zCount ?? 0) % 2 === 0 ? 1 : -1;
  const edgeX = side > 0 ? b.arenaMaxX - 60 : b.arenaMinX + 60;
  const st = b.zState;
  if (st === 'move') {
    toward(b, edgeX, b.homeY, 0.05);
    if (Math.abs(b.x - edgeX) < 6 && Math.abs(b.y - b.homeY) < 6) {
      b.zState = 'charge';
      b.zTimer = enr ? 30 : 46;
      b.facing = side > 0 ? -1 : 1;
    }
  } else if (st === 'charge') {
    b.x = edgeX + Math.sin((b.zTimer ?? 0) * 1.3) * 1.5;
    if ((b.zTimer ?? 0) % 4 === 0) dust(c, b.x - side * 20, b.y + 18, '#e8f8ff', 2);
    if (tick(b) <= 0) {
      host.projectiles.push({
        x: b.x - side * 14,
        y: floor - 13,
        vx: -side * (enr ? 3.1 : 2.4),
        vy: 0,
        gravity: 0.3,
        life: 260,
        rollFloor: true,
        skin: 'snowball',
        radius: 13,
      });
      if (enr) {
        for (const sp of [1.5, 2.3]) {
          host.projectiles.push({
            x: b.x - side * 10,
            y: b.y + 20,
            vx: -side * sp,
            vy: -3.6,
            gravity: 0.18,
            life: 170,
            bounceFloor: true,
            skin: 'snowball',
            radius: 6,
          });
        }
      }
      host.events.push('projectile');
      b.zState = 'swoop';
      b.zTimer = 30;
    }
  } else {
    // Swoop: follows its snowball across the arena at low altitude
    if ((b.zTimer ?? 0) > 0) {
      b.zTimer = (b.zTimer ?? 0) - 1;
      return;
    }
    b.x -= side * (enr ? 2.3 : 1.8);
    b.y += (floor - 76 - b.y) * 0.07;
    const arrived = side > 0 ? b.x <= b.arenaMinX + 60 : b.x >= b.arenaMaxX - 60;
    if (arrived) {
      b.zCount = (b.zCount ?? 0) + 1;
      b.zState = 'move';
    }
  }
}

// ---------------------------------------------------------------------------
// Zone 5 — Jungle
// ---------------------------------------------------------------------------

const THORN_DIVE_FRAMES = 80;

function updateThorn(c: Ctx): void {
  const { b, player, host, enr, floor } = c;
  if (b.zState === 'fly') {
    b.phase += 0.02 * (enr ? 1.35 : 1);
    toward(b, b.homeX + Math.sin(b.phase) * 130, b.homeY + Math.sin(b.phase * 2) * 22, 0.1);
    if (++b.attackTimer >= (enr ? 58 : 84)) {
      b.attackTimer = 0;
      const n = enr ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const spread = n > 1 ? (k - 0.5) * 1.2 : 0;
        host.projectiles.push({
          x: b.x,
          y: b.y + 18,
          vx: Math.max(-2.2, Math.min(2.2, (player.x - b.x) * 0.012 + spread)),
          vy: -1.6,
          gravity: 0.16,
          life: 240,
          skin: 'seed',
          burst: 'seed',
          radius: 7,
        });
      }
      host.events.push('projectile');
      b.zCount = (b.zCount ?? 0) + 1;
      if (b.zCount % 3 === 0) {
        b.zState = 'dive';
        b.zTimer = THORN_DIVE_FRAMES;
        b.aimX = clampX(b, player.x, 60);
      }
    }
  } else {
    const t = 1 - (b.zTimer ?? 0) / THORN_DIVE_FRAMES;
    if (t < 0.2) {
      // Telegraph: shakes in place, leaves falling
      b.x += Math.sin((b.zTimer ?? 0) * 2.1) * 1.2;
      if ((b.zTimer ?? 0) % 5 === 0) dust(c, b.x, b.y + 20, '#58c040');
    } else {
      const k = (t - 0.2) / 0.8;
      b.x += ((b.aimX ?? b.x) - b.x) * 0.06;
      b.y = b.homeY + Math.sin(k * Math.PI) * (floor - 52 - b.homeY);
    }
    if (tick(b) <= 0) {
      b.y = b.homeY;
      b.zState = 'fly';
      resumeSweep(b, 130);
    }
  }
}

function updateMantis(c: Ctx): void {
  const { b, player, host, enr, floor } = c;
  const side = (b.zCount ?? 0) % 2 === 0 ? 1 : -1;
  const edgeX = side > 0 ? b.arenaMaxX - 52 : b.arenaMinX + 52;
  const dashY = floor - 40;
  const st = b.zState;
  if (st === 'hover') {
    b.phase += 0.05;
    toward(b, edgeX, b.homeY + Math.sin(b.phase) * 8, 0.06);
    b.facing = side > 0 ? -1 : 1;
    if (Math.abs(b.x - edgeX) < 6 && tick(b) <= 0) {
      b.zState = 'aim';
      b.zTimer = enr ? 24 : 38;
    }
  } else if (st === 'aim') {
    b.facing = side > 0 ? -1 : 1;
    toward(b, edgeX, dashY, 0.14);
    if (tick(b) <= 0) {
      b.zState = 'dash';
      b.vx = -side * (enr ? 6.2 : 4.8);
      host.events.push('dash_pad');
    }
  } else if (st === 'dash') {
    b.x += b.vx ?? 0;
    b.y = dashY;
    if (((b.zTimer = (b.zTimer ?? 0) + 1) & 3) === 0) dust(c, b.x, floor - 2, '#a8d860');
    const crossed = side > 0 ? b.x <= b.arenaMinX + 52 : b.x >= b.arenaMaxX - 52;
    if (crossed) {
      b.x = side > 0 ? b.arenaMinX + 52 : b.arenaMaxX - 52;
      b.zCount = (b.zCount ?? 0) + 1;
      b.diveTimer++;
      if (enr && b.diveTimer % 2 === 1) {
        b.zState = 'aim';
        b.zTimer = 20;
      } else {
        b.zState = 'rise';
      }
    }
  } else {
    toward(b, b.x, b.homeY, 0.07);
    if (Math.abs(b.y - b.homeY) < 3) {
      b.zState = 'hover';
      b.zTimer = enr ? 40 : 64;
      if (enr) {
        for (const spd of [2.2, 2.8]) {
          const a = aimAt(b.x, b.y + 10, player, spd);
          host.projectiles.push({ x: b.x, y: b.y + 10, vx: a.vx, vy: a.vy, life: 150, skin: 'thorn', radius: 5 });
        }
        host.events.push('projectile');
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Zone 6 — Desert
// ---------------------------------------------------------------------------

/** Returns whether the hull can be hit (not while buried). */
function updateDrill(c: Ctx): boolean {
  const { b, player, host, enr, floor } = c;
  const st = b.zState;
  if (st === 'hover') {
    b.phase += 0.022;
    toward(b, b.homeX + Math.sin(b.phase) * 110, b.homeY, 0.08);
    if (++b.attackTimer >= (enr ? 64 : 96)) {
      b.attackTimer = 0;
      b.zState = 'burrow';
    }
  } else if (st === 'burrow') {
    b.y += 3.2;
    if (b.y > floor - 10 && b.y < floor + 4) dust(c, b.x, floor - 2, '#e8c070', 3);
    if (b.y >= floor + 36) {
      b.y = floor + 36;
      b.zState = 'tunnel';
      b.zTimer = enr ? 54 : 76;
    }
  } else if (st === 'tunnel') {
    b.y = floor + 36;
    const sp = enr ? 2.4 : 1.7;
    b.x += Math.max(-sp, Math.min(sp, clampX(b, player.x, 48) - b.x));
    if ((b.zTimer ?? 0) % 4 === 0) dust(c, b.x, floor - 2, '#d8a858');
    if (tick(b) <= 0) {
      b.zState = 'warn';
      b.zTimer = 22;
      b.aimX = b.x;
    }
  } else if (st === 'warn') {
    b.y = floor + 36;
    if ((b.zTimer ?? 0) % 2 === 0) dust(c, b.x, floor - 2, '#f0d088', 2);
    if (tick(b) <= 0) {
      b.zState = 'erupt';
      b.vy = enr ? -7.6 : -7.0;
      host.events.push('boss_slam');
      const spreads = enr ? [-2.6, -1.3, 1.3, 2.6] : [-1.6, 1.6];
      for (const vx of spreads) {
        host.projectiles.push({
          x: b.x,
          y: floor - 10,
          vx,
          vy: -4.8,
          gravity: 0.18,
          life: 160,
          skin: 'sand',
          burst: 'shatter',
          radius: 6,
        });
      }
    }
  } else {
    b.y += b.vy ?? 0;
    b.vy = (b.vy ?? 0) + 0.18;
    if ((b.vy ?? 0) >= 0) {
      b.zState = 'hover';
      resumeSweep(b, 110);
    }
  }
  return b.y < floor - 8;
}

function updatePharaoh(c: Ctx): void {
  const { b, player, host, enr } = c;
  const st = b.zState;
  if (enr) {
    // Phase 2 sandstorm: the wind pushes the hero along the floor, flipping every 200 frames
    b.diveTimer++;
    const wind = pharaohWind(b);
    if (wind !== 0 && player.grounded && !player.dead) player.x += wind * 0.45;
  }
  if (st === 'float') {
    b.phase += 0.018 * (enr ? 1.3 : 1);
    toward(b, b.homeX + Math.sin(b.phase) * 120, b.homeY + Math.cos(b.phase * 1.5) * 14, 0.07);
    if (++b.attackTimer >= (enr ? 64 : 92)) {
      b.attackTimer = 0;
      b.zCount = (b.zCount ?? 0) + 1;
      if (b.zCount % 3 === 0) {
        b.zState = 'pillar';
        b.zTimer = PHARAOH_PILLAR_FRAMES;
        b.aimX = clampX(b, player.x, 40);
        b.aimX2 = enr ? clampX(b, 2 * b.homeX - b.aimX, 40) : undefined;
      } else {
        b.zState = 'cast';
        b.zTimer = 28;
      }
    }
  } else if (st === 'cast') {
    if (tick(b) <= 0) {
      const n = enr ? 3 : 2;
      for (let k = 0; k < n; k++) {
        host.projectiles.push({
          x: b.x,
          y: b.y + 14,
          vx: (k - (n - 1) / 2) * 1.8,
          vy: -1.4,
          life: 200,
          homing: 0.05,
          skin: 'scarab',
          radius: 6,
        });
      }
      host.events.push('projectile');
      b.zState = 'float';
    }
  } else {
    const t = tick(b);
    if (t === PHARAOH_PILLAR_ACTIVE - 1) host.events.push('boss_slam');
    if (t < PHARAOH_PILLAR_ACTIVE) {
      for (const ax of [b.aimX, b.aimX2]) {
        if (ax !== undefined) columnHazard(c, ax, c.floor - 150);
      }
    } else if (t % 3 === 0) {
      for (const ax of [b.aimX, b.aimX2]) if (ax !== undefined) dust(c, ax, c.floor - 2, '#e8c070');
    }
    if (t <= 0) b.zState = 'float';
  }
}

// ---------------------------------------------------------------------------
// Zone 7 — Neon
// ---------------------------------------------------------------------------

function updateDisco(c: Ctx): void {
  const { b, player, host, enr } = c;
  const st = b.zState;
  if (st === 'groove') {
    b.phase += 0.028 * (enr ? 1.3 : 1);
    toward(b, b.homeX + Math.sin(b.phase) * 110, b.homeY - Math.abs(Math.sin(b.phase * 2)) * 10, 0.08);
    if (++b.attackTimer >= (enr ? 64 : 96)) {
      b.attackTimer = 0;
      b.zState = 'flash';
      b.zTimer = enr ? 22 : 32;
    }
  } else if (st === 'flash') {
    if (tick(b) <= 0) {
      const n = enr ? 7 : 5;
      for (let i = 0; i < n; i++) {
        const ang = Math.PI * (0.12 + (0.76 * i) / (n - 1));
        host.projectiles.push({
          x: b.x,
          y: b.y + 30,
          vx: Math.cos(ang) * 2.3,
          vy: Math.sin(ang) * 2.3,
          life: 150,
          skin: 'neon',
          radius: 5,
        });
      }
      if (enr) {
        host.projectiles.push({
          x: b.x,
          y: b.y + 30,
          vx: player.x < b.x ? -1.6 : 1.6,
          vy: 0,
          gravity: 0.18,
          life: 220,
          bounceFloor: true,
          skin: 'neon',
          radius: 7,
        });
      }
      host.events.push('laser_beam');
      b.zState = 'dip';
      b.zTimer = 50;
    }
  } else {
    toward(b, b.x, b.homeY + 28, 0.06);
    if (tick(b) <= 0) {
      b.zState = 'groove';
      resumeSweep(b, 110);
    }
  }
}

function bounceInArena(c: Ctx, loud: boolean): void {
  const { b, floor, host } = c;
  const minX = b.arenaMinX + 36;
  const maxX = b.arenaMaxX - 36;
  const minY = floor - 150;
  const maxY = floor - 60;
  let bounced = false;
  if (b.x < minX) {
    b.x = minX;
    b.vx = Math.abs(b.vx ?? 0);
    bounced = true;
  } else if (b.x > maxX) {
    b.x = maxX;
    b.vx = -Math.abs(b.vx ?? 0);
    bounced = true;
  }
  if (b.y < minY) {
    b.y = minY;
    b.vy = Math.abs(b.vy ?? 0);
    bounced = true;
  } else if (b.y > maxY) {
    b.y = maxY;
    b.vy = -Math.abs(b.vy ?? 0);
    bounced = true;
  }
  if (bounced && loud) host.events.push('bumper');
}

function updatePinball(c: Ctx): void {
  const { b, player, host, enr } = c;
  const st = b.zState;
  if (st === 'bounce') {
    const mult = enr ? 1.4 : 1;
    b.x += (b.vx ?? 0) * mult;
    b.y += (b.vy ?? 0) * mult;
    bounceInArena(c, false);
    if (enr && ++b.diveTimer % 44 === 0) {
      host.projectiles.push({
        x: b.x,
        y: b.y + 24,
        vx: 0,
        vy: 1,
        gravity: 0.15,
        life: 120,
        skin: 'spark',
        burst: 'shatter',
        radius: 5,
      });
    }
    if (++b.attackTimer >= (enr ? 110 : 150)) {
      b.attackTimer = 0;
      b.zState = 'charge';
      b.zTimer = enr ? 28 : 40;
      b.aimX = player.x;
      b.aimX2 = player.y;
    }
  } else if (st === 'charge') {
    // Track player softly during early charge, then lock aim in last 10 frames for fair telegraph!
    if ((b.zTimer ?? 0) > 10) {
      b.aimX = player.x;
      b.aimX2 = player.y;
    }
    if (tick(b) <= 0) {
      const dx = (b.aimX ?? player.x) - b.x;
      const dy = (b.aimX2 ?? player.y) - b.y;
      const len = Math.hypot(dx, dy) || 1;
      const spd = enr ? 4.6 : 3.6;
      b.vx = (dx / len) * spd;
      b.vy = (dy / len) * spd;
      b.zState = 'rush';
      b.zTimer = 56;
      host.events.push('bumper');
    }
  } else {
    b.x += b.vx ?? 0;
    b.y += b.vy ?? 0;
    bounceInArena(c, true);
    if (tick(b) <= 0) {
      const spd = Math.hypot(b.vx ?? 0, b.vy ?? 0) || 1;
      b.vx = ((b.vx ?? 0) / spd) * 2.2;
      b.vy = ((b.vy ?? 0) / spd) * 2.2;
      if (Math.abs(b.vy) < 0.8) b.vy = b.vy < 0 ? -0.8 : 0.8;
      b.zState = 'bounce';
    }
  }
}

// ---------------------------------------------------------------------------
// Zone 8 — Fortress
// ---------------------------------------------------------------------------

function updateGuardian(c: Ctx): void {
  const { b, player, host, enr } = c;
  const st = b.zState;
  if (st === 'patrol') {
    b.phase += 0.024 * (enr ? 1.3 : 1);
    toward(b, b.homeX + Math.sin(b.phase) * 120, b.homeY, 0.08);
    if (++b.attackTimer >= (enr ? 60 : 88)) {
      b.attackTimer = 0;
      b.zState = 'volley';
      b.zTimer = 0;
      b.diveTimer = 0;
    }
  } else if (st === 'volley') {
    toward(b, b.x, b.homeY - 6, 0.1);
    b.facing = player.x < b.x ? -1 : 1;
    b.zTimer = (b.zTimer ?? 0) + 1;
    if (b.zTimer % 12 === 0) {
      const a = aimAt(b.x, b.y + 12, player, 2.8);
      host.projectiles.push({ x: b.x, y: b.y + 12, vx: a.vx, vy: a.vy, life: 150, plasmaBolt: true });
      host.events.push('projectile');
      b.diveTimer++;
      if (b.diveTimer >= (enr ? 5 : 3)) {
        b.zCount = (b.zCount ?? 0) + 1;
        if (enr || b.zCount % 2 === 0) {
          b.zState = 'mines';
        } else {
          b.zState = 'rest';
          b.zTimer = 50;
        }
      }
    }
  } else if (st === 'mines') {
    for (const dir of [-1, 1]) {
      host.projectiles.push({
        x: b.x + dir * 12,
        y: b.y + 16,
        vx: dir * 1.7,
        vy: -3.2,
        gravity: 0.16,
        life: 200,
        skin: 'mine',
        burst: 'mine',
        radius: 7,
      });
    }
    host.events.push('projectile');
    b.zState = 'rest';
    b.zTimer = 56;
  } else {
    toward(b, b.x, b.homeY + 28, 0.06);
    if (tick(b) <= 0) {
      b.zState = 'patrol';
      resumeSweep(b, 120);
    }
  }
}

function updateOmega(c: Ctx): void {
  const { b, player, host, enr, floor } = c;
  const st = b.zState;
  if (st === 'patrol') {
    b.phase += 0.026 * (enr ? 1.3 : 1);
    toward(b, b.homeX + Math.sin(b.phase) * 120, b.homeY + Math.sin(b.phase * 2) * 8, 0.08);
    if (++b.attackTimer >= (enr ? 44 : 62)) {
      b.attackTimer = 0;
      const pick = (b.zCount ?? 0) % 3;
      b.zCount = (b.zCount ?? 0) + 1;
      if (pick === 0) {
        b.zState = 'laser_aim';
        b.zTimer = enr ? 24 : 34;
        b.aimX = clampX(b, player.x, 40);
        b.aimX2 = enr ? clampX(b, 2 * b.homeX - b.aimX, 40) : undefined;
      } else if (pick === 1) {
        b.zState = 'missiles';
        b.zTimer = 20;
      } else {
        b.zState = 'slam_aim';
        b.zTimer = enr ? 22 : 32;
        b.aimX = clampX(b, player.x, 50);
      }
    }
  } else if (st === 'laser_aim') {
    toward(b, b.aimX ?? b.x, b.homeY - 8, 0.15);
    if (tick(b) <= 0) {
      b.zState = 'laser';
      b.zTimer = OMEGA_BEAM_FRAMES;
      host.events.push('laser_beam');
    }
  } else if (st === 'laser') {
    for (const ax of [b.aimX, b.aimX2]) {
      if (ax !== undefined) columnHazard(c, ax, b.y + 10);
    }
    if (tick(b) <= 0) {
      b.zState = 'patrol';
      resumeSweep(b, 120);
    }
  } else if (st === 'missiles') {
    if (b.zTimer === 10) {
      const n = enr ? 3 : 2;
      for (let k = 0; k < n; k++) {
        const o = k - (n - 1) / 2;
        host.projectiles.push({
          x: b.x + o * 18,
          y: b.y + 6,
          vx: o * 1.6,
          vy: -2.4,
          life: 170,
          homing: 0.07,
          skin: 'missile',
          radius: 6,
        });
      }
      host.events.push('projectile');
    }
    if (tick(b) <= 0) b.zState = 'patrol';
  } else if (st === 'slam_aim') {
    toward(b, b.aimX ?? b.x, b.homeY - 20, 0.14);
    if (tick(b) <= 0) {
      b.zState = 'slam';
      b.vy = 1;
    }
  } else if (st === 'slam') {
    b.vy = (b.vy ?? 0) + 0.6;
    b.y += b.vy;
    if (b.y >= floor - 34) {
      b.y = floor - 34;
      host.events.push('boss_slam');
      for (const dir of [-1, 1]) {
        host.projectiles.push({
          x: b.x + dir * 20,
          y: floor - 8,
          vx: dir * (enr ? 3 : 2.4),
          vy: -2.2,
          gravity: 0.14,
          life: 110,
          skin: 'spark',
          bounceFloor: true,
        });
      }
      dust(c, b.x, floor - 2, '#c8c0b8', 6);
      b.zState = 'stuck';
      b.zTimer = enr ? 40 : 56;
    }
  } else if (st === 'stuck') {
    if (tick(b) <= 0) b.zState = 'rise';
  } else {
    toward(b, b.x, b.homeY, 0.08);
    if (Math.abs(b.y - b.homeY) < 3) {
      b.zState = 'patrol';
      resumeSweep(b, 120);
    }
  }
}

/** One frame of a zone boss in its 'active' state (attacks + contact). */
export function updateZoneBoss(
  host: ZoneBossHost,
  b: BossObj,
  player: Player,
  state: { rings: number; score: number }
): void {
  const kind = b.kind as ZoneBossKind;
  if (!b.zState) resetZoneBoss(b);
  const enr = b.hp <= Math.ceil(b.maxHp / 2);
  b.enraged = enr;
  const c: Ctx = { host, b, player, state, enr, floor: zoneBossFloorY(b) };
  const prevX = b.x;
  let vulnerable = true;

  switch (kind) {
    case 'eggmobile_frost':
      updateFrost(c);
      break;
    case 'eggmobile_blizzard':
      updateBlizzard(c);
      break;
    case 'eggmobile_thorn':
      updateThorn(c);
      break;
    case 'eggmobile_mantis':
      updateMantis(c);
      break;
    case 'eggmobile_drill':
      vulnerable = updateDrill(c);
      break;
    case 'eggmobile_pharaoh':
      updatePharaoh(c);
      break;
    case 'eggmobile_disco':
      updateDisco(c);
      break;
    case 'eggmobile_pinball':
      updatePinball(c);
      break;
    case 'eggmobile_guardian':
      updateGuardian(c);
      break;
    case 'eggmobile_omega':
      updateOmega(c);
      break;
  }

  if (kind !== 'eggmobile_mantis' && kind !== 'eggmobile_blizzard' && kind !== 'eggmobile_guardian') {
    if (Math.abs(b.x - prevX) > 0.15) b.facing = b.x > prevX ? 1 : -1;
  }

  // Contact: strike it while attacking, otherwise it hurts
  if (player.dead || !vulnerable) return;
  const hull = HULL[kind] ?? { w: 30, h: 22 };
  const dx = player.x - b.x;
  const dy = player.y - b.y;
  const extra = player.instaShieldTimer > 0 ? 10 : 0;
  if (Math.abs(dx) >= hull.w + player.widthRadius + extra || Math.abs(dy) >= hull.h + player.heightRadius + extra) return;
  if (b.hurtTimer > 0) return;
  if (player.isAttacking) {
    b.hp--;
    b.hurtTimer = 34;
    player.gliding = false;
    player.glideSliding = false;
    player.xsp = (dx < 0 ? -1 : 1) * 3.8;
    player.ysp = dy < 10 ? -5.8 : 4.2;
    player.grounded = false;
    host.events.push('boss_hit');
    if (b.hp <= 0) {
      b.state = 'dying';
      b.defeatTimer = 96;
      state.score += 1000;
      host.spawnExplosion(b.x, b.y, '1000');
      host.events.push('boss_explode');
    }
  } else {
    host.damagePlayer(player, b.x, state, false);
  }
}
