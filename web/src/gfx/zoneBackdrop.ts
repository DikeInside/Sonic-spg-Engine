/**
 * Parallax backdrops and menu thumbnails of Zones 4-8.
 * Act 1 uses the day sky of the biome, Act 2 (theme "sunset") its night / interior variant.
 */
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/constants';
import type { LoadedSprite } from './pixelAtlas';
import { ZONE_PALETTES, ZoneBiome, zoneSpriteNames } from './zoneArt';

interface AtlasLike {
  get(name: string): LoadedSprite | undefined;
}

const SKY: Record<ZoneBiome, { day: string[]; night: string[] }> = {
  ice: { day: ['#2a64c8', '#5a9ae8', '#a8d8ff', '#e4f4ff'], night: ['#02061c', '#0a1648', '#1c2c6a', '#2a4a8a'] },
  jungle: { day: ['#1a7ad0', '#48b0e8', '#a8e8d8', '#d8f8c8'], night: ['#010608', '#04141a', '#0a2a28', '#12382c'] },
  desert: { day: ['#2a70d8', '#58a0f0', '#b8d8f8', '#ffe8b0'], night: ['#140834', '#3a1458', '#a83a60', '#f08850'] },
  neon: { day: ['#0a0420', '#2a0c48', '#6a1a6a', '#b83a7a'], night: ['#020108', '#0a0620', '#160c34', '#24104a'] },
  fortress: { day: ['#000006', '#020414', '#06102c', '#0c1c48'], night: ['#060004', '#18020a', '#3a0812', '#6a1418'] },
};

/** Filter applied to the parallax bands in the Act 2 variant. */
const NIGHT_FILTER: Record<ZoneBiome, string> = {
  ice: 'brightness(0.55) saturate(1.2) hue-rotate(10deg)',
  jungle: 'brightness(0.42) saturate(1.1)',
  desert: 'brightness(0.7) saturate(1.3) hue-rotate(-18deg)',
  neon: 'brightness(0.8) saturate(1.4)',
  fortress: 'brightness(0.75) sepia(0.5) hue-rotate(-30deg) saturate(2)',
};

function band(ctx: CanvasRenderingContext2D, spr: LoadedSprite | undefined, y: number, camX: number, speed: number, filter?: string): void {
  if (!spr) return;
  const offset = ((Math.floor(camX * speed) % spr.width) + spr.width) % spr.width;
  ctx.save();
  if (filter) ctx.filter = filter;
  for (let x = -offset; x < SCREEN_WIDTH; x += spr.width) ctx.drawImage(spr.img, x, y);
  ctx.restore();
}

function gradient(ctx: CanvasRenderingContext2D, stops: string[], y0: number, y1: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}

/** Full-screen parallax backdrop of a Zone 4-8 biome. */
export function drawZoneBackdrop(
  ctx: CanvasRenderingContext2D,
  atlas: AtlasLike,
  b: ZoneBiome,
  night: boolean,
  camX: number,
  camY: number,
  tick: number
): void {
  const startY = -Math.min(16, Math.max(0, Math.floor(camY * 0.04)));
  const n = zoneSpriteNames(b);
  ctx.fillStyle = gradient(ctx, night ? SKY[b].night : SKY[b].day, 0, SCREEN_HEIGHT);
  ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

  // Sky features
  if (b === 'fortress' || (night && b !== 'jungle') || b === 'neon') {
    // Twinkling stars
    for (let i = 0; i < 46; i++) {
      const sx = (((i * 97 - Math.floor(camX * 0.01)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
      const sy = (i * 53) % 120 + 4;
      const on = (tick + i * 13) % 90 > 8;
      if (on) {
        ctx.fillStyle = i % 5 === 0 ? '#ffe8a0' : '#e8f0ff';
        ctx.fillRect(sx, sy + startY, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
      }
    }
  }
  if (b === 'ice' && night) {
    // Aurora curtains
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = k === 1 ? 'rgba(160, 80, 255, 0.16)' : 'rgba(80, 255, 180, 0.18)';
      for (let x = 0; x < SCREEN_WIDTH; x += 2) {
        const y = 20 + k * 12 + Math.sin((x + camX * 0.03 + tick * (0.6 + k * 0.2)) / 38) * 10;
        ctx.fillRect(x, y + startY, 2, 18 + Math.sin((x + tick) / 23) * 6);
      }
    }
  }
  if (b === 'desert') {
    const sunX = 300 - ((Math.floor(camX * 0.02) % 480) + 480) % 480 + 110;
    ctx.fillStyle = night ? 'rgba(255, 200, 120, 0.3)' : 'rgba(255, 250, 220, 0.35)';
    ctx.beginPath();
    ctx.arc(sunX, startY + (night ? 70 : 40), 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = night ? '#ffd890' : '#fffce8';
    ctx.beginPath();
    ctx.arc(sunX, startY + (night ? 70 : 40), 14, 0, Math.PI * 2);
    ctx.fill();
  }
  if (b === 'jungle' && !night) {
    // God rays through the canopy
    ctx.fillStyle = 'rgba(255, 255, 210, 0.08)';
    for (let k = 0; k < 4; k++) {
      const x0 = ((k * 130 - Math.floor(camX * 0.04)) % 520 + 520) % 520 - 60;
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0 + 30, 0);
      ctx.lineTo(x0 + 110, SCREEN_HEIGHT);
      ctx.lineTo(x0 + 60, SCREEN_HEIGHT);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (b === 'fortress') {
    // Distant sun flare
    ctx.fillStyle = night ? 'rgba(255, 60, 40, 0.12)' : 'rgba(120, 200, 255, 0.12)';
    ctx.beginPath();
    ctx.arc(330 - ((Math.floor(camX * 0.01) % 600) + 600) % 600 + 200, startY + 30, 40, 0, Math.PI * 2);
    ctx.fill();
  }

  const filter = night ? NIGHT_FILTER[b] : undefined;
  band(ctx, atlas.get(n.far), startY + 40, camX, 0.05, filter);

  // Ambient particles
  for (let i = 0; i < 22; i++) {
    const seedX = i * 89;
    if (b === 'ice') {
      const x = (((seedX - Math.floor(camX * 0.3) + Math.floor(Math.sin(tick * 0.02 + i) * 14)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
      const y = (((i * 37 + Math.floor(tick * (0.5 + (i % 4) * 0.2))) % 240) + 240) % 240;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
    } else if (b === 'jungle') {
      if (night) {
        const x = (((seedX - Math.floor(camX * 0.25) + Math.floor(Math.sin(tick * 0.03 + i) * 18)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
        const y = 60 + ((i * 41) % 150) + Math.sin(tick * 0.05 + i) * 6;
        if ((tick + i * 17) % 80 < 50) {
          ctx.fillStyle = '#d8ff60';
          ctx.fillRect(x, y, 2, 2);
        }
        // Rain
        const rx = (((i * 61 + Math.floor(tick * 1.2)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
        const ry = ((i * 29 + tick * 6) % 260) - 20;
        ctx.fillStyle = 'rgba(160, 220, 255, 0.35)';
        ctx.fillRect(rx, ry, 1, 7);
      } else {
        const x = (((seedX - Math.floor(camX * 0.3) + Math.floor(Math.sin(tick * 0.03 + i) * 20)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
        const y = (((i * 37 + Math.floor(tick * (0.35 + (i % 3) * 0.15))) % 240) + 240) % 240;
        ctx.fillStyle = i % 2 === 0 ? '#4ac82a' : '#e8c040';
        ctx.fillRect(x, y, 2, 1);
      }
    } else if (b === 'desert') {
      const x = ((((seedX + Math.floor(tick * (1.2 + (i % 3) * 0.6))) - Math.floor(camX * 0.4)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
      const y = 120 + ((i * 47) % 110) + Math.sin(tick * 0.04 + i) * 4;
      ctx.fillStyle = night ? 'rgba(255, 180, 140, 0.5)' : 'rgba(255, 230, 170, 0.6)';
      ctx.fillRect(x, y, 3, 1);
    } else if (b === 'neon' && night) {
      const rx = (((i * 61 - Math.floor(camX * 0.2) + Math.floor(tick * 1.5)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
      const ry = ((i * 29 + tick * 7) % 260) - 20;
      ctx.fillStyle = 'rgba(180, 200, 255, 0.35)';
      ctx.fillRect(rx, ry, 1, 8);
    } else if (b === 'fortress') {
      // Drifting space debris / sparks
      const x = (((seedX - Math.floor(camX * 0.35) - Math.floor(tick * 0.3)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
      const y = 30 + ((i * 53) % 180);
      ctx.fillStyle = night ? '#ff8060' : '#9ab0d0';
      ctx.fillRect(x, y, 1, 1);
    }
  }

  band(ctx, atlas.get(n.mid), startY + 100, camX, 0.14, filter);

  // Ground band below the mid layer
  const P = ZONE_PALETTES[b];
  const gy = startY + 210;
  ctx.fillStyle = night ? 'rgba(0, 0, 0, 0.55)' : 'rgba(0, 0, 0, 0.15)';
  ctx.fillRect(0, gy, SCREEN_WIDTH, SCREEN_HEIGHT - gy);
  ctx.fillStyle = P.ground;
  ctx.globalAlpha = night ? 0.35 : 0.8;
  ctx.fillRect(0, gy, SCREEN_WIDTH, SCREEN_HEIGHT - gy);
  ctx.globalAlpha = 1;
}

/** Small preview used by the Data Select card and the Level Select panel. */
export function drawZoneThumb(
  ctx: CanvasRenderingContext2D,
  b: ZoneBiome,
  act: number,
  x: number,
  y: number,
  w: number,
  h: number,
  tick: number
): void {
  const P = ZONE_PALETTES[b];
  const night = act === 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = gradient(ctx, night ? SKY[b].night : SKY[b].day, y, y + h);
  ctx.fillRect(x, y, w, h);
  const cx = x + Math.floor(w / 2);
  const groundY = y + Math.floor(h * 0.62);
  if (b === 'ice') {
    ctx.fillStyle = night ? '#2a4a8a' : '#6a88b8';
    ctx.beginPath();
    ctx.moveTo(x, groundY);
    ctx.lineTo(x + w * 0.3, y + 8);
    ctx.lineTo(x + w * 0.55, groundY - 6);
    ctx.lineTo(x + w * 0.8, y + 14);
    ctx.lineTo(x + w, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4fbff';
    ctx.fillRect(Math.round(x + w * 0.3) - 3, y + 8, 6, 4);
    ctx.fillRect(Math.round(x + w * 0.8) - 3, y + 14, 6, 3);
  } else if (b === 'jungle') {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = night ? '#0c2a14' : i % 2 ? '#2a8a1c' : '#3aa824';
      ctx.beginPath();
      ctx.ellipse(x + (i + 0.5) * (w / 5), y + 10, 12, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#5a3a1c';
    ctx.fillRect(x + 12, y + 12, 5, groundY - y - 12);
    ctx.fillRect(x + w - 20, y + 12, 5, groundY - y - 12);
    ctx.fillStyle = '#2a7a1c';
    const sway = Math.round(Math.sin(tick / 20) * 6);
    ctx.fillRect(cx + sway, y + 12, 1, 18);
    ctx.fillRect(cx + sway - 2, y + 30, 5, 3);
  } else if (b === 'desert') {
    ctx.fillStyle = night ? '#a87034' : '#e8b468';
    ctx.beginPath();
    ctx.moveTo(cx - 24, groundY);
    ctx.lineTo(cx, y + 6);
    ctx.lineTo(cx + 24, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = night ? '#6a4418' : '#b47c38';
    ctx.beginPath();
    ctx.moveTo(cx, y + 6);
    ctx.lineTo(cx + 24, groundY);
    ctx.lineTo(cx, groundY);
    ctx.closePath();
    ctx.fill();
  } else if (b === 'neon') {
    for (let i = 0; i < 6; i++) {
      const bx = x + i * Math.ceil(w / 6);
      const top = y + 6 + ((i * 17) % 20);
      ctx.fillStyle = '#1a1238';
      ctx.fillRect(bx, top, Math.ceil(w / 6) - 2, groundY - top);
      ctx.fillStyle = (Math.floor(tick / 10) + i) % 3 === 0 ? '#ff2a9c' : '#28e8ff';
      ctx.fillRect(bx + 2, top + 4, Math.ceil(w / 6) - 6, 2);
    }
  } else {
    ctx.fillStyle = night ? '#5a1418' : '#123a7a';
    ctx.beginPath();
    ctx.arc(cx, y + h + 40, 70, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#58b8ff';
    ctx.fillRect(x, y + 6, w, 1);
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = '#e8f0ff';
      ctx.fillRect(x + ((i * 37) % w), y + ((i * 23) % 24), 1, 1);
    }
    ctx.fillStyle = '#3a4454';
    ctx.fillRect(x + 6, y + 14, w - 12, 4);
    ctx.fillStyle = Math.floor(tick / 15) % 2 ? '#ff3838' : '#40e0ff';
    ctx.fillRect(x + 8, y + 15, 2, 2);
  }
  // Walkable surface + ground
  ctx.fillStyle = P.surface[1];
  ctx.fillRect(x, groundY, w, 3);
  ctx.fillStyle = P.surface[3];
  ctx.fillRect(x, groundY + 3, w, 2);
  ctx.fillStyle = P.block;
  ctx.fillRect(x, groundY + 5, w, h);
  ctx.fillStyle = P.blockLo;
  for (let bx = x; bx < x + w; bx += 12) ctx.fillRect(bx, groundY + 5, 1, h);
  ctx.restore();
}
