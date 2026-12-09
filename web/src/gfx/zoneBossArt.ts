import { accessibility, blinkOn, hitFlashOn } from '../game/accessibility';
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
  const blink = blinkOn(tick, 6, 3);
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
    case 'eggmobile_blizzard':
      // Phase 2 Enraged: twin cryo turbine wing-pods with spinning frost crystals!
      if (b.enraged && b.state !== 'dying') {
        for (const s of [-1, 1] as const) {
          const tx = bx + s * 36;
          px(ctx, '#0c1038', tx - 8, by - 12, 16, 20);
          px(ctx, '#3878c0', tx - 7, by - 11, 14, 18);
          px(ctx, '#98e8ff', tx - 6, by - 10, 12, 4);
          for (let k = 0; k < 4; k++) {
            const a = tick * 0.28 * s + (k * Math.PI) / 2;
            px(ctx, '#ffffff', tx + Math.cos(a) * 11 - 1, by - 2 + Math.sin(a) * 11 - 1, 3, 3);
          }
        }
      }
      if (active && st === 'charge') {
        const dir = (b.facing ?? -1) as number;
        for (let k = 0; k < 4; k++) {
          const tx = bx + dir * (36 + k * 14 + ((tick * 2) % 8));
          px(ctx, blinkOn(tick, 4, 2) ? '#ffffff' : '#80ecff', tx, by + 13, 6, 2);
        }
      }
      break;
    case 'eggmobile_mantis':
      if (active && st === 'aim') {
        const dir = (b.facing ?? -1) as number;
        const y = floorSy - 40;
        for (let x = bx + dir * 40; dir > 0 ? x < SCREEN_WIDTH : x > 0; x += dir * 14) {
          if (blinkOn(tick, 6, 4)) px(ctx, b.enraged ? 'rgba(255, 232, 80, 0.88)' : 'rgba(232, 255, 160, 0.7)', x, y, 7, 2);
        }
        // Rapid double-charge warning beacon in Phase 2!
        if (b.enraged && blinkOn(tick, 4, 2)) {
          px(ctx, '#0c2818', bx - 7, by - 42, 14, 14);
          px(ctx, '#ffe848', bx - 5, by - 40, 4, 8);
          px(ctx, '#ffe848', bx + 1, by - 40, 4, 8);
          px(ctx, '#ff4030', bx - 5, by - 30, 4, 2);
          px(ctx, '#ff4030', bx + 1, by - 30, 4, 2);
        }
      }
      break;
    case 'eggmobile_pharaoh':
      // Phase 2 Enraged: unfolded golden solar-falcon wings + pulsing Sun Disc of Ra behind hull!
      if (b.enraged && b.state !== 'dying') {
        for (const s of [-1, 1] as const) {
          for (let seg = 0; seg < 4; seg++) {
            const wx = s < 0 ? bx - 28 - seg * 8 : bx + 20 + seg * 8;
            const wy = by - 16 - seg * 3;
            const wh = 22 - seg * 3;
            px(ctx, '#381424', wx - 1, wy - 1, 10, wh + 2);
            px(ctx, seg % 2 === 0 ? '#ffd838' : '#e89818', wx, wy, 8, wh);
            px(ctx, '#20d0d0', wx + 2, wy + 3, 4, 3);
          }
        }
        const sunR = 12 + (tick % 8 < 4 ? 1 : 0);
        for (let dy = -sunR; dy <= sunR; dy++) {
          const hw = Math.round(Math.sqrt(sunR * sunR - dy * dy));
          px(ctx, Math.abs(dy) < 5 ? '#fff8b8' : '#ffd838', bx - hw, by - 34 + dy, hw * 2, 1);
        }
      }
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
            if (blinkOn(tick, 6, 3)) downArrow(ctx, x, floorSy - 28, '#ffd860');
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
      // Phase 2 Enraged Dreadnought: giant unfolded plasma wings & crimson reactor halo behind hull!
      if (b.enraged && b.state !== 'dying') {
        const pulse = blinkOn(tick, 8, 4);
        for (const s of [-1, 1] as const) {
          // Giant swept mecha dreadnought wing extending +-64px!
          for (let seg = 0; seg < 4; seg++) {
            const wx = s < 0 ? bx - 30 - seg * 9 : bx + 20 + seg * 9;
            const wy = by - 22 - seg * 4;
            const wh = 26 - seg * 3;
            px(ctx, '#080610', wx - 1, wy - 1, 12, wh + 2);
            px(ctx, seg % 2 === 0 ? '#7c1824' : '#58101c', wx, wy, 10, wh);
            px(ctx, '#d83838', wx, wy, 10, 3);
            px(ctx, pulse ? '#ffe048' : '#ff5828', wx + 2, wy + wh - 6, 6, 4);
          }
        }
        // Pulsing dorsal reactor ring
        for (let k = 0; k < 10; k++) {
          const a = tick * 0.14 + (k * Math.PI * 2) / 10;
          const rx = bx + Math.cos(a) * 38;
          const ry = by - 4 + Math.sin(a) * 28;
          px(ctx, (k + (accessibility.reduceFlashes ? 0 : tick >> 1)) % 2 === 0 ? '#ff3828' : '#ffe860', rx - 1, ry - 1, 3, 3);
        }
      }
      if (active && (st === 'laser_aim' || st === 'laser')) {
        for (const ax of [b.aimX, b.aimX2]) {
          if (ax === undefined) continue;
          const x = sx(ax);
          if (st === 'laser_aim') {
            dashedColumn(ctx, x, by + 24, floorSy, blinkOn(tick, 4, 2) ? '#ff4040' : '#ffffff', tick);
          } else {
            const top = by + 20;
            const w = blinkOn(tick, 2, 1) ? 20 : 16;
            px(ctx, 'rgba(255, 40, 40, 0.6)', x - w / 2, top, w, floorSy - top);
            px(ctx, '#ff8080', x - 5, top, 10, floorSy - top);
            px(ctx, '#ffffff', x - 2, top, 4, floorSy - top);
            px(ctx, blinkOn(tick + 1, 2, 1) ? '#ff6060' : '#ffffff', x - 14, floorSy - 4, 28, 4);
          }
        }
      }
      if (active && st === 'slam_aim') floorMarker(ctx, sx(b.aimX), floorSy, 26, tick, '#ff3820', '#ffd860');
      break;
    case 'eggmobile_pinball': {
      // Clear charge targeting sightline toward locked player position!
      if (active && st === 'charge' && b.aimX !== undefined && b.aimX2 !== undefined) {
        const tx = Math.floor(b.aimX - camX);
        const ty = Math.floor(by + (b.aimX2 - b.y));
        const dx = tx - bx;
        const dy = ty - by;
        const dist = Math.hypot(dx, dy) || 1;
        for (let d = 24; d < Math.min(dist + 30, 260); d += 10) {
          const lx = bx + (dx / dist) * d;
          const ly = by + (dy / dist) * d;
          px(ctx, blinkOn(tick, 4, 2) ? '#ff4058' : '#ffe860', lx - 1, ly - 1, 3, 3);
        }
      }
      // Bumper ring (back half; Phase 2 adds twin counter-rotating outer overdrive ring!)
      const lights = 8;
      for (let i = 0; i < lights; i++) {
        const a = (i / lights) * Math.PI * 2 + (b.enraged ? tick * 0.08 : 0);
        if (Math.sin(a) > 0) continue;
        const on = (Math.floor((accessibility.reduceFlashes ? 0 : tick) / (st === 'charge' ? 2 : 6)) + i) % 2 === 0;
        px(ctx, on ? (st === 'charge' ? '#ff4040' : '#3cf0ff') : '#205060', bx + Math.cos(a) * 30 - 2, by + Math.sin(a) * 26 - 2, 4, 4);
      }
      if (b.enraged && b.state !== 'dying') {
        for (let i = 0; i < 10; i++) {
          const a = -tick * 0.1 + (i / 10) * Math.PI * 2;
          px(ctx, i % 2 === 0 ? '#ff38c8' : '#38f8ff', bx + Math.cos(a) * 38 - 2, by + Math.sin(a) * 34 - 2, 4, 4);
        }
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
      // Dark-outlined faceted glacier crown + armored cryo-cannon
      for (const [ox, h] of [
        [-11, 10],
        [0, 14],
        [11, 10],
      ] as Array<[number, number]>) {
        for (let i = 0; i < h; i++) {
          const w = Math.max(2, Math.round(7 * (i / h)));
          px(ctx, '#0c1038', bx + ox - w / 2 - 1, by - 21 - h + i, w + 2, 1);
          px(ctx, i < 3 ? '#ffffff' : '#80ecff', bx + ox - w / 2, by - 21 - h + i, Math.max(1, Math.floor(w / 2)), 1);
          px(ctx, '#3888d8', bx + ox, by - 21 - h + i, Math.max(1, Math.ceil(w / 2)), 1);
        }
      }
      px(ctx, '#0c1038', bx - 10, by + 15, 20, 11);
      px(ctx, '#386898', bx - 9, by + 16, 18, 9);
      px(ctx, '#98d8f8', bx - 8, by + 16, 16, 2);
      px(ctx, active && st === 'aim' && blinkOn(tick, 4, 2) ? '#ffffff' : '#60e8ff', bx - 5, by + 22, 10, 3);
      break;
    }
    case 'eggmobile_blizzard': {
      // Heavy dark-outlined cryo mortar barrel + pixel snow vortex
      const bx0 = dir > 0 ? bx + 9 : bx - 27;
      const mx = dir > 0 ? bx + 27 : bx - 27;
      px(ctx, '#0c1038', bx0 - 1, by + 9, 20, 12);
      px(ctx, '#4c607c', bx0, by + 10, 18, 10);
      px(ctx, '#b8d8f0', bx0, by + 10, 18, 3);
      px(ctx, '#0c1038', mx - (dir > 0 ? 1 : 5), by + 8, 6, 14);
      px(ctx, '#e8fbff', mx - (dir > 0 ? 0 : 4), by + 9, 4, 12);
      if (active && st === 'charge') {
        for (let k = 0; k < 6; k++) {
          const a = tick * 0.35 + (k * Math.PI * 2) / 6;
          const r = 6 + ((tick + k * 3) % 7);
          px(ctx, k % 2 === 0 ? '#ffffff' : '#80ecff', mx + dir * 8 + Math.cos(a) * r, by + 14 + Math.sin(a) * r, 2, 2);
        }
      }
      break;
    }
    case 'eggmobile_thorn': {
      // Armored wooden-vine seed launcher & leafy thorny crest with dark outline
      px(ctx, '#140814', bx - 9, by + 15, 18, 12);
      px(ctx, '#6c3c1c', bx - 8, by + 16, 16, 10);
      px(ctx, '#b47438', bx - 7, by + 16, 10, 3);
      px(ctx, '#0c2818', bx - 15, by + 13, 8, 5);
      px(ctx, '#0c2818', bx + 7, by + 13, 8, 5);
      px(ctx, '#28b030', bx - 14, by + 14, 6, 3);
      px(ctx, '#28b030', bx + 8, by + 14, 6, 3);
      for (const ox of [-15, -4, 7]) {
        px(ctx, '#0c2818', bx + ox - 1, by - 24, 10, 6);
        px(ctx, '#28b030', bx + ox, by - 23, 8, 4);
        px(ctx, '#9cf438', bx + ox + 1, by - 23, 4, 2);
      }
      if (active && st === 'dive' && (b.zTimer ?? 0) > 64 && blinkOn(tick, 6, 4)) {
        px(ctx, '#140814', bx - 3, by - 42, 6, 13);
        px(ctx, '#ff3020', bx - 2, by - 41, 4, 11);
        px(ctx, '#ff3020', bx - 2, by - 27, 4, 3);
      }
      break;
    }
    case 'eggmobile_mantis': {
      // Twin dark-outlined serrated energy scythes (Phase 2 elongates into blazing green-gold plasma blades!)
      const glint = active && (st === 'aim' || (b.enraged && st === 'dash')) && blinkOn(tick, 4, 2);
      const bladeSteps = b.enraged ? 22 : 16;
      const bladeReach = b.enraged ? 33 : 23;
      for (const side of [-1, 1] as const) {
        const baseX = bx + side * 18;
        px(ctx, '#0c2818', baseX - 3, by + 5, 6, 16);
        px(ctx, '#288028', baseX - 2, by + 6, 4, 14);
        for (let i = 0; i < bladeSteps; i++) {
          const t = i / (bladeSteps - 1);
          const x = baseX + dir * (t * bladeReach);
          const y = by + 20 + Math.sin(t * Math.PI) * (b.enraged ? 8 : 6);
          px(ctx, '#0c2818', x - 1, y - 1, 5, 5);
          px(ctx, glint ? '#ffffff' : b.enraged && i % 2 === 0 ? '#ffe848' : i % 3 === 0 ? '#e8ff98' : '#78e838', x, y, 3, 3);
        }
      }
      break;
    }
    case 'eggmobile_drill': {
      // Heavy riveted drill collar + dark-outlined spinning auger cone
      px(ctx, '#140c18', bx - 14, by + 14, 28, 6);
      px(ctx, '#7a8498', bx - 13, by + 15, 26, 4);
      px(ctx, '#d8e4f0', bx - 12, by + 15, 24, 1);
      const spin = (tick >> 1) % 4;
      for (let i = 0; i < 22; i++) {
        const w = Math.max(2, Math.round(24 * (1 - i / 22)));
        const stripe = ((i + spin) >> 1) % 2 === 0;
        px(ctx, '#140c18', bx - w / 2 - 1, by + 20 + i, w + 2, 1);
        px(ctx, stripe ? '#e4ecf4' : '#7a8498', bx - w / 2, by + 20 + i, w, 1);
      }
      break;
    }
    case 'eggmobile_pharaoh': {
      // Sculpted gold-and-lapis Nemes headdress with dark 1px contour & glowing ruby eyes
      for (let i = 0; i < 7; i++) {
        const ww = 42 - i * 4;
        px(ctx, '#381424', bx - ww / 2 - 1, by - 24 + i, ww + 2, 2);
        px(ctx, i % 2 === 0 ? '#ffe048' : '#1868c8', bx - ww / 2, by - 24 + i, ww, 2);
      }
      px(ctx, '#381424', bx - 5, by - 32, 10, 10);
      px(ctx, '#ffe048', bx - 4, by - 31, 8, 8);
      px(ctx, '#20d0d0', bx - 2, by - 29, 4, 4);
      const eyes = active && st === 'cast' && blinkOn(tick, 4, 2) ? '#ff3030' : '#ffe860';
      px(ctx, '#381424', bx - 9, by - 15, 6, 4);
      px(ctx, '#381424', bx + 3, by - 15, 6, 4);
      px(ctx, eyes, bx - 8, by - 14, 4, 2);
      px(ctx, eyes, bx + 4, by - 14, 4, 2);
      break;
    }
    case 'eggmobile_disco': {
      // Crisp pixel-art raster disco sphere (zero anti-aliased ctx.arc!) with dark outline & mirror tiles
      const cy = by + 30;
      px(ctx, '#060410', bx - 2, by + 16, 4, 5);
      px(ctx, '#8878c8', bx - 1, by + 16, 2, 5);
      for (let dy = -11; dy <= 11; dy++) {
        const hw = Math.round(Math.sqrt(11 * 11 - dy * dy));
        px(ctx, '#060410', bx - hw - 1, cy + dy, hw * 2 + 2, 1);
      }
      for (let dy = -10; dy <= 10; dy++) {
        const hw = Math.round(Math.sqrt(10 * 10 - dy * dy));
        px(ctx, dy < -3 ? '#e4ecf8' : dy < 4 ? '#98a4c8' : '#4c5478', bx - hw, cy + dy, hw * 2, 1);
      }
      for (let k = 0; k < 9; k++) {
        const on = (k + (accessibility.reduceFlashes ? 0 : tick >> 2)) % 3 === 0;
        px(ctx, on ? '#ffffff' : k % 2 === 0 ? '#ff24a4' : '#24f4ff', bx - 7 + (k % 3) * 5, cy - 7 + Math.floor(k / 3) * 5, 4, 4);
      }
      if (active && st === 'flash' && blinkOn(tick, 4, 2)) {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + tick * 0.1;
          px(ctx, '#ffffff', bx + Math.cos(a) * 18 - 1, cy + Math.sin(a) * 18 - 1, 3, 3);
        }
      }
      break;
    }
    case 'eggmobile_pinball': {
      // Pixel-snapped energy bumper ring (zero blurry ctx.ellipse!) + chasing neon lights
      const ringCol = st === 'charge' && blinkOn(tick, 4, 2) ? '#ff4058' : '#24f4ff';
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const rx = bx + Math.cos(a) * 30;
        const ry = by + Math.sin(a) * 26;
        px(ctx, '#060410', rx - 2, ry - 2, 4, 4);
        px(ctx, ringCol, rx - 1, ry - 1, 2, 2);
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        if (Math.sin(a) <= 0) continue;
        const on = (Math.floor((accessibility.reduceFlashes ? 0 : tick) / (st === 'charge' ? 2 : 6)) + i) % 2 === 0;
        px(ctx, '#060410', bx + Math.cos(a) * 30 - 3, by + Math.sin(a) * 26 - 3, 6, 6);
        px(ctx, on ? (st === 'charge' ? '#ffe030' : '#ff24a4') : '#1c3858', bx + Math.cos(a) * 30 - 2, by + Math.sin(a) * 26 - 2, 4, 4);
      }
      break;
    }
    case 'eggmobile_guardian': {
      // Dark-outlined orbital plasma turret & energy barrel
      px(ctx, '#080c18', bx - 12, by + 13, 24, 12);
      px(ctx, '#38465c', bx - 11, by + 14, 22, 10);
      px(ctx, '#98aec8', bx - 10, by + 14, 20, 3);
      const flash = active && st === 'volley' && blinkOn(b.zTimer ?? 0, 12, 3);
      px(ctx, '#080c18', dir > 0 ? bx + 5 : bx - 22, by + 16, 17, 9);
      px(ctx, '#5c6c88', dir > 0 ? bx + 6 : bx - 21, by + 17, 15, 7);
      px(ctx, flash ? '#ffffff' : '#38ecff', dir > 0 ? bx + 18 : bx - 23, by + 18, 5, 5);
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
        px(ctx, blinkOn(tick, 12, 6) ? '#ff4030' : '#ff9848', wx + 6, by + 2, 8, 4);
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
      px(ctx, charge && blinkOn(tick, 4, 2) ? '#ffffff' : '#ff3020', bx - 22, by + 21, 6, 4);
      px(ctx, charge && blinkOn(tick, 4, 2) ? '#ffffff' : '#ff3020', bx + 16, by + 21, 6, 4);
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
      px(ctx, ((i + (accessibility.reduceFlashes ? 0 : tick >> 1)) >> 1) % 2 === 0 ? '#c8ccd8' : '#7a8094', bx - w / 2, floorSy - h - tip + i, w, 1);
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

  const hitFlash = hitFlashOn(b.hurtTimer, tick);
  const attacking = b.state === 'active' && b.zState !== undefined && !['patrol', 'move', 'fly', 'hover', 'float', 'groove', 'bounce'].includes(b.zState);
  const eggFrame = dying || b.hurtTimer > 0 || b.enraged ? 2 : attacking ? 1 : 0;
  atlas.drawEggmobileTinted(ctx, eggFrame, bx, by, HULL_TINT[kind], flip, hitFlash);

  if (!dying) drawFront(ctx, b, kind, bx, by, tick);
  ctx.restore();

  // Phase 2 sandstorm streaks + clear wind-direction indicator banner!
  const wind = pharaohWind(b);
  if (wind !== 0) {
    for (let i = 0; i < 18; i++) {
      const y = (i * 53 + (tick >> 1)) % SCREEN_HEIGHT;
      const x = (((tick * 6 * wind + i * 97) % (SCREEN_WIDTH + 60)) + SCREEN_WIDTH + 60) % (SCREEN_WIDTH + 60) - 30;
      px(ctx, 'rgba(232, 192, 112, 0.45)', x, y, 22, 1);
    }
    const label = wind > 0 ? '>>> SANDSTORM >>>' : '<<< SANDSTORM <<<';
    atlas.drawSmallText(ctx, label, Math.floor(SCREEN_WIDTH / 2), 26, blinkOn(tick, 12, 6) ? '#ffe868' : '#ff9830', 'center');
  }
}
