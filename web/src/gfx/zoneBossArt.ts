import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/constants';
import type { BossObj } from '../game/objects';
import {
  PHARAOH_PILLAR_ACTIVE,
  ZoneBossKind,
  frostOffsets,
  pharaohWind,
  zoneBossFloorY,
} from '../game/zoneBosses';
import type { EggmobileTint, SpriteAtlas } from './pixelAtlas';

/**
 * Zone 4–8 bosses: Eggmobile with selective metallic-hull palette swap (keeping Robotnik's face,
 * nose and mustache authentic!), dark-outlined pixel-art weapons, and crisp telegraphs.
 */

type Ctx = CanvasRenderingContext2D;

const px = (ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void => {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

const HULL_TINT: Record<ZoneBossKind, EggmobileTint> = {
  eggmobile_frost: 'frost',
  eggmobile_blizzard: 'blizzard',
  eggmobile_thorn: 'thorn',
  eggmobile_mantis: 'mantis',
  eggmobile_drill: 'drill',
  eggmobile_pharaoh: 'pharaoh',
  eggmobile_disco: 'disco',
  eggmobile_pinball: 'pinball',
  eggmobile_guardian: 'guardian',
  eggmobile_omega: 'omega',
};

const EXHAUST: Record<ZoneBossKind, [string, string]> = {
  eggmobile_frost: ['#60d8ff', '#ffffff'],
  eggmobile_blizzard: ['#a8e8ff', '#ffffff'],
  eggmobile_thorn: ['#58c040', '#e8ffb0'],
  eggmobile_mantis: ['#a8e040', '#ffffff'],
  eggmobile_drill: ['#ff9018', '#fff080'],
  eggmobile_pharaoh: ['#f0c030', '#fff8c0'],
  eggmobile_disco: ['#ff4ad8', '#ffffff'],
  eggmobile_pinball: ['#3cf0ff', '#ffffff'],
  eggmobile_guardian: ['#9aa0ff', '#ffffff'],
  eggmobile_omega: ['#ff3020', '#ffd860'],
};

function downArrow(ctx: Ctx, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 5, y);
  ctx.lineTo(x + 5, y);
  ctx.lineTo(x, y + 6);
  ctx.closePath();
  ctx.fill();
}

function dashedColumn(ctx: Ctx, x: number, top: number, bottom: number, color: string, tick: number): void {
  for (let y = top + ((tick >> 1) % 8); y < bottom; y += 8) px(ctx, color, x - 1, y, 2, 4);
}

function floorMarker(ctx: Ctx, x: number, floorSy: number, halfW: number, tick: number, hot: string, cold: string): void {
  const blink = tick % 6 < 3;
  px(ctx, blink ? hot : cold, x - halfW, floorSy - 3, halfW * 2, 3);
  for (let k = 0; k < 2; k++) downArrow(ctx, x, floorSy - 30 + k * 9 + ((tick >> 1) % 4), blink ? hot : cold);
}

/** Behind the hull: telegraphs, beams and big weapon parts. */
function drawBack(ctx: Ctx, b: BossObj, kind: ZoneBossKind, bx: number, by: number, floorSy: number, camX: number, tick: number): void {
  const active = b.state === 'active';
  const st = b.zState ?? '';
  const sx = (wx: number | undefined): number => Math.floor((wx ?? b.x) - camX);
  switch (kind) {
    case 'eggmobile_frost':
      if (active && st === 'aim') {
        for (const off of frostOffsets(Boolean(b.enraged))) {
          const x = sx((b.aimX ?? b.x) + off);
          floorMarker(ctx, x, floorSy, 10, tick, '#e8f8ff', '#60b8f0');
        }
      }
      break;
    case 'eggmobile_mantis':
      if (active && st === 'aim') {
        const dir = (b.facing ?? -1) as number;
        const y = floorSy - 40;
        for (let x = bx + dir * 40; dir > 0 ? x < SCREEN_WIDTH : x > 0; x += dir * 14) {
          if (tick % 6 < 4) px(ctx, 'rgba(232, 255, 160, 0.7)', x, y, 6, 2);
        }
      }
      break;
    case 'eggmobile_pharaoh':
      if (active && st === 'pillar') {
        const t = b.zTimer ?? 0;
        for (const ax of [b.aimX, b.aimX2]) {
          if (ax === undefined) continue;
          const x = sx(ax);
          if (t >= PHARAOH_PILLAR_ACTIVE) {
            // Bubbling sand mound
            const h = 3 + ((tick >> 2) % 3);
            px(ctx, '#d8a858', x - 12, floorSy - h, 24, h);
            px(ctx, '#f0c878', x - 8, floorSy - h - 2, 16, 2);
            if (tick % 6 < 3) downArrow(ctx, x, floorSy - 28, '#ffd860');
          } else {
            const top = floorSy - 150;
            px(ctx, 'rgba(216, 168, 88, 0.55)', x - 14, top, 28, floorSy - top);
            px(ctx, '#e8c070', x - 10, top, 20, floorSy - top);
            for (let y = top + ((tick * 3) % 12); y < floorSy; y += 12) px(ctx, '#fff0c0', x - 6 + ((y >> 3) % 3) * 4, y, 3, 3);
            px(ctx, '#f0c878', x - 16, top - 6, 32, 8);
          }
        }
      }
      break;
    case 'eggmobile_omega':
      if (active && (st === 'laser_aim' || st === 'laser')) {
        for (const ax of [b.aimX, b.aimX2]) {
          if (ax === undefined) continue;
          const x = sx(ax);
          if (st === 'laser_aim') {
            dashedColumn(ctx, x, by + 24, floorSy, tick % 4 < 2 ? '#ff4040' : '#ffffff', tick);
          } else {
            const top = by + 20;
            const w = tick % 2 === 0 ? 20 : 16;
            px(ctx, 'rgba(255, 40, 40, 0.6)', x - w / 2, top, w, floorSy - top);
            px(ctx, '#ff8080', x - 5, top, 10, floorSy - top);
            px(ctx, '#ffffff', x - 2, top, 4, floorSy - top);
            px(ctx, tick % 2 === 0 ? '#ffffff' : '#ff6060', x - 14, floorSy - 4, 28, 4);
          }
        }
      }
      if (active && st === 'slam_aim') floorMarker(ctx, sx(b.aimX), floorSy, 26, tick, '#ff3820', '#ffd860');
      break;
    case 'eggmobile_pinball': {
      // Bumper ring (back half)
      const lights = 8;
      for (let i = 0; i < lights; i++) {
        const a = (i / lights) * Math.PI * 2;
        if (Math.sin(a) > 0) continue;
        const on = (Math.floor(tick / (st === 'charge' ? 2 : 6)) + i) % 2 === 0;
        px(ctx, on ? (st === 'charge' ? '#ff4040' : '#3cf0ff') : '#205060', bx + Math.cos(a) * 30 - 2, by + Math.sin(a) * 26 - 2, 4, 4);
      }
      break;
    }
    default:
      break;
  }
}

/** In front of the hull: crowns, blades, launchers, lights. */
function drawFront(ctx: Ctx, b: BossObj, kind: ZoneBossKind, bx: number, by: number, tick: number): void {
  const st = b.zState ?? '';
  const active = b.state === 'active';
  const dir = (b.facing ?? -1) as 1 | -1;
  switch (kind) {
    case 'eggmobile_frost': {
      for (const [ox, h] of [
        [-10, 9],
        [0, 13],
        [10, 9],
      ] as Array<[number, number]>) {
        for (let i = 0; i < h; i++) {
          const w = Math.max(1, Math.round(6 * (i / h)));
          px(ctx, i < 2 ? '#ffffff' : '#a8e0ff', bx + ox - w / 2, by - 20 - h + i, w, 1);
        }
      }
      px(ctx, '#3a6a90', bx - 8, by + 16, 16, 8);
      px(ctx, active && st === 'aim' && tick % 4 < 2 ? '#ffffff' : '#88d8ff', bx - 4, by + 22, 8, 3);
      break;
    }
    case 'eggmobile_blizzard': {
      const mx = bx + dir * 26;
      px(ctx, '#5a6a80', dir > 0 ? bx + 10 : bx - 26, by + 10, 16, 9);
      px(ctx, '#e8f8ff', dir > 0 ? mx : mx - 4, by + 11, 4, 7);
      if (active && st === 'charge') {
        for (let k = 0; k < 5; k++) {
          const a = tick * 0.35 + (k * Math.PI * 2) / 5;
          const r = 6 + ((tick + k * 3) % 6);
          px(ctx, '#ffffff', mx + dir * 8 + Math.cos(a) * r, by + 14 + Math.sin(a) * r, 2, 2);
        }
      }
      break;
    }
    case 'eggmobile_thorn': {
      px(ctx, '#5a3818', bx - 7, by + 16, 14, 10);
      px(ctx, '#8a5a28', bx - 6, by + 16, 10, 3);
      px(ctx, '#3f8a26', bx - 12, by + 14, 6, 3);
      px(ctx, '#3f8a26', bx + 6, by + 14, 6, 3);
      for (const ox of [-14, -4, 6]) px(ctx, '#58b030', bx + ox, by - 22, 8, 4);
      if (active && st === 'dive' && (b.zTimer ?? 0) > 64 && tick % 6 < 4) {
        px(ctx, '#ff3020', bx - 2, by - 40, 4, 10);
        px(ctx, '#ff3020', bx - 2, by - 27, 4, 3);
      }
      break;
    }
    case 'eggmobile_mantis': {
      const glint = active && st === 'aim' && tick % 4 < 2;
      for (const side of [-1, 1] as const) {
        const baseX = bx + side * 18;
        px(ctx, '#3f6a20', baseX - 2, by + 6, 4, 14);
        // Crescent blade sweeping forward
        for (let i = 0; i < 16; i++) {
          const t = i / 15;
          const x = baseX + dir * (t * 22);
          const y = by + 20 + Math.sin(t * Math.PI) * 6;
          px(ctx, glint ? '#ffffff' : i % 3 === 0 ? '#e8ffb0' : '#a8e040', x, y, 3, 3);
        }
      }
      break;
    }
    case 'eggmobile_drill': {
      const spin = (tick >> 1) % 4;
      for (let i = 0; i < 22; i++) {
        const w = Math.max(2, Math.round(24 * (1 - i / 22)));
        const stripe = ((i + spin) >> 1) % 2 === 0;
        px(ctx, stripe ? '#c8ccd8' : '#7a8094', bx - w / 2, by + 18 + i, w, 1);
      }
      break;
    }
    case 'eggmobile_pharaoh': {
      // Nemes headdress
      for (let i = 0; i < 6; i++) {
        px(ctx, i % 2 === 0 ? '#f0c030' : '#2050c0', bx - 20 + i * 2, by - 22 + i, 40 - i * 4, 2);
      }
      px(ctx, '#f0c030', bx - 4, by - 30, 8, 8);
      px(ctx, '#2050c0', bx - 2, by - 28, 4, 4);
      const eyes = active && st === 'cast' && tick % 4 < 2 ? '#ff3030' : '#ffd860';
      px(ctx, eyes, bx - 8, by - 14, 4, 2);
      px(ctx, eyes, bx + 4, by - 14, 4, 2);
      break;
    }
    case 'eggmobile_disco': {
      const cy = by + 30;
      ctx.fillStyle = '#c8ccd8';
      ctx.beginPath();
      ctx.arc(bx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
      for (let k = 0; k < 9; k++) {
        const on = (k + (tick >> 2)) % 3 === 0;
        px(ctx, on ? '#ffffff' : k % 2 === 0 ? '#ff4ad8' : '#3cf0ff', bx - 7 + (k % 3) * 5, cy - 7 + Math.floor(k / 3) * 5, 4, 4);
      }
      px(ctx, '#3a3448', bx - 1, by + 16, 2, 4);
      if (active && st === 'flash' && tick % 4 < 2) {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + tick * 0.1;
          px(ctx, '#ffffff', bx + Math.cos(a) * 18 - 1, cy + Math.sin(a) * 18 - 1, 3, 3);
        }
      }
      break;
    }
    case 'eggmobile_pinball': {
      const lights = 8;
      for (let i = 0; i < lights; i++) {
        const a = (i / lights) * Math.PI * 2;
        if (Math.sin(a) <= 0) continue;
        const on = (Math.floor(tick / (st === 'charge' ? 2 : 6)) + i) % 2 === 0;
        px(ctx, on ? (st === 'charge' ? '#ff4040' : '#3cf0ff') : '#205060', bx + Math.cos(a) * 30 - 2, by + Math.sin(a) * 26 - 2, 4, 4);
      }
      ctx.save();
      ctx.strokeStyle = st === 'charge' && tick % 4 < 2 ? '#ff6060' : '#80f8ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(bx, by, 30, 26, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'eggmobile_guardian': {
      px(ctx, '#2a2e3a', bx - 10, by + 14, 20, 10);
      px(ctx, '#6a7088', bx - 9, by + 14, 18, 3);
      const flash = active && st === 'volley' && (b.zTimer ?? 0) % 12 < 3;
      px(ctx, '#3a3e4c', dir > 0 ? bx + 6 : bx - 20, by + 18, 14, 5);
      px(ctx, flash ? '#ffffff' : '#9aa0ff', dir > 0 ? bx + 18 : bx - 22, by + 18, 4, 5);
      break;
    }
    case 'eggmobile_omega': {
      // Imposing Final Boss dreadnought armor crown, winged reactor stabilizers, glowing core & twin laser pods
      // Twin armored wing pauldrons
      for (const s of [-1, 1] as const) {
        const wx = s < 0 ? bx - 44 : bx + 24;
        px(ctx, '#0a0810', wx, by - 14, 20, 22);
        px(ctx, '#5c141c', wx + 1, by - 13, 18, 20);
        px(ctx, '#a8242c', wx + 2, by - 12, 16, 4);
        px(ctx, '#f8c020', wx + 4, by - 4, 12, 3);
        px(ctx, tick % 12 < 6 ? '#ff4030' : '#ff9848', wx + 6, by + 2, 8, 4);
      }
      // Crown armor crest & dorsal spikes
      px(ctx, '#0a0810', bx - 28, by - 26, 56, 8);
      px(ctx, '#6c1820', bx - 27, by - 25, 54, 6);
      px(ctx, '#c8343c', bx - 25, by - 25, 50, 2);
      for (const ox of [-20, -8, 4, 16]) {
        px(ctx, '#0a0810', ox + bx - 1, by - 33, 6, 8);
        px(ctx, '#d8e4f0', ox + bx, by - 32, 4, 6);
      }
      // Twin heavy under-wing plasma cannons
      px(ctx, '#0a0810', bx - 26, by + 13, 14, 11);
      px(ctx, '#3a4254', bx - 25, by + 14, 12, 9);
      px(ctx, '#0a0810', bx + 12, by + 13, 14, 11);
      px(ctx, '#3a4254', bx + 13, by + 14, 12, 9);
      const charge = active && st === 'laser_aim';
      px(ctx, charge && tick % 4 < 2 ? '#ffffff' : '#ff3020', bx - 22, by + 21, 6, 4);
      px(ctx, charge && tick % 4 < 2 ? '#ffffff' : '#ff3020', bx + 16, by + 21, 6, 4);
      break;
    }
  }
}

/** Drill boss burrowed: mound and drill tip instead of the hull. */
function drawBuriedDrill(ctx: Ctx, b: BossObj, bx: number, floorSy: number, tick: number): void {
  const st = b.zState;
  const h = st === 'warn' ? 6 + ((tick >> 1) % 3) : 4;
  px(ctx, '#c89048', bx - 16, floorSy - h, 32, h);
  px(ctx, '#f0c878', bx - 10, floorSy - h - 2, 20, 2);
  if (st === 'warn') {
    const tip = 8 + (tick % 4);
    for (let i = 0; i < tip; i++) {
      const w = Math.max(1, Math.round(10 * (i / tip)));
      px(ctx, ((i + (tick >> 1)) >> 1) % 2 === 0 ? '#c8ccd8' : '#7a8094', bx - w / 2, floorSy - h - tip + i, w, 1);
    }
  }
}

/** Editor preview of a zone boss (idle hull with its weapon, no telegraphs). */
export function drawZoneBossPreview(ctx: Ctx, atlas: SpriteAtlas, kind: ZoneBossKind, sx: number, sy: number, tick: number): void {
  const b = { kind, x: sx, y: sy, homeY: sy, facing: -1, state: 'sleeping', hurtTimer: 0, enraged: false } as unknown as BossObj;
  if (kind === 'eggmobile_pinball') drawBack(ctx, b, kind, sx, sy, sy + 112, 0, tick);
  atlas.drawEggmobileTinted(ctx, 0, sx, sy, HULL_TINT[kind], 1, false);
  drawFront(ctx, b, kind, sx, sy, tick);
}

export function drawZoneBoss(ctx: Ctx, atlas: SpriteAtlas, b: BossObj, camX: number, camY: number, tick: number): void {
  const kind = b.kind as ZoneBossKind;
  const bx = Math.floor(b.x - camX);
  const by = Math.floor(b.y - camY);
  const floorSy = Math.floor(zoneBossFloorY(b) - camY);
  const dying = b.state === 'dying';

  drawBack(ctx, b, kind, bx, by, floorSy, camX, tick);

  const buried = kind === 'eggmobile_drill' && b.y > zoneBossFloorY(b) + 8;
  if (buried && !dying) {
    drawBuriedDrill(ctx, b, bx, floorSy, tick);
    return;
  }

  ctx.save();
  if (kind === 'eggmobile_drill') {
    // Emerging from (or diving into) the sand: only what is above the floor shows
    ctx.beginPath();
    ctx.rect(0, 0, SCREEN_WIDTH, Math.max(0, floorSy));
    ctx.clip();
  }

  const flip: 1 | -1 = b.facing === 1 ? -1 : 1;
  const [exA, exB] = EXHAUST[kind];
  const flameLen = (Math.floor(tick / 3) % 2 === 0 ? 12 : 7) + (b.enraged ? 6 : 0);
  const exhaustX = bx + flip * 38;
  px(ctx, b.enraged ? '#ff3810' : exA, flip > 0 ? exhaustX : exhaustX - flameLen, by + 6, flameLen, 6);
  px(ctx, exB, flip > 0 ? exhaustX : exhaustX - Math.floor(flameLen / 2), by + 7, Math.floor(flameLen / 2), 4);

  const hitFlash = b.hurtTimer > 0 && Math.floor(tick / 2) % 2 === 0;
  const attacking = b.state === 'active' && b.zState !== undefined && !['patrol', 'move', 'fly', 'hover', 'float', 'groove', 'bounce'].includes(b.zState);
  const eggFrame = dying || b.hurtTimer > 0 || b.enraged ? 2 : attacking ? 1 : 0;
  atlas.drawEggmobileTinted(ctx, eggFrame, bx, by, HULL_TINT[kind], flip, hitFlash);

  if (!dying) drawFront(ctx, b, kind, bx, by, tick);
  ctx.restore();

  // Phase 2 sandstorm streaks over the whole screen
  const wind = pharaohWind(b);
  if (wind !== 0) {
    for (let i = 0; i < 18; i++) {
      const y = (i * 53 + (tick >> 1)) % SCREEN_HEIGHT;
      const x = (((tick * 6 * wind + i * 97) % (SCREEN_WIDTH + 60)) + SCREEN_WIDTH + 60) % (SCREEN_WIDTH + 60) - 30;
      px(ctx, 'rgba(232, 192, 112, 0.45)', x, y, 22, 1);
    }
  }
}
