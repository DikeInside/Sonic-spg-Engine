/**
 * Classic 16-bit Mega Drive Title Screen Large Hero Portraits (Sonic, Tails, Knuckles, Sonic & Tails).
 * Styled after Sonic 1 / Sonic 2 / Sonic 3's iconic large pixel-art busts rising out of the golden
 * winged emblem, rendered once at startup to integer-pixel offscreen canvases (zero blurry scaling!).
 */
import type { HeroChoice } from './renderer';

type Ctx = CanvasRenderingContext2D;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function px(ctx: Ctx, x: number, y: number, w: number, h: number, col: string): void {
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function disc(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, col: string): void {
  ctx.fillStyle = col;
  const ryi = Math.ceil(ry);
  for (let dy = -ryi; dy <= ryi; dy++) {
    const t = dy / ry;
    if (t * t > 1) continue;
    const hw = Math.round(rx * Math.sqrt(1 - t * t));
    ctx.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2, 1);
  }
}

/** Draws a swept Mega Drive quill / ear spike from base (x0,y0) tapering to tip (x1,y1). */
function spike(
  ctx: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r0: number,
  col: string,
  outline?: string
): void {
  const steps = Math.max(8, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  if (outline) {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      const r = Math.max(1.2, r0 * (1 - t * 0.88)) + 1.4;
      disc(ctx, x, y, r, r, outline);
    }
  }
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    const r = Math.max(1, r0 * (1 - t * 0.88));
    disc(ctx, x, y, r, r, col);
  }
}

const OUT = '#060818';

/** Draws iconic Mega Drive BIG Sonic bust centered around (cx, cy). `wagFrame`: 0 or 1; `blink`: boolean. */
function drawSonicBust(ctx: Ctx, cx: number, cy: number, wagFrame: number, blink: boolean, showHand = true): void {
  const blueD = '#182488';
  const blueM = '#2449db';
  const blueL = '#4968ff';
  const blueH = '#90b4ff';
  const skinD = '#b86c48';
  const skinM = '#ffb890';
  const skinL = '#ffe0c4';

  // 1. Sweeping rear quills (3 bold Mega Drive spikes arching left/back!)
  spike(ctx, cx - 10, cy - 16, cx - 44, cy - 28, 12, blueM, OUT);
  spike(ctx, cx - 12, cy - 19, cx - 38, cy - 27, 6, blueL);
  spike(ctx, cx - 14, cy - 4, cx - 46, cy - 6, 11, blueM, OUT);
  spike(ctx, cx - 16, cy - 7, cx - 39, cy - 7, 5, blueL);
  spike(ctx, cx - 12, cy + 8, cx - 40, cy + 16, 9, blueD, OUT);
  spike(ctx, cx - 14, cy + 6, cx - 33, cy + 12, 4, blueM);

  // 2. Torso & peach belly rising from the golden ring
  disc(ctx, cx - 2, cy + 32, 18, 16, OUT);
  disc(ctx, cx - 2, cy + 32, 16, 14, blueM);
  disc(ctx, cx - 6, cy + 30, 10, 10, blueD);
  disc(ctx, cx + 2, cy + 34, 10, 10, skinD);
  disc(ctx, cx + 2, cy + 33, 9, 9, skinM);
  disc(ctx, cx + 3, cy + 30, 5, 4, skinL);

  // 3. Far right ear & near left ear
  spike(ctx, cx + 10, cy - 20, cx + 18, cy - 36, 7, blueM, OUT);
  spike(ctx, cx + 11, cy - 21, cx + 16, cy - 31, 3.5, skinM);
  spike(ctx, cx - 10, cy - 20, cx - 18, cy - 36, 8, blueM, OUT);
  spike(ctx, cx - 10, cy - 20, cx - 15, cy - 30, 4, skinD);
  spike(ctx, cx - 9, cy - 21, cx - 14, cy - 29, 2.8, skinM);

  // 4. Main rounded heroic head with 4-shade Mega Drive shading
  disc(ctx, cx, cy - 6, 25, 24, OUT);
  disc(ctx, cx, cy - 6, 23, 22, blueD);
  disc(ctx, cx + 1, cy - 8, 21, 20, blueM);
  disc(ctx, cx - 2, cy - 14, 15, 11, blueL);
  disc(ctx, cx - 5, cy - 19, 8, 4, blueH);

  // 5. Expressive conjoined white Sonic eyes
  disc(ctx, cx + 2, cy - 8, 12, 13, OUT);
  disc(ctx, cx + 14, cy - 8, 9, 12, OUT);
  disc(ctx, cx + 2, cy - 8, 10, 11, '#e0e8f8');
  disc(ctx, cx + 14, cy - 8, 7.5, 10, '#e0e8f8');
  disc(ctx, cx + 2, cy - 9, 9, 10, '#ffffff');
  disc(ctx, cx + 14, cy - 9, 6.5, 9, '#ffffff');

  // Brow ridge cutting across top of eyes for confident classic Sonic attitude!
  px(ctx, cx - 10, cy - 21, 30, 5, blueM);
  px(ctx, cx - 8, cy - 17, 26, 2, OUT);
  px(ctx, cx - 4, cy - 16, 18, 2, blueD);

  if (blink) {
    // Classic quick blink (eyelids drop smoothly from brow ridge to crease!)
    px(ctx, cx - 7, cy - 16, 16, 11, blueM);
    px(ctx, cx - 7, cy - 5, 16, 2, OUT);
    px(ctx, cx + 9, cy - 16, 12, 11, blueM);
    px(ctx, cx + 9, cy - 5, 12, 2, OUT);
  } else {
    // Bold vertical Mega Drive eye pupils + crisp specular glints
    disc(ctx, cx + 5, cy - 6, 3.2, 6.5, OUT);
    disc(ctx, cx + 15, cy - 6, 2.8, 6.0, OUT);
    px(ctx, cx + 4, cy - 9, 2, 3, '#ffffff');
    px(ctx, cx + 14, cy - 9, 2, 3, '#ffffff');
  }

  // 6. Sculpted peach muzzle, cheeky smirk & shiny black nose
  disc(ctx, cx + 8, cy + 7, 17, 10, OUT);
  disc(ctx, cx + 8, cy + 7, 15, 8.5, skinD);
  disc(ctx, cx + 8, cy + 6, 14, 7.5, skinM);
  disc(ctx, cx + 5, cy + 4, 8, 3.5, skinL);
  // Confident Sonic smirk
  px(ctx, cx + 2, cy + 9, 11, 2, OUT);
  px(ctx, cx + 12, cy + 8, 3, 2, OUT);
  px(ctx, cx + 1, cy + 8, 2, 1, OUT);
  // Shiny black oval nose sticking slightly past the muzzle
  disc(ctx, cx + 21, cy + 1, 5, 3.5, OUT);
  px(ctx, cx + 20, cy - 1, 3, 1, '#98a4b8');
  px(ctx, cx + 21, cy - 1, 2, 1, '#ffffff');

  // 7. Iconic Sonic 1 / Sonic 2 Wagging White-Gloved Finger!
  if (showHand) {
    const hx = cx + 29;
    const hy = cy + 20;
    const lean = wagFrame === 0 ? -4 : 5;
    // Glove cuff & fist
    disc(ctx, hx, hy + 5, 10, 9, OUT);
    disc(ctx, hx, hy + 5, 8.5, 7.5, '#b8c0d0');
    disc(ctx, hx - 1, hy + 4, 7, 6, '#ffffff');
    px(ctx, hx - 7, hy + 11, 14, 3, OUT);
    px(ctx, hx - 6, hy + 12, 12, 2, '#d0d8e8');
    // Pointing index finger wagging left <-> right!
    spike(ctx, hx, hy + 1, hx + lean, hy - 18, 4.2, '#ffffff', OUT);
    px(ctx, hx + Math.round(lean * 0.4), hy - 8, 2, 4, '#d0d8e8');
  }
}

/** Draws iconic Mega Drive BIG Tails bust centered around (cx, cy). */
function drawTailsBust(ctx: Ctx, cx: number, cy: number, wagFrame: number, blink: boolean): void {
  const furD = '#a84400';
  const furM = '#f08818';
  const furL = '#ffb830';
  const furH = '#ffe878';

  // 1. Fluffy white chest & amber shoulders
  disc(ctx, cx, cy + 31, 18, 14, OUT);
  disc(ctx, cx, cy + 31, 16, 12, furM);
  disc(ctx, cx, cy + 32, 11, 10, '#c8d0e0');
  disc(ctx, cx, cy + 31, 9, 8, '#ffffff');

  // 2. Large expressive triangular fox ears (twitch subtly on wagFrame!)
  const twitch = wagFrame === 0 ? 0 : 2;
  spike(ctx, cx - 14, cy - 16, cx - 28 - twitch, cy - 40, 11, furM, OUT);
  spike(ctx, cx - 15, cy - 17, cx - 25 - twitch, cy - 34, 6, '#ffffff');
  spike(ctx, cx + 14, cy - 16, cx + 28 + twitch, cy - 40, 11, furM, OUT);
  spike(ctx, cx + 15, cy - 17, cx + 25 + twitch, cy - 34, 6, '#ffffff');

  // 3. Round head + fluffy white side cheek tufts
  disc(ctx, cx, cy - 5, 23, 21, OUT);
  disc(ctx, cx, cy - 5, 21, 19, furD);
  disc(ctx, cx, cy - 7, 20, 18, furM);
  disc(ctx, cx - 2, cy - 13, 14, 9, furL);
  disc(ctx, cx - 3, cy - 17, 7, 3, furH);

  // White fluffy cheek tufts on both sides
  spike(ctx, cx - 16, cy + 4, cx - 30, cy + 7, 7, '#ffffff', OUT);
  spike(ctx, cx - 14, cy + 10, cx - 26, cy + 15, 6, '#e0e8f4', OUT);
  spike(ctx, cx + 16, cy + 4, cx + 30, cy + 7, 7, '#ffffff', OUT);
  spike(ctx, cx + 14, cy + 10, cx + 26, cy + 15, 6, '#e0e8f4', OUT);

  // White lower face / muzzle
  disc(ctx, cx, cy + 7, 17, 10, '#d0d8e8');
  disc(ctx, cx, cy + 6, 16, 9, '#ffffff');

  // 4. Big friendly eyes
  disc(ctx, cx - 7, cy - 5, 7, 10, OUT);
  disc(ctx, cx + 7, cy - 5, 7, 10, OUT);
  disc(ctx, cx - 7, cy - 5, 5.5, 8.5, '#ffffff');
  disc(ctx, cx + 7, cy - 5, 5.5, 8.5, '#ffffff');
  if (blink) {
    px(ctx, cx - 13, cy - 5, 12, 2, OUT);
    px(ctx, cx + 1, cy - 5, 12, 2, OUT);
  } else {
    disc(ctx, cx - 5, cy - 4, 2.8, 5.5, OUT);
    disc(ctx, cx + 5, cy - 4, 2.8, 5.5, OUT);
    px(ctx, cx - 6, cy - 7, 2, 2, '#ffffff');
    px(ctx, cx + 4, cy - 7, 2, 2, '#ffffff');
  }

  // 5. Three iconic forehead bangs!
  spike(ctx, cx - 4, cy - 20, cx - 12, cy - 30, 4.5, furL, OUT);
  spike(ctx, cx, cy - 21, cx + 1, cy - 33, 5, furL, OUT);
  spike(ctx, cx + 5, cy - 20, cx + 13, cy - 29, 4.5, furM, OUT);

  // Cute nose & happy smile
  disc(ctx, cx, cy + 4, 3.2, 2.4, OUT);
  px(ctx, cx - 1, cy + 3, 2, 1, '#b8c4d8');
  px(ctx, cx - 5, cy + 9, 10, 2, OUT);
  px(ctx, cx - 7, cy + 8, 2, 1, OUT);
  px(ctx, cx + 5, cy + 8, 2, 1, OUT);
}

/** Draws iconic Mega Drive BIG Knuckles bust centered around (cx, cy). */
function drawKnucklesBust(ctx: Ctx, cx: number, cy: number, wagFrame: number, blink: boolean): void {
  const redD = '#780818';
  const redM = '#d81828';
  const redL = '#ff4048';
  const redH = '#ff9898';
  const skinD = '#b86c48';
  const skinM = '#ffb890';
  const skinL = '#ffe0c4';

  // 1. Heavy dreadlocks draping down both sides!
  for (const [bx, tx, ty] of [
    [-16, -34, 18],
    [-12, -28, 26],
    [14, 34, 18],
    [10, 28, 26],
  ]) {
    spike(ctx, cx + bx, cy - 12, cx + tx, cy + ty, 9.5, redM, OUT);
    spike(ctx, cx + bx, cy - 14, cx + tx * 0.8, cy + ty * 0.75, 4.5, redL);
  }

  // 2. Crimson torso + signature white crescent chest mark!
  disc(ctx, cx, cy + 31, 19, 15, OUT);
  disc(ctx, cx, cy + 31, 17, 13, redM);
  disc(ctx, cx, cy + 28, 10, 5, '#ffffff');
  disc(ctx, cx, cy + 26, 8, 4, redM);

  // 3. Sculpted crimson head
  disc(ctx, cx, cy - 7, 23, 22, OUT);
  disc(ctx, cx, cy - 7, 21, 20, redD);
  disc(ctx, cx, cy - 9, 19, 18, redM);
  disc(ctx, cx - 2, cy - 16, 13, 8, redL);
  disc(ctx, cx - 4, cy - 20, 7, 3, redH);

  // 4. Determined furrowed eyes
  disc(ctx, cx - 6, cy - 7, 7, 10, OUT);
  disc(ctx, cx + 8, cy - 7, 7, 10, OUT);
  disc(ctx, cx - 6, cy - 7, 5.5, 8.5, '#ffffff');
  disc(ctx, cx + 8, cy - 7, 5.5, 8.5, '#ffffff');
  // Angry V-shaped brow!
  px(ctx, cx - 15, cy - 18, 32, 6, redM);
  for (let i = 0; i < 12; i++) {
    px(ctx, cx - 12 + i, cy - 14 + Math.floor(i / 4), 2, 2, OUT);
    px(ctx, cx + 13 - i, cy - 14 + Math.floor(i / 4), 2, 2, OUT);
  }
  if (blink) {
    px(ctx, cx - 12, cy - 7, 11, 2, OUT);
    px(ctx, cx + 2, cy - 7, 11, 2, OUT);
  } else {
    disc(ctx, cx - 4, cy - 5, 2.8, 5.2, OUT);
    disc(ctx, cx + 7, cy - 5, 2.8, 5.2, OUT);
    px(ctx, cx - 5, cy - 8, 2, 2, '#9078ff');
    px(ctx, cx + 6, cy - 8, 2, 2, '#9078ff');
  }

  // 5. Pointed echidna muzzle & confident smirk
  disc(ctx, cx + 2, cy + 7, 16, 9, OUT);
  disc(ctx, cx + 2, cy + 7, 14, 7.5, skinD);
  disc(ctx, cx + 2, cy + 6, 13, 6.5, skinM);
  disc(ctx, cx, cy + 4, 7, 3, skinL);
  px(ctx, cx - 5, cy + 9, 13, 2, OUT);
  disc(ctx, cx + 4, cy + 1, 4.2, 3, OUT);
  px(ctx, cx + 3, cy, 2, 1, '#ffffff');

  // 6. Raised spiked white boxing glove (pumps gently on wagFrame!)
  const gy = cy + 20 + (wagFrame === 0 ? 0 : -3);
  const gx = cx + 26;
  disc(ctx, gx, gy, 11, 10, OUT);
  disc(ctx, gx, gy, 9.5, 8.5, '#b8c0d0');
  disc(ctx, gx - 1, gy - 1, 8, 7, '#ffffff');
  // Twin iconic knuckle spikes!
  spike(ctx, gx - 4, gy - 7, gx - 6, gy - 15, 3.2, '#ffffff', OUT);
  spike(ctx, gx + 4, gy - 7, gx + 6, gy - 15, 3.2, '#ffffff', OUT);
}

export class TitlePortraitBank {
  private cache = new Map<string, HTMLCanvasElement>();

  private build(hero: HeroChoice, wagFrame: 0 | 1, blink: boolean): HTMLCanvasElement {
    const key = `${hero}_${wagFrame}_${blink ? 1 : 0}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const [c, ctx] = makeCanvas(136, 98);
    if (hero === 'sonic_tails') {
      // Classic Sonic 2 Duo Bust: Tails smiling on left, Sonic heroically front-right with wagging finger!
      drawTailsBust(ctx, 42, 56, wagFrame, blink);
      drawSonicBust(ctx, 84, 52, wagFrame, blink, true);
    } else if (hero === 'tails') {
      drawTailsBust(ctx, 68, 54, wagFrame, blink);
    } else if (hero === 'knuckles') {
      drawKnucklesBust(ctx, 64, 54, wagFrame, blink);
    } else {
      drawSonicBust(ctx, 64, 52, wagFrame, blink, true);
    }
    this.cache.set(key, c);
    return c;
  }

  draw(ctx: CanvasRenderingContext2D, hero: HeroChoice, cx: number, cy: number, tick: number): void {
    const wagFrame: 0 | 1 = Math.floor(tick / 14) % 2 === 0 ? 0 : 1;
    const blink = tick % 180 >= 172;
    const img = this.build(hero, wagFrame, blink);
    ctx.drawImage(img, Math.round(cx - img.width / 2), Math.round(cy - img.height / 2));
  }
}
