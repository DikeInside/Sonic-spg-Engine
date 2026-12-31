import { blinkOn } from '../game/accessibility';
import { SCREEN_HEIGHT } from '../engine/constants';
import { type FlameJetObj, type ProjectileObj, ZONE_SCENERY_KINDS, type ZoneSceneryKind } from '../game/objectTypes';
import { drawCampaignScenery } from './campaignArt';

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
  const lit = state === 'on' || (state === 'warning' && blinkOn(tick, 6, 3));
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
    if (blinkOn(tick, 4, 2)) {
      for (let y = sy - 8; y > sy - fj.height; y -= 6) px(ctx, 'rgba(255, 60, 60, 0.75)', sx - 1, y - 3, 2, 3);
    }
  } else if (phase === 'active') {
    const top = sy - colH;
    const w = blinkOn(tick, 2, 1) ? 8 : 6;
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
      const leg = Math.floor(tick / 3) % 2; // non è un lampo: le zampe si muovono
      px(ctx, '#3a2a10', sx - 6, sy - 3 + leg, 12, 1);
      px(ctx, '#3a2a10', sx - 6, sy + 2 - leg, 12, 1);
      px(ctx, '#1aa098', sx - 4, sy - 4, 8, 8);
      px(ctx, '#f0c030', sx - 4, sy - 4, 8, 2);
      px(ctx, '#0c5c58', sx, sy - 2, 1, 6);
      px(ctx, '#ff4040', sx + (pr.vx >= 0 ? 3 : -4), sy - 1, 1, 1);
      break;
    }
    case 'neon': {
      const pink = blinkOn(tick, 8, 4);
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
      const on = blinkOn(tick, 4, 2);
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
      px(ctx, blinkOn(tick, 10, 5) ? '#ff3030' : '#601010', sx - 1, sy - 1, 3, 3);
      break;
    }
    case 'missile': {
      const a = Math.atan2(pr.vy, pr.vx);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a);
      px(ctx, blinkOn(tick, 4, 2) ? '#ffd860' : '#ff7a14', -13, -2, 5, 4);
      px(ctx, '#9aa0b4', -8, -3, 12, 6);
      px(ctx, '#c8ccd8', -8, -3, 12, 2);
      px(ctx, '#e83020', 4, -2, 4, 4);
      px(ctx, '#5a6070', -8, -5, 3, 2);
      px(ctx, '#5a6070', -8, 3, 3, 2);
      ctx.restore();
      break;
    }
    case 'glyph': {
      // Sfera runica delle rovine: anello turchese che pulsa con una runa al centro.
      const pulse = blinkOn(tick, 12, 6);
      px(ctx, '#0b3a44', sx - 5, sy - 3, 10, 6);
      px(ctx, '#0b3a44', sx - 3, sy - 5, 6, 10);
      px(ctx, pulse ? '#7ff6ff' : '#2fd0e0', sx - 4, sy - 2, 8, 4);
      px(ctx, pulse ? '#7ff6ff' : '#2fd0e0', sx - 2, sy - 4, 4, 8);
      px(ctx, '#e8ffff', sx - 1, sy - 3, 2, 6);
      px(ctx, '#e8ffff', sx - 2, sy - 1, 4, 1);
      px(ctx, 'rgba(127, 246, 255, 0.35)', sx - Math.sign(pr.vx || 1) * 10 - 2, sy - 1, 4, 2);
      break;
    }
    case 'laser': {
      // Lampo laser: lungo, bianco al centro, magenta ai bordi, con scia.
      const dir = Math.sign(pr.vx || 1);
      const len = 16;
      const x0 = dir > 0 ? sx - len : sx;
      // Scia dietro il lampo, nel verso opposto a quello di marcia.
      px(ctx, 'rgba(255, 79, 216, 0.35)', dir > 0 ? x0 - 6 : x0, sy - 3, len + 6, 6);
      px(ctx, '#ff4fd8', x0, sy - 2, len, 4);
      px(ctx, blinkOn(tick + 2, 4, 2) ? '#ffd6f4' : '#ffffff', x0 + 1, sy - 1, len - 2, 2);
      break;
    }
    case 'shard': {
      // Scheggia di ghiaccio che gira.
      const f = Math.floor(tick / 3) % 2; // non è un lampo: la scheggia gira
      if (f === 0) {
        px(ctx, '#0b2a4a', sx - 3, sy - 1, 6, 3);
        px(ctx, '#c8ecff', sx - 2, sy - 1, 4, 2);
        px(ctx, '#ffffff', sx - 2, sy - 1, 1, 1);
      } else {
        px(ctx, '#0b2a4a', sx - 1, sy - 3, 3, 6);
        px(ctx, '#c8ecff', sx - 1, sy - 2, 2, 4);
        px(ctx, '#ffffff', sx - 1, sy - 2, 1, 1);
      }
      break;
    }
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// Scenery props (stand on the floor at sy)
// ---------------------------------------------------------------------------

const ZONE_SCENERY = new Set<string>(ZONE_SCENERY_KINDS);

export function isZoneScenery(kind: string): kind is ZoneSceneryKind {
  return ZONE_SCENERY.has(kind);
}

/**
 * Biome-themed 16-bit pixel-art bumpers (crystal star in Glacier, golden lapis sun in Desert,
 * cyber neon bumper in Neon, plasma core node in Fortress). Returns true if drawn.
 */
export function drawBiomeBumper(
  ctx: Ctx,
  biome: string,
  sx: number,
  sy: number,
  hitTimer: number,
  tick: number
): boolean {
  if (biome !== 'ice' && biome !== 'desert' && biome !== 'neon' && biome !== 'fortress') {
    return false;
  }
  const hit = hitTimer > 0;
  const r = hit ? 14 : 12;
  const drawOct = (rad: number, col: string) => {
    for (let dy = -rad; dy <= rad; dy++) {
      const hw = Math.round(Math.sqrt(rad * rad - dy * dy));
      px(ctx, col, sx - hw, sy + dy, hw * 2, 1);
    }
  };

  if (biome === 'ice') {
    // Faceted Glacial Crystal Bumper (diamond silhouette, indigo contour, bright cyan-white star)
    drawOct(r + 1, '#0c1038');
    drawOct(r, hit ? '#ffffff' : '#3080d8');
    drawOct(r - 2, hit ? '#ffe868' : '#78dcff');
    px(ctx, '#ffffff', sx - 2, sy - (r - 1), 4, (r - 1) * 2);
    px(ctx, '#ffffff', sx - (r - 1), sy - 2, (r - 1) * 2, 4);
    px(ctx, hit ? '#fff8b8' : '#d8ffff', sx - 4, sy - 4, 8, 8);
    return true;
  }
  if (biome === 'desert') {
    // Sculpted Golden Sun & Lapis Medallion Bumper
    drawOct(r + 1, '#381424');
    drawOct(r, hit ? '#ffffff' : '#f0a828');
    drawOct(r - 2, hit ? '#fff8a0' : '#ffe478');
    drawOct(r - 5, '#106078');
    drawOct(r - 6, hit ? '#ffffff' : '#24d8d8');
    px(ctx, '#ffffff', sx - 2, sy - 3, 3, 2);
    return true;
  }
  if (biome === 'neon') {
    // Cyber Arcade Neon Bumper (pulsing magenta/cyan ring + bright gold core)
    const swap = blinkOn(tick, 16, 8);
    drawOct(r + 1, '#060410');
    drawOct(r, hit ? '#ffffff' : swap ? '#ff24a4' : '#24f4ff');
    drawOct(r - 3, '#140c30');
    drawOct(r - 5, hit ? '#ffe848' : swap ? '#24f4ff' : '#ff24a4');
    px(ctx, '#ffffff', sx - 2, sy - 2, 4, 4);
    return true;
  }
  // Fortress: Armored Titanium Plasma Core Node
  drawOct(r + 1, '#080c18');
  drawOct(r, '#44546c');
  drawOct(r - 2, '#98aec8');
  drawOct(r - 4, '#121828');
  drawOct(r - 5, hit ? '#ffffff' : blinkOn(tick, 12, 6) ? '#ff3038' : '#38ecff');
  px(ctx, '#ffffff', sx - 2, sy - 2, 4, 4);
  return true;
}

export function drawZoneScenery(ctx: Ctx, kind: ZoneSceneryKind, sx: number, sy: number, tick: number): void {
  switch (kind) {
    case 'harbor_sail': {
      // I due ferzi stanno dietro al passaggio. Il rombo riprende il segnale di salto in volo.
      const ink = '#29204c';
      const draw = (c: string, x: number, y: number, w: number, h: number) => px(ctx, c, sx + x, sy + y, w, h);
      draw(ink, -3, -95, 6, 95);
      draw('#d27440', -2, -93, 4, 91);
      draw('#ffd27c', -2, -92, 1, 90);
      draw(ink, -6, -8, 12, 8);
      draw('#df8651', -5, -7, 10, 2);
      draw('#ffda6b', -3, -97, 6, 5);
      // Vela arancio e fiocco turchese, con cuciture sulle diagonali.
      for (let i = 0; i < 32; i++) {
        const w = 3 + Math.floor(i * 1.25);
        const y = -82 + i * 2;
        draw(ink, 4, y, w, 2);
        draw(i < 6 || (i >= 21 && i < 25) ? '#fff1be' : '#f35742', 5, y, w - 2, 2);
        if (w > 9) draw('#ffaf56', w - 2, y, 4, 2);
        if (i >= 8) {
          const jib = i - 5;
          draw(ink, -4 - jib, y, jib, 2);
          draw(i < 14 || i >= 28 ? '#a4f5ea' : '#189ba6', -3 - jib, y, jib - 2, 2);
        }
      }
      for (let y = -7; y <= 7; y++) {
        const r = 7 - Math.abs(y);
        draw(ink, 15 - r, -47 + y, 2 * r + 1, 1);
        if (r >= 2) draw('#ffe888', 17 - r, -47 + y, 2 * r - 3, 1);
      }
      draw(ink, -32, -18, 79, 3);
      draw('#e29958', -31, -18, 77, 1);
      for (let i = 0; i < 12; i++) {
        const y = -92 + Math.round(2 * Math.sin(i * 0.6 - tick * 0.14));
        draw(i < 4 ? '#ffda6b' : '#ec3952', 3 + i * 2, y, 2, 7 - Math.floor(i / 2));
      }
      break;
    }
    case 'ice_crystal': {
      // Faceted crystalline ice cluster with deep indigo 1px outline, cyan-cobalt facets & animated glint
      const shards: Array<[number, number, number]> = [
        [-13, 20, 7],
        [-3, 34, 10],
        [7, 25, 8],
        [14, 15, 6],
      ];
      for (const [ox, h, w] of shards) {
        for (let i = 0; i < h; i++) {
          const ww = Math.max(2, Math.round(w * Math.min(1, (i + 2) / (h * 0.35))));
          const half = Math.floor(ww / 2);
          const x0 = sx + ox - half;
          const y0 = sy - h + i;
          px(ctx, '#0c1038', x0 - 1, y0, ww + 2, 1);
          px(ctx, i < 5 ? '#ffffff' : '#80ecff', x0, y0, Math.max(1, half), 1);
          px(ctx, i < 5 ? '#b8f4ff' : '#3080d8', x0 + Math.max(1, half), y0, ww - Math.max(1, half), 1);
        }
        px(ctx, '#0c1038', sx + ox - 1, sy - h - 1, 2, 1);
        px(ctx, '#ffffff', sx + ox - 1, sy - h + 3, 1, Math.floor(h * 0.55));
      }
      // Snow bank base
      px(ctx, '#0c1038', sx - 18, sy - 4, 36, 4);
      px(ctx, '#d8fbff', sx - 17, sy - 3, 34, 2);
      px(ctx, '#ffffff', sx - 14, sy - 3, 20, 1);
      if (tick % 70 < 10) {
        const sp = Math.floor((tick % 70) / 3);
        px(ctx, '#ffffff', sx - 4 - sp, sy - 35, 1 + sp * 2, 1);
        px(ctx, '#ffffff', sx - 4, sy - 35 - sp, 1, 1 + sp * 2);
      }
      break;
    }
    case 'pine_snow': {
      // Shaded snow-laden alpine pine with crisp dark contour & tiered frosted boughs
      px(ctx, '#140c18', sx - 5, sy - 16, 10, 16);
      px(ctx, '#6c3c1c', sx - 4, sy - 16, 5, 16);
      px(ctx, '#401e18', sx + 1, sy - 16, 3, 16);
      const tiers: Array<[number, number, number]> = [
        [66, 28, 22],
        [48, 23, 20],
        [30, 17, 18],
      ];
      for (const [base, half, th] of tiers) {
        for (let i = 0; i < th; i++) {
          const w = Math.max(2, Math.round(half * ((i + 2) / th)));
          px(ctx, '#081c24', sx - w - 1, sy - base + i, w * 2 + 2, 1);
          px(ctx, '#288058', sx - w, sy - base + i, w, 1);
          px(ctx, '#124c3c', sx, sy - base + i, w, 1);
          if (i < 5) {
            px(ctx, '#ffffff', sx - w, sy - base + i, Math.max(2, w + 1), 1);
            px(ctx, '#a8e4ff', sx + 1, sy - base + i, Math.max(1, w - 1), 1);
          }
        }
        // Draped snow lip along bough rim
        px(ctx, '#b8ecff', sx - Math.round(half * 0.72), sy - base + th - 4, Math.round(half * 1.44), 3);
        px(ctx, '#ffffff', sx - Math.round(half * 0.65), sy - base + th - 4, Math.round(half * 0.9), 2);
      }
      break;
    }
    case 'jungle_fern': {
      // Swaying tropical fern + vibrant pink hibiscus bloom, dark outlined!
      for (let k = -3; k <= 3; k++) {
        const len = 24 - Math.abs(k) * 3;
        const sway = Math.sin(tick * 0.055 + k * 0.8) * 1.8;
        for (let i = 0; i < len; i++) {
          const t = i / len;
          const x = sx + k * 3 + (k * t * 10 + sway * t);
          const y = sy - Math.sin(t * Math.PI * 0.82) * (len * 0.95) - 2;
          px(ctx, '#0c2818', x - 1, y - 1, 4, 4);
          px(ctx, i % 3 === 0 ? '#9cf438' : '#28b030', x, y, 2, 2);
        }
      }
      // Central tropical blossom
      const bob = Math.round(Math.sin(tick * 0.06) * 1);
      px(ctx, '#140814', sx - 5, sy - 16 + bob, 10, 8);
      px(ctx, '#ff3898', sx - 4, sy - 15 + bob, 8, 6);
      px(ctx, '#ff90c8', sx - 3, sy - 15 + bob, 4, 3);
      px(ctx, '#ffe438', sx - 1, sy - 13 + bob, 2, 2);
      break;
    }
    case 'jungle_totem': {
      // Carved Mayan emerald-and-gold tiki totem with dark outline, sculpted faces & glowing eyes
      px(ctx, '#140814', sx - 13, sy - 76, 26, 76);
      for (let b = 0; b < 3; b++) {
        const y = sy - 24 - b * 24;
        px(ctx, '#401e18', sx - 12, y, 24, 23);
        px(ctx, '#7c4824', sx - 11, y + 1, 16, 21);
        px(ctx, '#b47438', sx - 11, y + 1, 4, 21);
        px(ctx, '#140814', sx - 12, y + 22, 24, 2);
        // Glowing eyes (pulse slightly on middle mask!)
        const eyeCol = b === 1 ? (tick % 60 < 30 ? '#38ff90' : '#a0ff60') : '#ffe448';
        px(ctx, '#140814', sx - 9, y + 6, 7, 6);
        px(ctx, '#140814', sx + 2, y + 6, 7, 6);
        px(ctx, eyeCol, sx - 8, y + 7, 5, 4);
        px(ctx, eyeCol, sx + 3, y + 7, 5, 4);
        px(ctx, '#140814', sx - 6, y + 8, 2, 2);
        px(ctx, '#140814', sx + 5, y + 8, 2, 2);
        // Sculpted crimson/gold mouth with teeth
        px(ctx, '#140814', sx - 8, y + 14, 16, 6);
        px(ctx, '#d82828', sx - 7, y + 15, 14, 4);
        for (let tx = -5; tx <= 3; tx += 4) px(ctx, '#fff8d8', sx + tx, y + 15, 2, 2);
      }
      // Feathered emerald crown
      px(ctx, '#0c2818', sx - 18, sy - 78, 36, 8);
      px(ctx, '#28b030', sx - 17, sy - 77, 34, 5);
      px(ctx, '#9cf438', sx - 14, sy - 77, 20, 2);
      px(ctx, '#ffe438', sx - 4, sy - 76, 8, 4);
      break;
    }
    case 'cactus': {
      // Shaded ribbed saguaro cactus with 1px dark contour, highlights, spines & blooming desert flower
      px(ctx, '#0c2818', sx - 7, sy - 60, 14, 60);
      px(ctx, '#146834', sx - 6, sy - 59, 12, 59);
      px(ctx, '#2cb044', sx - 5, sy - 59, 6, 59);
      px(ctx, '#88ec58', sx - 4, sy - 58, 2, 57);
      // Left arm
      px(ctx, '#0c2818', sx - 18, sy - 52, 9, 20);
      px(ctx, '#0c2818', sx - 18, sy - 38, 12, 9);
      px(ctx, '#2cb044', sx - 17, sy - 51, 5, 18);
      px(ctx, '#146834', sx - 12, sy - 51, 2, 18);
      px(ctx, '#2cb044', sx - 17, sy - 37, 11, 6);
      px(ctx, '#88ec58', sx - 16, sy - 50, 2, 14);
      // Right arm
      px(ctx, '#0c2818', sx + 6, sy - 30, 12, 9);
      px(ctx, '#0c2818', sx + 10, sy - 46, 9, 22);
      px(ctx, '#2cb044', sx + 6, sy - 29, 10, 6);
      px(ctx, '#2cb044', sx + 11, sy - 45, 5, 20);
      px(ctx, '#146834', sx + 16, sy - 45, 2, 20);
      px(ctx, '#88ec58', sx + 12, sy - 44, 2, 14);
      // Spines & bright desert flower on crown
      for (let y = sy - 54; y < sy - 6; y += 8) {
        px(ctx, '#fff8b8', sx - 7, y, 2, 1);
        px(ctx, '#fff8b8', sx + 6, y + 3, 2, 1);
      }
      px(ctx, '#381424', sx - 4, sy - 65, 8, 6);
      px(ctx, '#ff4090', sx - 3, sy - 64, 6, 4);
      px(ctx, '#ffe848', sx - 1, sy - 63, 2, 2);
      break;
    }
    case 'obelisk': {
      // Sculpted Egyptian sandstone obelisk with gilded capstone, turquoise lapis inlay & dark outline
      for (let i = 0; i < 92; i++) {
        const w = Math.max(2, Math.round(10 - (i / 92) * 4));
        const y0 = sy - 92 + i;
        px(ctx, '#381424', sx - w - 1, y0, w * 2 + 2, 1);
        if (i < 12) {
          px(ctx, '#fff8b8', sx - w, y0, w, 1);
          px(ctx, '#f0a828', sx, y0, w, 1);
        } else {
          px(ctx, '#ffe084', sx - w, y0, 3, 1);
          px(ctx, '#e09838', sx - w + 3, y0, w - 2, 1);
          px(ctx, '#9c481c', sx + 1, y0, w - 1, 1);
        }
      }
      // Glowing turquoise hieroglyphs
      for (let y = sy - 74; y < sy - 14; y += 14) {
        px(ctx, '#106078', sx - 4, y, 8, 7);
        px(ctx, '#20d0d0', sx - 3, y + 1, 6, 2);
        px(ctx, '#80fff0', sx - 1, y + 3, 2, 3);
      }
      px(ctx, '#381424', sx - 15, sy - 8, 30, 8);
      px(ctx, '#e09838', sx - 14, sy - 7, 28, 6);
      px(ctx, '#ffe898', sx - 14, sy - 7, 28, 2);
      break;
    }
    case 'neon_sign': {
      // Animated Studiopolis/Casino Night neon billboard with chrome frame & pulsing bolt
      px(ctx, '#060410', sx - 4, sy - 52, 8, 52);
      px(ctx, '#362a6c', sx - 3, sy - 52, 5, 52);
      px(ctx, '#8878c8', sx - 2, sy - 52, 2, 52);
      // Outer housing
      px(ctx, '#060410', sx - 25, sy - 90, 50, 40);
      px(ctx, '#201844', sx - 24, sy - 89, 48, 38);
      px(ctx, '#100824', sx - 22, sy - 87, 44, 34);
      const on = (tick >> 4) % 5 !== 4;
      const c1 = on ? '#ff24a4' : '#5c1848';
      const c2 = on ? '#24f4ff' : '#14485c';
      px(ctx, c1, sx - 22, sy - 87, 44, 2);
      px(ctx, c1, sx - 22, sy - 55, 44, 2);
      px(ctx, c1, sx - 22, sy - 87, 2, 34);
      px(ctx, c1, sx + 20, sy - 87, 2, 34);
      if (on) {
        px(ctx, '#ffd0f0', sx - 20, sy - 86, 40, 1);
        // Animated corner chase bulbs
        const bulb = blinkOn(tick, 16, 8);
        px(ctx, bulb ? '#ffe030' : '#ffffff', sx - 20, sy - 85, 3, 3);
        px(ctx, bulb ? '#ffffff' : '#ffe030', sx + 17, sy - 85, 3, 3);
        px(ctx, bulb ? '#ffffff' : '#ffe030', sx - 20, sy - 58, 3, 3);
        px(ctx, bulb ? '#ffe030' : '#ffffff', sx + 17, sy - 58, 3, 3);
      }
      // Glowing cyan lightning bolt with white inner core
      px(ctx, c2, sx + 1, sy - 81, 6, 9);
      px(ctx, c2, sx - 4, sy - 73, 12, 4);
      px(ctx, c2, sx - 6, sy - 70, 6, 11);
      if (on) {
        px(ctx, '#ffffff', sx + 3, sy - 80, 2, 7);
        px(ctx, '#ffffff', sx - 2, sy - 72, 8, 2);
        px(ctx, '#ffffff', sx - 4, sy - 69, 2, 9);
      }
      break;
    }
    case 'neon_lamp': {
      // Shaded cyber streetlamp with glowing dual-tone dome & atmospheric light cone
      px(ctx, '#060410', sx - 4, sy - 74, 8, 74);
      px(ctx, '#362a6c', sx - 3, sy - 73, 5, 73);
      px(ctx, '#8878c8', sx - 2, sy - 73, 2, 73);
      px(ctx, '#060410', sx - 4, sy - 76, 22, 6);
      px(ctx, '#6858a8', sx - 3, sy - 75, 20, 4);
      px(ctx, '#ff24a4', sx + 8, sy - 71, 10, 4);
      px(ctx, '#ffffff', sx + 10, sy - 70, 6, 2);
      ctx.save();
      ctx.globalAlpha = 0.14 + (tick % 96 < 4 ? 0.09 : 0);
      ctx.fillStyle = '#ff80dc';
      ctx.beginPath();
      ctx.moveTo(sx + 8, sy - 67);
      ctx.lineTo(sx + 18, sy - 67);
      ctx.lineTo(sx + 34, sy);
      ctx.lineTo(sx - 6, sy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'fortress_pylon': {
      // Death Egg heavy armored reactor pylon with dark outline, beveled steel, hazard stripes & energy core
      px(ctx, '#080c18', sx - 10, sy - 96, 20, 96);
      px(ctx, '#44546c', sx - 9, sy - 95, 18, 95);
      px(ctx, '#98aec8', sx - 8, sy - 95, 4, 95);
      px(ctx, '#243044', sx + 4, sy - 95, 5, 95);
      for (let y = sy - 86; y < sy - 6; y += 18) {
        px(ctx, '#080c18', sx - 9, y - 1, 18, 6);
        for (let xx = -8; xx < 8; xx += 4) {
          px(ctx, ((xx + 8) & 4) === 0 ? '#f8c020' : '#141824', sx + xx, y, 4, 4);
        }
      }
      // Top beacon cap
      px(ctx, '#080c18', sx - 14, sy - 100, 28, 9);
      px(ctx, '#6c809c', sx - 13, sy - 99, 26, 7);
      px(ctx, '#d8e8f8', sx - 13, sy - 99, 26, 2);
      const alert = tick % 36 < 18;
      px(ctx, '#080c18', sx - 4, sy - 106, 8, 7);
      px(ctx, alert ? '#ff3038' : '#681018', sx - 3, sy - 105, 6, 5);
      if (alert) px(ctx, '#ffd8c0', sx - 2, sy - 104, 2, 2);
      break;
    }
    case 'fortress_antenna': {
      // Rotating orbital radar dish with dark outline, metallic pedestal & cyan pulse emitter
      px(ctx, '#080c18', sx - 12, sy - 8, 24, 8);
      px(ctx, '#44546c', sx - 11, sy - 7, 22, 6);
      px(ctx, '#b4c8e0', sx - 11, sy - 7, 22, 2);
      px(ctx, '#080c18', sx - 4, sy - 42, 8, 35);
      px(ctx, '#6c809c', sx - 3, sy - 41, 5, 34);
      px(ctx, '#b4c8e0', sx - 2, sy - 41, 2, 34);
      const a = Math.sin(tick * 0.025) * 0.55;
      ctx.save();
      ctx.translate(sx, sy - 44);
      ctx.rotate(a);
      px(ctx, '#080c18', -20, -2, 40, 6);
      px(ctx, '#44546c', -18, -1, 36, 4);
      px(ctx, '#d8e8f8', -16, -1, 24, 2);
      px(ctx, '#080c18', -2, -16, 4, 15);
      px(ctx, '#b4c8e0', -1, -15, 2, 14);
      const ping = tick % 30 < 15;
      px(ctx, '#080c18', -3, -20, 6, 6);
      px(ctx, ping ? '#38ecff' : '#14586c', -2, -19, 4, 4);
      if (ping) px(ctx, '#ffffff', -1, -18, 2, 2);
      ctx.restore();
      break;
    }
    default:
      drawCampaignScenery(ctx, kind, sx, sy, tick);
  }
}
