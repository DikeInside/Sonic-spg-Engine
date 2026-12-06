import { SCREEN_HEIGHT } from '../engine/constants';
import type { FlameJetObj, ProjectileObj, ZoneSceneryKind } from '../game/objects';

/**
 * Procedural 16-bit art for the Zone 4–8 gimmicks, boss projectiles and scenery props.
 * Everything is drawn with integer-aligned rectangles so it matches the pixel-art atlas.
 */

type Ctx = CanvasRenderingContext2D;

const px = (ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void => {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

// ---------------------------------------------------------------------------
// Gimmicks
// ---------------------------------------------------------------------------

/** Glacier: glossy ice laid on the floor surface (left..left+width, surface at top). */
export function drawIceSheet(ctx: Ctx, left: number, top: number, width: number, tick: number): void {
  ctx.save();
  px(ctx, 'rgba(190, 236, 255, 0.62)', left, top - 2, width, 6);
  px(ctx, 'rgba(255, 255, 255, 0.9)', left, top - 2, width, 1);
  px(ctx, 'rgba(110, 180, 228, 0.7)', left, top + 3, width, 1);
  for (let x = 9; x < width - 6; x += 37) {
    px(ctx, 'rgba(120, 190, 236, 0.85)', left + x, top + 1, 5, 1);
    px(ctx, 'rgba(120, 190, 236, 0.85)', left + x + 4, top + 2, 3, 1);
  }
  const glint = (tick * 1.5) % 64;
  for (let x = glint; x < width - 6; x += 64) {
    px(ctx, '#ffffff', left + x, top - 1, 7, 1);
    px(ctx, '#ffffff', left + x + 2, top, 3, 1);
  }
  ctx.restore();
}

/** Jungle: liana from the pivot (a branch knot) down to the handle loop. */
export function drawVine(ctx: Ctx, pxv: number, pyv: number, hx: number, hy: number, tick: number): void {
  const dx = hx - pxv;
  const dy = hy - pyv;
  const len = Math.hypot(dx, dy);
  const steps = Math.max(2, Math.floor(len / 5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = pxv + dx * t;
    const y = pyv + dy * t;
    px(ctx, i % 2 === 0 ? '#2c6a1c' : '#3f8a26', x - 1, y - 2, 3, 5);
    if (i % 4 === 2 && i < steps - 1) {
      const side = i % 8 === 2 ? 1 : -1;
      const sway = Math.round(Math.sin(tick * 0.08 + i) * 1);
      px(ctx, '#58b030', x + side * 2, y - 1 + sway, side * 5, 3);
      px(ctx, '#86d048', x + side * 3, y - 1 + sway, side * 2, 1);
    }
  }
  // Branch knot at the pivot
  px(ctx, '#4a2c14', pxv - 6, pyv - 3, 12, 5);
  px(ctx, '#7a4a20', pxv - 5, pyv - 3, 10, 2);
  // Handle loop
  px(ctx, '#2c6a1c', hx - 5, hy - 2, 10, 2);
  px(ctx, '#2c6a1c', hx - 5, hy - 2, 2, 7);
  px(ctx, '#2c6a1c', hx + 3, hy - 2, 2, 7);
  px(ctx, '#58b030', hx - 4, hy + 3, 8, 2);
}

/** Desert: quicksand pool (drawn in front of the hero so a sinking hero looks swallowed). */
export function drawQuicksand(ctx: Ctx, left: number, top: number, width: number, depth: number, tick: number): void {
  ctx.save();
  px(ctx, '#c89048', left, top, width, depth);
  px(ctx, '#b07a38', left, top + Math.floor(depth * 0.55), width, Math.ceil(depth * 0.45));
  // Slowly turning swirls
  const cx = left + width / 2;
  for (let r = 6; r < width / 2; r += 12) {
    const a = tick * 0.02 * (r % 24 === 6 ? 1 : -1) + r;
    for (let k = 0; k < 3; k++) {
      const ang = a + (k * Math.PI * 2) / 3;
      const sx = cx + Math.cos(ang) * r;
      const sy = top + 8 + Math.abs(Math.sin(ang)) * Math.min(14, depth / 3);
      if (sx > left + 2 && sx < left + width - 6) px(ctx, '#9a6830', sx, sy, 5, 1);
    }
  }
  // Wavy surface line
  for (let x = 0; x < width; x += 4) {
    const wy = Math.round(Math.sin(tick * 0.06 + x * 0.12) * 1);
    px(ctx, '#f0c878', left + x, top + wy - 1, 4, 2);
  }
  ctx.restore();
}

/** Neon: sign platform; lit = solid, warning = flickering, off = dim ghost outline. */
export function drawNeonPlatform(
  ctx: Ctx,
  left: number,
  top: number,
  width: number,
  state: 'on' | 'warning' | 'off',
  tick: number,
  hue: 'pink' | 'cyan'
): void {
  const lit = state === 'on' || (state === 'warning' && tick % 6 < 3);
  const tube = hue === 'pink' ? '#ff4ad8' : '#3cf0ff';
  const core = hue === 'pink' ? '#ffd0f4' : '#d8ffff';
  const glow = hue === 'pink' ? 'rgba(255, 74, 216, 0.28)' : 'rgba(60, 240, 255, 0.28)';
  if (state === 'off') {
    ctx.save();
    ctx.globalAlpha = 0.35;
    px(ctx, '#2a1840', left, top + 2, width, 8);
    ctx.restore();
    for (let x = 0; x < width; x += 8) px(ctx, 'rgba(160, 120, 220, 0.5)', left + x, top, 4, 1);
    return;
  }
  px(ctx, '#1c1030', left, top + 2, width, 8);
  px(ctx, '#3a2860', left, top + 9, width, 1);
  if (lit) {
    px(ctx, glow, left - 3, top - 4, width + 6, 9);
    px(ctx, tube, left, top - 1, width, 3);
    px(ctx, core, left + 2, top, width - 4, 1);
    for (let x = 6; x < width - 4; x += 12) px(ctx, tube, left + x, top + 4, 4, 3);
  } else {
    px(ctx, '#5a3070', left, top - 1, width, 3);
  }
}

/** Fortress: anti-gravity column (full screen height) with rising motes. */
export function drawGravityZone(ctx: Ctx, left: number, width: number, tick: number): void {
  ctx.save();
  px(ctx, 'rgba(150, 110, 255, 0.10)', left, 0, width, SCREEN_HEIGHT);
  for (let y = (tick * 0.5) % 12; y < SCREEN_HEIGHT; y += 12) {
    px(ctx, 'rgba(190, 160, 255, 0.55)', left, y, 1, 6);
    px(ctx, 'rgba(190, 160, 255, 0.55)', left + width - 1, y, 1, 6);
  }
  for (let i = 0; i < Math.max(3, Math.floor(width / 18)); i++) {
    const y = SCREEN_HEIGHT - ((tick * 0.9 + i * 47) % (SCREEN_HEIGHT + 20));
    const x = left + ((i * 53) % Math.max(8, width - 4));
    px(ctx, i % 2 === 0 ? '#d8c8ff' : '#a088ff', x, y, 2, 2);
  }
  ctx.restore();
}

/** Fortress laser gate: floor emitter + warning sightline + lethal beam. */
export function drawLaserGate(
  ctx: Ctx,
  sx: number,
  sy: number,
  phase: 'idle' | 'warning' | 'active',
  colH: number,
  fj: FlameJetObj,
  tick: number
): void {
  // Emitter (the beam goes up to a ceiling cap at full height)
  px(ctx, '#2a2e3a', sx - 8, sy - 6, 16, 6);
  px(ctx, '#6a7088', sx - 7, sy - 6, 14, 2);
  px(ctx, phase === 'idle' ? '#802020' : '#ff3030', sx - 2, sy - 4, 4, 2);
  px(ctx, '#2a2e3a', sx - 6, sy - fj.height - 4, 12, 4);
  px(ctx, phase === 'idle' ? '#802020' : '#ff3030', sx - 2, sy - fj.height, 4, 1);
  if (phase === 'warning') {
    if (tick % 4 < 2) {
      for (let y = sy - 8; y > sy - fj.height; y -= 6) px(ctx, 'rgba(255, 60, 60, 0.75)', sx - 1, y - 3, 2, 3);
    }
  } else if (phase === 'active') {
    const top = sy - colH;
    const w = tick % 2 === 0 ? 8 : 6;
    px(ctx, 'rgba(255, 40, 40, 0.45)', sx - w, top, w * 2, colH - 6);
    px(ctx, '#ff4040', sx - 3, top, 6, colH - 6);
    px(ctx, '#ffffff', sx - 1, top, 2, colH - 6);
  }
}

// ---------------------------------------------------------------------------
// Boss projectiles
// ---------------------------------------------------------------------------

export function drawSkinProjectile(ctx: Ctx, pr: ProjectileObj, sx: number, sy: number, tick: number): void {
  const r = pr.radius ?? 6;
  switch (pr.skin) {
    case 'icicle': {
      for (let i = 0; i < 16; i++) {
        const w = Math.max(1, Math.round(8 * (1 - i / 16)));
        px(ctx, i < 3 ? '#ffffff' : i % 4 === 0 ? '#88c8f0' : '#c8ecff', sx - w / 2, sy - 8 + i, w, 1);
      }
      px(ctx, '#ffffff', sx - 2, sy - 6, 1, 6);
      break;
    }
    case 'snowball': {
      ctx.fillStyle = '#f4fbff';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b8d8f0';
      ctx.beginPath();
      ctx.arc(sx + r * 0.25, sy + r * 0.3, r * 0.7, 0, Math.PI);
      ctx.fill();
      const rot = (tick * (pr.vx >= 0 ? 0.12 : -0.12) * 6) / Math.max(4, r);
      for (let k = 0; k < 3; k++) {
        const a = rot + (k * Math.PI * 2) / 3;
        px(ctx, '#9cc4e4', sx + Math.cos(a) * r * 0.55 - 1, sy + Math.sin(a) * r * 0.55 - 1, 2, 2);
      }
      break;
    }
    case 'seed': {
      px(ctx, '#5a3818', sx - 5, sy - 4, 10, 8);
      px(ctx, '#8a5a28', sx - 4, sy - 4, 7, 3);
      px(ctx, '#3f8a26', sx - 1, sy - 8, 2, 4);
      px(ctx, '#58b030', sx + 1, sy - 9, 4, 2);
      break;
    }
    case 'thorn': {
      const a = Math.atan2(pr.vy, pr.vx);
      const tx = Math.round(Math.cos(a) * 4);
      const ty = Math.round(Math.sin(a) * 4);
      px(ctx, '#1e4a14', sx - 2, sy - 2, 4, 4);
      px(ctx, '#86d048', sx + tx - 1, sy + ty - 1, 2, 2);
      break;
    }
    case 'sand': {
      px(ctx, '#a87838', sx - 5, sy - 4, 10, 8);
      px(ctx, '#d8a858', sx - 4, sy - 5, 7, 4);
      px(ctx, '#f0c878', sx - 2, sy - 4, 2, 2);
      break;
    }
    case 'scarab': {
      const leg = Math.floor(tick / 3) % 2;
      px(ctx, '#3a2a10', sx - 6, sy - 3 + leg, 12, 1);
      px(ctx, '#3a2a10', sx - 6, sy + 2 - leg, 12, 1);
      px(ctx, '#1aa098', sx - 4, sy - 4, 8, 8);
      px(ctx, '#f0c030', sx - 4, sy - 4, 8, 2);
      px(ctx, '#0c5c58', sx, sy - 2, 1, 6);
      px(ctx, '#ff4040', sx + (pr.vx >= 0 ? 3 : -4), sy - 1, 1, 1);
      break;
    }
    case 'neon': {
      const pink = Math.floor(tick / 4) % 2 === 0;
      ctx.save();
      ctx.fillStyle = pink ? 'rgba(255, 74, 216, 0.35)' : 'rgba(60, 240, 255, 0.35)';
      ctx.beginPath();
      ctx.arc(sx, sy, r + 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pink ? '#ff4ad8' : '#3cf0ff';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1, r - 3), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'spark': {
      const on = tick % 4 < 2;
      px(ctx, on ? '#ffffff' : '#ffe860', sx - 1, sy - 5, 2, 10);
      px(ctx, on ? '#ffe860' : '#ffffff', sx - 5, sy - 1, 10, 2);
      px(ctx, '#60c0ff', sx - 3, sy - 3, 2, 2);
      px(ctx, '#60c0ff', sx + 1, sy + 1, 2, 2);
      break;
    }
    case 'mine': {
      ctx.fillStyle = '#2a2e3a';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      px(ctx, '#6a7088', sx - 3, sy - 5, 3, 2);
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        px(ctx, '#9aa0b4', sx + Math.cos(a) * (r + 1) - 1, sy + Math.sin(a) * (r + 1) - 1, 2, 2);
      }
      px(ctx, tick % 10 < 5 ? '#ff3030' : '#601010', sx - 1, sy - 1, 3, 3);
      break;
    }
    case 'missile': {
      const a = Math.atan2(pr.vy, pr.vx);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a);
      px(ctx, tick % 4 < 2 ? '#ffd860' : '#ff7a14', -13, -2, 5, 4);
      px(ctx, '#9aa0b4', -8, -3, 12, 6);
      px(ctx, '#c8ccd8', -8, -3, 12, 2);
      px(ctx, '#e83020', 4, -2, 4, 4);
      px(ctx, '#5a6070', -8, -5, 3, 2);
      px(ctx, '#5a6070', -8, 3, 3, 2);
      ctx.restore();
      break;
    }
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// Scenery props (stand on the floor at sy)
// ---------------------------------------------------------------------------

const ZONE_SCENERY = new Set<string>([
  'ice_crystal',
  'pine_snow',
  'jungle_fern',
  'jungle_totem',
  'cactus',
  'obelisk',
  'neon_sign',
  'neon_lamp',
  'fortress_pylon',
  'fortress_antenna',
]);

export function isZoneScenery(kind: string): kind is ZoneSceneryKind {
  return ZONE_SCENERY.has(kind);
}

export function drawZoneScenery(ctx: Ctx, kind: ZoneSceneryKind, sx: number, sy: number, tick: number): void {
  switch (kind) {
    case 'ice_crystal': {
      const shards: Array<[number, number, number]> = [
        [-12, 18, 6],
        [-4, 30, 8],
        [6, 22, 7],
        [13, 12, 5],
      ];
      for (const [ox, h, w] of shards) {
        for (let i = 0; i < h; i++) {
          const ww = Math.max(1, Math.round(w * Math.min(1, (h - i) / (h * 0.35))));
          px(ctx, i % 5 === 0 ? '#e8f8ff' : '#88c8f0', sx + ox - ww / 2, sy - h + i, ww, 1);
        }
        px(ctx, '#ffffff', sx + ox - 1, sy - h + 3, 1, Math.floor(h * 0.6));
      }
      if (tick % 90 < 6) px(ctx, '#ffffff', sx - 4, sy - 32, 2, 2);
      break;
    }
    case 'pine_snow': {
      px(ctx, '#5a3818', sx - 3, sy - 14, 6, 14);
      const tiers: Array<[number, number]> = [
        [60, 30],
        [44, 24],
        [28, 18],
      ];
      for (const [base, half] of tiers) {
        for (let i = 0; i < 20; i++) {
          const w = Math.round(half * (i / 20));
          px(ctx, i % 6 === 0 ? '#1c4a30' : '#2a6440', sx - w, sy - base + i, w * 2, 1);
        }
        px(ctx, '#f4fbff', sx - Math.round(half * 0.5), sy - base + 9, Math.round(half), 2);
        px(ctx, '#f4fbff', sx - 3, sy - base + 1, 6, 3);
      }
      break;
    }
    case 'jungle_fern': {
      for (let k = -3; k <= 3; k++) {
        const len = 22 - Math.abs(k) * 3;
        const sway = Math.sin(tick * 0.05 + k) * 1.5;
        for (let i = 0; i < len; i++) {
          const t = i / len;
          const x = sx + k * 3 + (k * t * 9 + sway * t);
          const y = sy - Math.sin(t * Math.PI * 0.8) * (len * 0.9) - 2;
          px(ctx, i % 3 === 0 ? '#86d048' : '#3f8a26', x, y, 2, 2);
        }
      }
      break;
    }
    case 'jungle_totem': {
      for (let b = 0; b < 3; b++) {
        const y = sy - 22 - b * 22;
        px(ctx, '#5a3818', sx - 11, y, 22, 22);
        px(ctx, '#8a5a28', sx - 10, y + 1, 20, 3);
        px(ctx, b === 1 ? '#e8c030' : '#f0f0e0', sx - 7, y + 7, 4, 4);
        px(ctx, b === 1 ? '#e8c030' : '#f0f0e0', sx + 3, y + 7, 4, 4);
        px(ctx, '#1c1008', sx - 5, y + 9, 2, 2);
        px(ctx, '#1c1008', sx + 5, y + 9, 2, 2);
        px(ctx, '#c03020', sx - 5, y + 15, 10, 3);
      }
      px(ctx, '#3f8a26', sx - 16, sy - 70, 32, 4);
      px(ctx, '#58b030', sx - 12, sy - 74, 24, 4);
      break;
    }
    case 'cactus': {
      px(ctx, '#2f7a38', sx - 5, sy - 56, 10, 56);
      px(ctx, '#4aa050', sx - 3, sy - 56, 3, 56);
      px(ctx, '#2f7a38', sx - 16, sy - 36, 11, 6);
      px(ctx, '#2f7a38', sx - 16, sy - 50, 6, 16);
      px(ctx, '#2f7a38', sx + 5, sy - 28, 10, 6);
      px(ctx, '#2f7a38', sx + 10, sy - 44, 6, 18);
      for (let y = sy - 52; y < sy - 4; y += 7) px(ctx, '#d8f0a0', sx + 4, y, 1, 1);
      if (tick % 240 < 120) px(ctx, '#ff60a0', sx - 2, sy - 60, 4, 4);
      break;
    }
    case 'obelisk': {
      for (let i = 0; i < 90; i++) {
        const w = Math.round(9 - (i / 90) * 4);
        px(ctx, i < 6 ? '#f0c030' : i % 2 === 0 ? '#d8b070' : '#c8a060', sx - w, sy - 90 + i, w * 2, 1);
      }
      for (let y = sy - 74; y < sy - 10; y += 12) {
        px(ctx, '#8a6a38', sx - 3, y, 6, 2);
        px(ctx, '#8a6a38', sx - 1, y + 4, 2, 4);
      }
      px(ctx, '#a88850', sx - 13, sy - 6, 26, 6);
      break;
    }
    case 'neon_sign': {
      px(ctx, '#3a3448', sx - 2, sy - 50, 4, 50);
      px(ctx, '#1c1030', sx - 22, sy - 86, 44, 36);
      const on = (tick >> 4) % 4 !== 3;
      const c1 = on ? '#ff4ad8' : '#5a2050';
      const c2 = on ? '#3cf0ff' : '#1a4a50';
      px(ctx, c1, sx - 20, sy - 84, 40, 2);
      px(ctx, c1, sx - 20, sy - 54, 40, 2);
      px(ctx, c1, sx - 20, sy - 84, 2, 32);
      px(ctx, c1, sx + 18, sy - 84, 2, 32);
      // A lightning-bolt tube
      px(ctx, c2, sx + 2, sy - 78, 4, 8);
      px(ctx, c2, sx - 2, sy - 71, 8, 3);
      px(ctx, c2, sx - 4, sy - 68, 4, 10);
      break;
    }
    case 'neon_lamp': {
      px(ctx, '#3a3448', sx - 2, sy - 70, 4, 70);
      px(ctx, '#3a3448', sx - 2, sy - 72, 16, 4);
      px(ctx, '#ff4ad8', sx + 9, sy - 68, 8, 3);
      ctx.save();
      ctx.globalAlpha = 0.12 + (tick % 120 < 4 ? 0.1 : 0);
      ctx.fillStyle = '#ff9af0';
      ctx.beginPath();
      ctx.moveTo(sx + 9, sy - 66);
      ctx.lineTo(sx + 17, sy - 66);
      ctx.lineTo(sx + 32, sy);
      ctx.lineTo(sx - 6, sy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'fortress_pylon': {
      px(ctx, '#3a3e4c', sx - 8, sy - 92, 16, 92);
      px(ctx, '#6a7088', sx - 7, sy - 92, 3, 92);
      for (let y = sy - 84; y < sy - 4; y += 16) {
        px(ctx, '#f0b818', sx - 8, y, 16, 3);
        px(ctx, '#1c1a1e', sx - 4, y, 4, 3);
      }
      px(ctx, '#2a2e3a', sx - 12, sy - 96, 24, 6);
      px(ctx, tick % 40 < 20 ? '#ff3030' : '#601010', sx - 2, sy - 100, 4, 4);
      break;
    }
    case 'fortress_antenna': {
      px(ctx, '#3a3e4c', sx - 3, sy - 40, 6, 40);
      px(ctx, '#2a2e3a', sx - 10, sy - 6, 20, 6);
      const a = Math.sin(tick * 0.02) * 0.6;
      ctx.save();
      ctx.translate(sx, sy - 42);
      ctx.rotate(a);
      ctx.fillStyle = '#9aa0b4';
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 8, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#c8ccd8';
      ctx.fillRect(-1, -14, 2, 14);
      ctx.fillStyle = tick % 30 < 15 ? '#40f0ff' : '#1a5a60';
      ctx.fillRect(-2, -17, 4, 4);
      ctx.restore();
      break;
    }
  }
}
