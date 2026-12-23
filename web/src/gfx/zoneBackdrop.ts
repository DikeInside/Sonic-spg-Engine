/**
 * Rich multi-layer 16-bit Mega Drive parallax backdrops & menu thumbnails for Zones 4-8.
 * - Uses stepped 16-bit dithered sky bands (authentic Genesis look, zero muddy CSS NIGHT_FILTER!)
 * - 4-5 scrolling parallax layers (sky, far, mid, near + animated raster horizon water/mist/grid)
 * - Dedicated Act 2 atmosphere (aurora diamond caverns, stormy jungle, Arabian twilight, cyber rain, crimson reactor)
 */
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/constants';
import type { LoadedSprite } from './pixelAtlas';
import { ZoneBiome, zoneSpriteNames } from './zoneArt';

interface AtlasLike {
  get(name: string): LoadedSprite | undefined;
}

const SKY_BANDS: Record<ZoneBiome, { day: string[]; night: string[] }> = {
  ice: {
    day: ['#1038a8', '#2060d0', '#4094e8', '#78ccf8', '#b8f0ff', '#e4ffff'],
    night: ['#040418', '#080e34', '#101e58', '#1c3278', '#284a98', '#142458'],
  },
  jungle: {
    day: ['#0c60c8', '#2090e0', '#50c4e8', '#90ecdc', '#c4f8d0', '#58c098'],
    night: ['#020610', '#061220', '#0a222c', '#103438', '#184440', '#082028'],
  },
  desert: {
    day: ['#1450c8', '#2880e4', '#68b4f4', '#b8dcf8', '#ffe498', '#ffd078'],
    night: ['#10062c', '#2c0c4c', '#6c1c54', '#b4384c', '#e86c44', '#f8a850'],
  },
  neon: {
    day: ['#0a0420', '#1e0844', '#481068', '#841c78', '#cc3084', '#ff6498'],
    night: ['#02010c', '#080420', '#120838', '#1e0e50', '#2c1464', '#160a38'],
  },
  fortress: {
    day: ['#000008', '#020416', '#060c2a', '#0c1844', '#142860', '#081434'],
    night: ['#080008', '#1a0410', '#380818', '#5c0e1c', '#7c1820', '#24060c'],
  },
};

function drawDitheredSky(ctx: CanvasRenderingContext2D, bands: string[]): void {
  const bandH = Math.ceil(SCREEN_HEIGHT / bands.length);
  for (let i = 0; i < bands.length; i++) {
    const y0 = i * bandH;
    ctx.fillStyle = bands[i];
    ctx.fillRect(0, y0, SCREEN_WIDTH, bandH + 1);
    if (i < bands.length - 1) {
      // 4px ordered 16-bit Mega Drive dither transition between adjacent sky bands
      const seam = y0 + bandH - 2;
      ctx.fillStyle = bands[i + 1];
      for (let x = 0; x < SCREEN_WIDTH; x += 2) {
        ctx.fillRect(x, seam, 1, 1);
        ctx.fillRect(x + 1, seam + 1, 1, 1);
      }
      ctx.fillStyle = bands[i];
      for (let x = 0; x < SCREEN_WIDTH; x += 2) {
        ctx.fillRect(x + 1, seam + 2, 1, 1);
      }
    }
  }
}

function drawBand(ctx: CanvasRenderingContext2D, spr: LoadedSprite | undefined, y: number, camX: number, speed: number): void {
  if (!spr) return;
  const offset = ((Math.floor(camX * speed) % spr.width) + spr.width) % spr.width;
  for (let x = -offset; x < SCREEN_WIDTH; x += spr.width) ctx.drawImage(spr.img, x, Math.round(y));
}

function drawPixelClouds(
  ctx: CanvasRenderingContext2D,
  camX: number,
  tick: number,
  baseY: number,
  speed: number,
  body: string,
  hi: string,
  shade: string
): void {
  const spacing = 148;
  const shift = ((Math.floor(camX * speed + tick * 0.08) % spacing) + spacing) % spacing;
  for (let x = -shift - spacing; x < SCREEN_WIDTH + spacing; x += spacing) {
    ctx.fillStyle = shade;
    ctx.fillRect(x + 2, baseY + 8, 56, 4);
    ctx.fillStyle = body;
    ctx.fillRect(x, baseY + 3, 60, 6);
    ctx.fillRect(x + 10, baseY - 2, 34, 6);
    ctx.fillRect(x + 18, baseY - 6, 18, 5);
    ctx.fillStyle = hi;
    ctx.fillRect(x + 12, baseY - 2, 30, 2);
    ctx.fillRect(x + 20, baseY - 6, 14, 2);
  }
}

/**
 * Nebulosa lontana: tre veli ellittici inclinati che si sommano verso il centro, con i bordi
 * sfrangiati a scacchiera (dither), al posto di un rettangolo pieno.
 */
export function drawNebula(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const veils: [number, number, string][] = [
    [62, 15, 'rgba(64, 120, 255, 0.12)'],
    [42, 10, 'rgba(132, 96, 255, 0.14)'],
    [20, 5, 'rgba(220, 170, 255, 0.16)'],
  ];
  for (const [rx, ry, col] of veils) {
    ctx.fillStyle = col;
    for (let dy = -ry; dy <= ry; dy++) {
      const t = dy / ry;
      const hw = Math.round(rx * Math.sqrt(1 - t * t) + Math.sin(dy * 1.7 + rx) * 3);
      if (hw < 6) continue;
      const y = Math.round(cy + dy);
      // Le righe alte scivolano a destra: la nube è inclinata
      const x0 = Math.round(cx - dy * 1.5);
      ctx.fillRect(x0 - hw + 4, y, 2 * hw - 8, 1);
      for (let o = dy & 1; o < 4; o += 2) {
        ctx.fillRect(x0 - hw + o, y, 1, 1);
        ctx.fillRect(x0 + hw - 1 - o, y, 1, 1);
      }
    }
  }
  // Due stelle giovani nel cuore della nube
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(Math.round(cx) - 6, Math.round(cy) - 1, 1, 1);
  ctx.fillStyle = '#d8c8ff';
  ctx.fillRect(Math.round(cx) + 9, Math.round(cy) + 2, 1, 1);
}

/** Full-screen 4-5 layer parallax backdrop of a Zone 4-8 biome. */
export function drawZoneBackdrop(
  ctx: CanvasRenderingContext2D,
  atlas: AtlasLike,
  b: ZoneBiome,
  night: boolean,
  camX: number,
  camY: number,
  tick: number,
  /** Le particelle a mezza distanza; un plugin di bioma col suo meteo le toglie. */
  ambient = true
): void {
  const startY = -Math.min(18, Math.max(0, Math.floor(camY * 0.035)));
  const n = zoneSpriteNames(b);

  // Layer 0: Crisp 16-bit dithered sky bands
  drawDitheredSky(ctx, night ? SKY_BANDS[b].night : SKY_BANDS[b].day);

  // Layer 1: Celestial / atmospheric sky elements
  if (b === 'fortress' || (night && b !== 'jungle') || b === 'neon') {
    for (let i = 0; i < 54; i++) {
      const sx = (((i * 97 - Math.floor(camX * 0.012)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
      const sy = ((i * 53) % 118) + 4;
      const on = (tick + i * 13) % 84 > 10;
      if (on) {
        ctx.fillStyle = i % 5 === 0 ? '#ffe898' : i % 7 === 0 ? '#80e8ff' : '#ffffff';
        const sz = i % 9 === 0 ? 2 : 1;
        ctx.fillRect(sx, sy + startY, sz, sz);
      }
    }
  }

  if (b === 'ice') {
    if (night) {
      // Shimmering emerald-violet Mega Drive aurora curtains
      for (let k = 0; k < 3; k++) {
        const col = k === 1 ? 'rgba(180, 96, 255, 0.22)' : 'rgba(64, 255, 200, 0.24)';
        ctx.fillStyle = col;
        for (let x = 0; x < SCREEN_WIDTH; x += 3) {
          const y = 16 + k * 11 + Math.sin((x + camX * 0.03 + tick * (0.7 + k * 0.2)) / 36) * 10;
          const h = 16 + Math.sin((x + tick * 1.2) / 21) * 7;
          ctx.fillRect(x, Math.round(y + startY), 2, Math.round(h));
        }
      }
    } else {
      drawPixelClouds(ctx, camX, tick, startY + 20, 0.025, '#e8fbff', '#ffffff', '#98d8f8');
    }
  } else if (b === 'jungle' && !night) {
    drawPixelClouds(ctx, camX, tick, startY + 18, 0.025, '#f0fff4', '#ffffff', '#9ce8cc');
    // Subtle sunlit shafts piercing the misty valley
    ctx.fillStyle = 'rgba(255, 255, 210, 0.09)';
    for (let k = 0; k < 4; k++) {
      const x0 = (((k * 132 - Math.floor(camX * 0.04)) % 528) + 528) % 528 - 60;
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0 + 28, 0);
      ctx.lineTo(x0 + 104, SCREEN_HEIGHT);
      ctx.lineTo(x0 + 58, SCREEN_HEIGHT);
      ctx.closePath();
      ctx.fill();
    }
  } else if (b === 'desert') {
    // Crisp pixel-art raster desert sun / Arabian crimson twilight disc with stepped glow rings
    const sunX = Math.round(310 - (((Math.floor(camX * 0.02) % 480) + 480) % 480) + 90);
    const sunY = Math.round(startY + (night ? 64 : 38));
    const drawPixelDisc = (rad: number, col: string) => {
      ctx.fillStyle = col;
      for (let dy = -rad; dy <= rad; dy++) {
        const hw = Math.round(Math.sqrt(rad * rad - dy * dy));
        ctx.fillRect(sunX - hw, sunY + dy, hw * 2, 1);
      }
    };
    drawPixelDisc(24, night ? 'rgba(248, 128, 64, 0.26)' : 'rgba(255, 240, 168, 0.30)');
    drawPixelDisc(16, night ? '#ff9848' : '#ffe888');
    drawPixelDisc(10, night ? '#ffe498' : '#fffef0');
  } else if (b === 'neon') {
    // Iconic synthwave sunset sun with horizontal scanline bars (Act 1) or sweeping searchlights (Act 2)!
    if (!night) {
      const sunX = Math.floor(SCREEN_WIDTH * 0.52);
      const sunY = startY + 56;
      for (let dy = -26; dy <= 26; dy++) {
        if (dy > 4 && dy % 4 === 0) continue; // scanline cut
        const hw = Math.round(Math.sqrt(26 * 26 - dy * dy));
        ctx.fillStyle = dy < -8 ? '#fff068' : dy < 6 ? '#ff7848' : '#ff2498';
        ctx.fillRect(sunX - hw, sunY + dy, hw * 2, 1);
      }
    } else {
      // Sweeping cyber searchlight beams
      for (let k = 0; k < 3; k++) {
        const bx = 70 + k * 140;
        const sway = Math.sin(tick * 0.022 + k * 2.1) * 58;
        ctx.fillStyle = k === 1 ? 'rgba(255, 36, 164, 0.11)' : 'rgba(36, 244, 255, 0.11)';
        ctx.beginPath();
        ctx.moveTo(bx - 4, SCREEN_HEIGHT);
        ctx.lineTo(bx + 4, SCREEN_HEIGHT);
        ctx.lineTo(bx + sway + 22, 0);
        ctx.lineTo(bx + sway - 22, 0);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (b === 'fortress' && !night) {
    // Distant cosmic nebula glow
    drawNebula(ctx, 320 - (((Math.floor(camX * 0.01) % 300) + 300) % 300), startY + 27);
  }

  // Layer 2: Far parallax band (0.05x)
  drawBand(ctx, atlas.get(night ? n.farNight : n.far), startY + 34, camX, 0.05);

  // Ambient mid-depth weather particles
  for (let i = 0; ambient && i < 26; i++) {
    const seedX = i * 89;
    if (b === 'ice') {
      const x = (((seedX - Math.floor(camX * 0.28) + Math.floor(Math.sin(tick * 0.025 + i) * 14)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
      const y = (((i * 37 + Math.floor(tick * (0.6 + (i % 4) * 0.22))) % 240) + 240) % 240;
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#c0f4ff';
      ctx.fillRect(x, y, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
    } else if (b === 'jungle') {
      if (night) {
        const x = (((seedX - Math.floor(camX * 0.25) + Math.floor(Math.sin(tick * 0.03 + i) * 18)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
        const y = 50 + ((i * 41) % 160) + Math.sin(tick * 0.05 + i) * 6;
        if ((tick + i * 17) % 72 < 46) {
          ctx.fillStyle = '#d8ff58';
          ctx.fillRect(x, Math.round(y), 2, 2);
        }
        const rx = (((i * 61 + Math.floor(tick * 1.4)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
        const ry = ((i * 29 + tick * 7) % 260) - 20;
        ctx.fillStyle = 'rgba(160, 232, 255, 0.36)';
        ctx.fillRect(rx, ry, 1, 8);
      } else {
        const x = (((seedX - Math.floor(camX * 0.28) + Math.floor(Math.sin(tick * 0.03 + i) * 18)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
        const y = (((i * 37 + Math.floor(tick * (0.35 + (i % 3) * 0.15))) % 240) + 240) % 240;
        ctx.fillStyle = i % 2 === 0 ? '#78f038' : '#ffe040';
        ctx.fillRect(x, y, 2, 1);
      }
    } else if (b === 'desert') {
      const x = (((seedX + Math.floor(tick * (1.4 + (i % 3) * 0.6)) - Math.floor(camX * 0.36)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
      const y = 110 + ((i * 47) % 120) + Math.sin(tick * 0.04 + i) * 4;
      ctx.fillStyle = night ? 'rgba(255, 190, 130, 0.45)' : 'rgba(255, 240, 175, 0.55)';
      ctx.fillRect(x, Math.round(y), 4, 1);
    } else if (b === 'neon' && night) {
      const rx = (((i * 61 - Math.floor(camX * 0.2) + Math.floor(tick * 1.6)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
      const ry = ((i * 29 + tick * 8) % 260) - 20;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 100, 220, 0.38)' : 'rgba(120, 240, 255, 0.38)';
      ctx.fillRect(rx, ry, 1, 9);
    } else if (b === 'fortress') {
      const x = (((seedX - Math.floor(camX * 0.32) - Math.floor(tick * 0.45)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
      const y = 24 + ((i * 53) % 190);
      ctx.fillStyle = night ? (i % 2 === 0 ? '#ff9848' : '#ff3838') : '#98c8ff';
      ctx.fillRect(x, y, i % 4 === 0 ? 2 : 1, 1);
    }
  }

  // Layer 3: Mid landmark band (0.14x)
  drawBand(ctx, atlas.get(night ? n.midNight : n.mid), startY + 94, camX, 0.14);

  // Layer 4: Near silhouette & structural horizon band (0.26x)
  drawBand(ctx, atlas.get(night ? n.nearNight : n.near), startY + 194, camX, 0.26);

  // Layer 5: Animated raster shimmer / reflection strips on the lower horizon (classic Mega Drive line-scroll!)
  const baseShimmerY = startY + 216;
  const shimmerCol =
    b === 'ice'
      ? night
        ? '#70d8ff'
        : '#ffffff'
      : b === 'jungle'
        ? night
          ? '#48b8a8'
          : '#a8f8e0'
        : b === 'desert'
          ? night
            ? '#f09850'
            : '#fff4b0'
          : b === 'neon'
            ? '#24f4ff'
            : night
              ? '#ff6038'
              : '#60e8ff';
  ctx.fillStyle = shimmerCol;
  for (let row = 0; row < 4; row++) {
    const ry = baseShimmerY + row * 6;
    const spacing = 42 + row * 12;
    const shift = ((Math.floor(camX * (0.3 + row * 0.05) + tick * (0.35 + row * 0.1)) % spacing) + spacing) % spacing;
    const len = Math.floor(tick / 10 + row) % 2 === 0 ? 10 + row * 2 : 6 + row;
    for (let gx = -shift; gx < SCREEN_WIDTH; gx += spacing) {
      ctx.fillRect(gx, ry, len, 1);
    }
  }
}

/** Crisp 16-bit preview card used by Data Select & Level Select. */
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
  const night = act === 2;
  const bands = night ? SKY_BANDS[b].night : SKY_BANDS[b].day;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const bh = Math.ceil(h / bands.length);
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i];
    ctx.fillRect(x, y + i * bh, w, bh + 1);
  }
  const cx = x + Math.floor(w / 2);
  const groundY = y + Math.floor(h * 0.64);
  if (b === 'ice') {
    ctx.fillStyle = night ? '#243a8c' : '#5898e0';
    ctx.beginPath();
    ctx.moveTo(x, groundY);
    ctx.lineTo(x + w * 0.32, y + 7);
    ctx.lineTo(x + w * 0.56, groundY - 6);
    ctx.lineTo(x + w * 0.82, y + 13);
    ctx.lineTo(x + w, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4ffff';
    ctx.fillRect(Math.round(x + w * 0.32) - 4, y + 7, 8, 5);
    ctx.fillRect(Math.round(x + w * 0.82) - 3, y + 13, 6, 4);
  } else if (b === 'jungle') {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = night ? '#0a3028' : i % 2 ? '#28b030' : '#48d42c';
      ctx.fillRect(x + i * 14, y + 4 + (i % 2) * 3, 16, 12);
    }
    ctx.fillStyle = '#5c341c';
    ctx.fillRect(x + 12, y + 12, 5, groundY - y - 12);
    ctx.fillRect(x + w - 19, y + 12, 5, groundY - y - 12);
    ctx.fillStyle = '#9cf438';
    const sway = Math.round(Math.sin(tick / 18) * 6);
    ctx.fillRect(cx + sway, y + 12, 2, 18);
  } else if (b === 'desert') {
    ctx.fillStyle = night ? '#b45848' : '#f8c86c';
    ctx.beginPath();
    ctx.moveTo(cx - 24, groundY);
    ctx.lineTo(cx, y + 6);
    ctx.lineTo(cx + 24, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = night ? '#481c3c' : '#984c28';
    ctx.beginPath();
    ctx.moveTo(cx, y + 6);
    ctx.lineTo(cx + 24, groundY);
    ctx.lineTo(cx, groundY);
    ctx.closePath();
    ctx.fill();
  } else if (b === 'neon') {
    for (let i = 0; i < 6; i++) {
      const bx = x + i * Math.ceil(w / 6);
      const top = y + 6 + ((i * 17) % 18);
      ctx.fillStyle = '#120a2c';
      ctx.fillRect(bx, top, Math.ceil(w / 6) - 1, groundY - top);
      ctx.fillStyle = (Math.floor(tick / 10) + i) % 2 === 0 ? '#ff24a4' : '#24f4ff';
      ctx.fillRect(bx + 2, top + 3, Math.ceil(w / 6) - 5, 2);
    }
  } else {
    ctx.fillStyle = night ? '#7c1820' : '#10347c';
    ctx.beginPath();
    ctx.arc(cx, y + h + 38, 68, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = night ? '#ff4038' : '#38ecff';
    ctx.fillRect(x, y + 7, w, 2);
  }
  ctx.fillStyle = b === 'ice' ? '#78ccf8' : b === 'jungle' ? '#28b030' : b === 'desert' ? '#f4be4c' : b === 'neon' ? '#24f4ff' : '#98aec8';
  ctx.fillRect(x, groundY, w, 4);
  ctx.fillStyle = b === 'ice' ? '#204098' : b === 'jungle' ? '#6c3c1c' : b === 'desert' ? '#d88c30' : b === 'neon' ? '#201844' : '#44546c';
  ctx.fillRect(x, groundY + 4, w, h - (groundY - y) - 4);
  ctx.restore();
}
