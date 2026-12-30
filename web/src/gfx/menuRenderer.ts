/**
 * Schermate dei menu (titolo, pagine del menu, comandi, brani ed effetti, finale), separate dal
 * disegno del mondo (Milestone 8, punto 13). Del mondo usano solo lo sfondo a parallasse, il testo grande e la
 * dissolvenza, che il renderer del gioco offre con `MenuWorld`.
 */
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/constants';
import { CharacterId } from '../engine/player';
import { BiomeId } from '../game/biome';
import type { StageInfo } from '../game/stages';
import { HeroChoice, Rect } from '../game/menuPages';
import { MenuPageView, drawBackButton, drawMenuPage } from './menuPagesArt';
import { SoundCheckView, drawSoundCheck } from './soundCheckArt';
import { ZONE_BIOMES, ZoneBiome } from './zoneArt';
import { drawZoneThumb } from './zoneBackdrop';
import { SpriteAtlas } from './pixelAtlas';
import { KeyBindings, Player2Keys, blinkOn } from '../game/accessibility';
import { ControlsState } from '../game/controlsScreen';
import { drawControls } from './controlsArt';
import { INTRO_END, INTRO_FLASH, INTRO_TEXT, bustSprite } from '../game/loadOrder';

const isZoneBiome = (b: BiomeId | undefined): b is ZoneBiome => (ZONE_BIOMES as readonly string[]).includes(b ?? '');

/** Quello che le schermate dei menu chiedono al renderer del mondo. */
export interface MenuWorld {
  renderParallaxBackground(ctx: CanvasRenderingContext2D, camX: number, camY: number, tick: number, theme: 'morning' | 'sunset', biome?: BiomeId): void;
  drawGenesisLargeText(ctx: CanvasRenderingContext2D, text: string, centerX: number, centerY: number, scale?: number): void;
  renderFadeOverlay(ctx: CanvasRenderingContext2D, alpha: number, color?: 'black' | 'white'): void;
}

export function heroChoiceToChar(choice: HeroChoice): CharacterId {
  return choice === 'sonic_tails' ? 'sonic' : choice;
}

export class MenuRenderer {
  constructor(
    private readonly atlas: SpriteAtlas,
    private readonly world: MenuWorld
  ) {}

  /** Barra di caricamento: solo rettangoli, perché si vede quando mancano ancora le immagini. */
  drawLoadingBar(ctx: CanvasRenderingContext2D, cx: number, y: number, part: number): void {
    const w = 120;
    const x = Math.round(cx - w / 2);
    ctx.fillStyle = '#ffd820';
    ctx.fillRect(x - 2, y - 2, w + 4, 8);
    ctx.fillStyle = '#04081c';
    ctx.fillRect(x - 1, y - 1, w + 2, 6);
    ctx.fillStyle = '#38a8ff';
    ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, part))), 4);
  }

  /**
   * Authentic 16-bit Pixel-Art Sonic 3 / Sonic Mania Cinematic Boot Intro + Title Screen!
   * - Phase 1 (frames 0..52): Sleek Sega/Mania metallic-sheen "16-BIT SPG ENGINE" splash + white flash!
   * - Phase 2 (frames 52+): Live scrolling Emerald Coast vista with swaying Palm Trees, winged golden emblem,
   *   Sonic & Tails rhythm finger-wag & blinking PRESS START!
   *
   * `loading` (da 0 a 1) mostra la barra di caricamento sotto la scritta, se la rete è lenta.
   */
  renderTitleScreen(
    ctx: CanvasRenderingContext2D,
    tick: number,
    introTimer: number,
    heroChoice: HeroChoice,
    audioSuspended = false,
    loading: number | null = null,
    touch = false
  ): void {
    ctx.imageSmoothingEnabled = false;
    const cx = Math.floor(SCREEN_WIDTH / 2);

    // Phase 1: Authentic Genesis / Mania Cinematic Splash Intro (frames 0..52)
    if (introTimer < INTRO_END) {
      const grad = ctx.createLinearGradient(0, 0, 0, SCREEN_HEIGHT);
      grad.addColorStop(0, '#04081c');
      grad.addColorStop(0.5, '#0a1c52');
      grad.addColorStop(1, '#04081c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

      // Subtle diagonal speed-lines
      ctx.fillStyle = 'rgba(56, 168, 255, 0.14)';
      const stripeShift = Math.floor(tick * 8) % 48;
      for (let sx = -48 + stripeShift; sx < SCREEN_WIDTH + 48; sx += 48) {
        ctx.fillRect(sx, 0, 2, SCREEN_HEIGHT);
      }

      // Blue Genesis ribbon bar behind main title (con le lettere: finché mancano c'è solo la barra di caricamento)
      const barW = Math.min(SCREEN_WIDTH, Math.floor(Math.max(0, introTimer - INTRO_TEXT + 1) * 18));
      ctx.fillStyle = '#0c2878';
      ctx.fillRect(Math.floor(cx - barW / 2), 86, barW, 64);
      ctx.fillStyle = '#ffd820';
      ctx.fillRect(Math.floor(cx - barW / 2), 86, barW, 2);
      ctx.fillRect(Math.floor(cx - barW / 2), 148, barW, 2);

      // Main 16-bit Genesis text + animated metallic sheen sweep!
      if (introTimer >= INTRO_TEXT) {
        this.world.drawGenesisLargeText(ctx, 'SPG ENGINE', cx, 108, 1.05);
        ctx.font = 'bold 9px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#88dcff';
        ctx.fillText('16-BIT SONIC 3 & MANIA EDITION', cx, 134);
        ctx.textAlign = 'left';

        // Metallic light glint sweeping left-to-right across the logo
        const sheenX = Math.floor(-60 + ((introTimer - INTRO_TEXT) / 34) * (SCREEN_WIDTH + 120));
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
        ctx.beginPath();
        ctx.moveTo(sheenX, 88);
        ctx.lineTo(sheenX + 22, 88);
        ctx.lineTo(sheenX + 6, 148);
        ctx.lineTo(sheenX - 16, 148);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Spinning golden ring orbiting the badge
      const ringA = tick * 0.22;
      this.atlas.draw(
        ctx,
        'spr_ring',
        Math.floor(tick / 3) % 4,
        Math.round(cx + Math.cos(ringA) * 124),
        Math.round(118 + Math.sin(ringA) * 26)
      );

      // Fade in (frames 0..8) and dramatic white flash into Title Screen (frames 44..52)
      if (introTimer < 8) {
        this.world.renderFadeOverlay(ctx, 1 - introTimer / 8, 'black');
      } else if (introTimer >= INTRO_FLASH) {
        this.world.renderFadeOverlay(ctx, (introTimer - INTRO_FLASH) / (INTRO_END - INTRO_FLASH), 'white');
      }
      if (loading !== null && introTimer < INTRO_FLASH) this.drawLoadingBar(ctx, cx, introTimer < INTRO_TEXT ? 116 : 162, loading);
      return;
    }

    const postIntro = introTimer - INTRO_END;
    this.world.renderParallaxBackground(ctx, tick * 1.4, 24, tick, 'morning', 'emerald');

    // Live foreground coastal ridge + swaying 16-bit Palm Trees!
    const palmScroll = Math.floor(tick * 0.9) % 212;
    for (let x = -palmScroll; x < SCREEN_WIDTH + 96; x += 212) {
      this.atlas.draw(ctx, 'spr_palm_ehz', 0, x + 36, 232);
      this.atlas.draw(ctx, 'spr_palm_ehz', 0, x + 150, 238);
      this.atlas.draw(ctx, 'spr_asset_ghz_1', Math.floor(tick / 12) % 2, x + 84, 214);
      this.atlas.draw(ctx, 'spr_asset_ghz_2', Math.floor(tick / 4) % 18, x + 124, 220);
    }

    // Lush bottom coastal grass strip framing the bottom edge of the vista
    const grassSpr = this.atlas.get('ehz_grass_128');
    if (grassSpr) {
      const gOff = Math.floor(tick * 1.4) & 127;
      for (let x = -gOff; x < SCREEN_WIDTH + 128; x += 128) {
        ctx.drawImage(grassSpr.img, 0, 0, 128, 22, x, SCREEN_HEIGHT - 22, 128, 22);
      }
    }

    const introT = Math.min(1, postIntro / 26);
    const bounce = introT < 1 ? Math.round((1 - introT) * (1 - introT) * -140) : 0;
    const ey = 92 + bounce;

    // 1. Authentic 16-bit Pixel-Art Winged Golden Emblem (spr_title_emblem)!
    this.atlas.draw(ctx, 'spr_title_emblem', 0, cx, ey);

    // 2. Authentic 16-bit Mega Drive Hero Bust rising out of the golden ring behind the crimson ribbon!
    const riseT = Math.max(0, Math.min(1, (postIntro - 10) / 18));
    const riseOffset = riseT < 1 ? Math.round((1 - riseT) * (1 - riseT) * 68) : 0;
    const breatheY = riseT >= 1 && Math.sin(tick * 0.06) > 0.35 ? -1 : 0;
    // Classic 16-bit Mega Drive title animation: double finger-wag / hand-wave / fist-pump + periodic blink!
    let bustFrame = 0;
    if (riseT >= 1) {
      if (tick % 190 >= 182) {
        bustFrame = 2; // Quick eye blink!
      } else {
        const wagCycle = tick % 96;
        if ((wagCycle >= 16 && wagCycle < 30) || (wagCycle >= 44 && wagCycle < 58)) {
          bustFrame = 1; // Sonic finger wag / Tails hand wave / Knuckles fist pump!
        }
      }
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, SCREEN_WIDTH, Math.round(ey + 24));
    ctx.clip();
    this.atlas.draw(ctx, bustSprite(heroChoice), bustFrame, cx, ey + 23 + riseOffset + breatheY);
    ctx.restore();

    // Redraw lower crimson ribbon & lower ring rim OVER the bust base so the hero emerges from INSIDE the ring!
    const emblem = this.atlas.get('spr_title_emblem');
    if (emblem) {
      const ribbonSrcY = 93;
      const ribbonH = emblem.height - ribbonSrcY;
      ctx.drawImage(
        emblem.img,
        0,
        ribbonSrcY,
        emblem.width,
        ribbonH,
        Math.round(cx - emblem.xorigin),
        Math.round(ey - emblem.yorigin + ribbonSrcY),
        emblem.width,
        ribbonH
      );
    }

    // 3. Crisp Genesis Pixel-Art Lettering inside the crimson arched ribbon!
    this.world.drawGenesisLargeText(ctx, 'EMERALD COAST', cx, ey + 38, 0.82);

    // Animated golden sparkle glints orbiting the ring!
    for (let i = 0; i < 4; i++) {
      const a = tick * 0.032 + (i * Math.PI) / 2;
      if (Math.floor(tick / 10 + i) % 3 === 0) {
        this.atlas.draw(
          ctx,
          'spr_sparkle',
          Math.floor(tick / 4 + i) % 4,
          Math.round(cx + Math.cos(a) * 56),
          Math.round(ey + Math.sin(a) * 48)
        );
      }
    }

    // Subtle dark pill behind subtitle so it pops sharply over the lush grass
    ctx.fillStyle = 'rgba(6, 16, 48, 0.88)';
    ctx.fillRect(cx - 114, ey + 64, 228, 14);
    ctx.strokeStyle = '#ffd820';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 114, ey + 64, 228, 14);
    this.atlas.drawSmallText(ctx, '8 ZONE * 16 BOSS * SUPER FLIGHT', cx, ey + 68, '#fff068', 'center');

    // 4. High-contrast Blinking PRESS START Prompt with crisp 16-bit bitmap lettering!
    if (postIntro > 14 && Math.floor(tick / 22) % 2 === 0) {
      this.world.drawGenesisLargeText(ctx, touch ? 'TOCCA PER GIOCARE' : 'PREMI INVIO', cx, 194, touch ? 0.54 : 0.62);
    }

    // Con la tastiera, una riga con le scorciatoie; col dito basta toccare
    if (!touch) {
      ctx.fillStyle = 'rgba(4, 12, 36, 0.84)';
      ctx.fillRect(cx - 144, 207, 288, 14);
      ctx.strokeStyle = '#3870d8';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - 144, 207, 288, 14);
      ctx.textAlign = 'center';
      ctx.font = 'bold 8px "Courier New", monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('◄ ► EROE  •  INVIO MENU  •  L SCEGLI LIVELLO  •  F2 EDITOR', cx, 217);
      ctx.textAlign = 'left';
    }

    if (audioSuspended && postIntro > 14 && Math.floor(tick / 28) % 2 === 0) {
      ctx.fillStyle = 'rgba(4, 12, 36, 0.8)';
      ctx.fillRect(SCREEN_WIDTH - 154, 6, 148, 13);
      ctx.strokeStyle = '#ffd820';
      ctx.lineWidth = 1;
      ctx.strokeRect(SCREEN_WIDTH - 154, 6, 148, 13);
      this.atlas.drawSmallText(ctx, touch ? 'TOCCA PER L\'AUDIO' : 'AUDIO: PREMI UN TASTO', SCREEN_WIDTH - 80, 9, '#ffe848', 'center');
    }

    if (postIntro < 16) {
      this.world.renderFadeOverlay(ctx, 1 - postIntro / 16, 'white');
    }
  }

  /** Sfondo a scacchi che scorre e intestazione dei menu (Opzioni, Sound Check). */
  private drawMenuBackdrop(ctx: CanvasRenderingContext2D, tick: number, title = '', scale = 1): void {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#081848';
    ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
    const scroll = Math.floor(tick * 0.4) & 31;
    ctx.fillStyle = '#102868';
    for (let y = -32; y < SCREEN_HEIGHT + 32; y += 32) {
      for (let x = -32; x < SCREEN_WIDTH + 32; x += 32) {
        ctx.fillRect(x + scroll, y + scroll, 16, 16);
        ctx.fillRect(x + 16 + scroll, y + 16 + scroll, 16, 16);
      }
    }
    ctx.fillStyle = '#041038';
    ctx.fillRect(0, 0, SCREEN_WIDTH, 32);
    ctx.fillStyle = '#ffd820';
    ctx.fillRect(0, 30, SCREEN_WIDTH, 2);
    if (!title) return;
    this.world.drawGenesisLargeText(ctx, title, 224, 16, scale);
    drawBackButton(ctx, this.atlas);
  }

  /** Una pagina del menu: le voci vengono da `game/menuPages.ts`. */
  renderMenu(ctx: CanvasRenderingContext2D, tick: number, view: MenuPageView): void {
    this.drawMenuBackdrop(ctx, tick);
    const clipped = (r: Rect, draw: () => void): void => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(r.x, r.y, r.w, r.h);
      ctx.clip();
      draw();
      ctx.restore();
    };
    drawMenuPage(ctx, this.atlas, {
      largeText: (text, x, y, scale) => this.world.drawGenesisLargeText(ctx, text, x, y, scale),
      // Le vedute sono pensate alte 54 pixel: nei riquadri più bassi se ne vede la parte di mezzo
      stage: (stage, r) => clipped(r, () => {
        const h = Math.max(54, r.h);
        this.drawStageThumb(ctx, stage, r.x, r.y - Math.floor((h - r.h) / 2), r.w, h, tick);
      }),
      extra: (kind, r) => clipped(r, () => this.drawExtraStageThumb(ctx, kind, r, tick)),
    }, tick, view);
  }

  /** TASTI: rimappare i comandi della tastiera. */
  renderControls(ctx: CanvasRenderingContext2D, tick: number, state: ControlsState, bindings: KeyBindings, player2: Player2Keys): void {
    this.drawMenuBackdrop(ctx, tick, 'COMANDI', 0.72);
    drawControls(ctx, this.atlas, tick, state, bindings, player2);
  }

  /** Sound Check: elenco di musiche ed effetti da ascoltare uno per uno. */
  renderSoundCheck(ctx: CanvasRenderingContext2D, tick: number, view: SoundCheckView): void {
    this.drawMenuBackdrop(ctx, tick, 'BRANI ED EFFETTI', 0.72);
    drawSoundCheck(ctx, this.atlas, tick, view);
  }

  /** Volcano Foundry Act 2 thumbnail: escape shaft with ledges and the lava climbing it. */
  private drawLavaShaftPreview(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, tick: number): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const cave = ctx.createLinearGradient(0, y, 0, y + h);
    cave.addColorStop(0, '#12060a');
    cave.addColorStop(1, '#5a140c');
    ctx.fillStyle = cave;
    ctx.fillRect(x, y, w, h);
    const wallW = Math.max(8, Math.floor(w * 0.2));
    ctx.fillStyle = '#2c1a1e';
    ctx.fillRect(x, y, wallW, h);
    ctx.fillRect(x + w - wallW, y + 8, wallW, h - 8);
    ctx.fillStyle = '#8c92a4';
    ctx.fillRect(x + w - wallW, y + 8, wallW, 2);
    // Alternating one-way ledges
    const innerX0 = x + wallW;
    const innerW = w - wallW * 2;
    for (let i = 0; i < 4; i++) {
      const ly = y + h - 10 - i * Math.floor((h - 14) / 4);
      const lx = i % 2 === 0 ? innerX0 + innerW - Math.floor(innerW * 0.45) : innerX0;
      ctx.fillStyle = '#8c92a4';
      ctx.fillRect(lx, ly, Math.floor(innerW * 0.45), 2);
      ctx.fillStyle = '#f0b818';
      ctx.fillRect(lx, ly + 2, Math.floor(innerW * 0.45), 1);
    }
    // Lava climbing and sinking back in a loop
    const cycle = (tick % 240) / 240;
    const rise = cycle < 0.75 ? cycle / 0.75 : 1 - (cycle - 0.75) / 0.25;
    const lavaY = Math.round(y + h - 4 - rise * (h * 0.55));
    ctx.fillStyle = '#e8400c';
    ctx.fillRect(x, lavaY, w, y + h - lavaY);
    ctx.fillStyle = '#ffc838';
    ctx.fillRect(x, lavaY, w, 2);
    ctx.fillStyle = '#fff0a0';
    for (let gx = x + ((tick >> 1) % 12); gx < x + w; gx += 12) ctx.fillRect(gx, lavaY, 4, 1);
    // Blinking "up" arrow
    if (Math.floor(tick / 12) % 2 === 0) {
      const ax = x + Math.floor(w / 2);
      const ay = y + 10;
      ctx.fillStyle = '#ffd820';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - 6, ay + 7);
      ctx.lineTo(ax + 6, ay + 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(ax - 2, ay + 7, 4, 6);
    }
    ctx.restore();
  }

  private drawExtraStageThumb(ctx: CanvasRenderingContext2D, kind: 'special' | 'bonus', r: Rect, tick: number): void {
    const cx = r.x + Math.floor(r.w / 2);
    ctx.fillStyle = kind === 'special' ? '#101860' : '#281040';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    if (kind === 'special') {
      for (let i = 0; i < 6; i++) {
        const half = 10 + i * 12;
        ctx.fillStyle = i % 2 === 0 ? '#3068f0' : '#f0f0f8';
        ctx.fillRect(cx - half, r.y + 22 + i * 7, half * 2, 7);
      }
      this.atlas.draw(ctx, 'spr_gui_emerald', Math.floor(tick / 20) % 7, cx, r.y + 12);
    } else {
      for (let i = 0; i < 5; i++) this.atlas.draw(ctx, 'spr_bumper', 0, r.x + 14 + i * 24, r.y + 16 + (i % 2) * 22);
    }
  }

  private drawStageThumb(ctx: CanvasRenderingContext2D, stage: StageInfo, x: number, y: number, w: number, h: number, tick: number): void {
    const cx = x + Math.floor(w / 2);
    if (isZoneBiome(stage.biome)) {
      drawZoneThumb(ctx, stage.biome, stage.act, x, y, w, h, tick);
      return;
    }
    if (stage.biome === 'foundry' && stage.act === 2) {
      this.drawLavaShaftPreview(ctx, x, y, w, h, tick);
      return;
    } else if (stage.biome === 'foundry') {
      const sky = ctx.createLinearGradient(0, y, 0, y + 32);
      sky.addColorStop(0, '#1a060a');
      sky.addColorStop(1, '#a02a0c');
      ctx.fillStyle = sky;
      ctx.fillRect(x, y, w, 32);
      ctx.fillStyle = '#3a0e14';
      ctx.beginPath();
      ctx.moveTo(x + 20, y + 32);
      ctx.lineTo(cx - 8, y + 9);
      ctx.lineTo(cx + 8, y + 9);
      ctx.lineTo(x + w - 20, y + 32);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = blinkOn(tick, 16, 8) ? '#ffc838' : '#ff8c18';
      ctx.fillRect(cx - 8, y + 8, 16, 2);
      ctx.fillStyle = '#8c92a4';
      ctx.fillRect(x, y + 32, w, 3);
      for (let hx = x; hx < x + w; hx += 8) {
        ctx.fillStyle = '#f0b818';
        ctx.fillRect(hx, y + 35, 4, 3);
        ctx.fillStyle = '#1c1a1e';
        ctx.fillRect(hx + 4, y + 35, 4, 3);
      }
      ctx.fillStyle = '#2c1a1e';
      ctx.fillRect(x, y + 38, w, 6);
      ctx.fillStyle = '#ff7a14';
      ctx.fillRect(x, y + 44, w, h - 44);
    } else if (stage.biome === 'ruins') {
      const act2 = stage.act === 2;
      ctx.fillStyle = act2 ? '#0e3268' : '#180c42';
      ctx.fillRect(x, y, w, 26);
      ctx.fillStyle = act2 ? '#247898' : '#502890';
      ctx.fillRect(x + 10, y + 6, 12, 20);
      ctx.fillRect(x + w - 22, y + 4, 12, 22);
      ctx.fillStyle = act2 ? '#ffd858' : '#e8b840';
      ctx.fillRect(x, y + 26, w, 5);
      ctx.fillStyle = act2 ? '#20989c' : '#207880';
      ctx.fillRect(x, y + 31, w, 11);
      ctx.fillStyle = act2 ? '#18a8d8' : '#1460a8';
      ctx.fillRect(x, y + 42, w, h - 42);
    } else if (stage.act === 2) {
      ctx.fillStyle = '#a02850';
      ctx.fillRect(x, y, w, 14);
      ctx.fillStyle = '#f07828';
      ctx.fillRect(x, y + 14, w, 18);
      ctx.fillStyle = '#ffe068';
      ctx.beginPath();
      ctx.arc(cx, y + 30, 9, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#289020';
      ctx.fillRect(x, y + 32, w, 8);
      ctx.fillStyle = '#1878b8';
      ctx.fillRect(x, y + 40, w, h - 40);
    } else {
      ctx.fillStyle = '#0048e8';
      ctx.fillRect(x, y, w, 32);
      ctx.fillStyle = '#20a820';
      ctx.fillRect(x, y + 32, w, 8);
      ctx.fillStyle = '#984810';
      ctx.fillRect(x, y + 40, w, h - 40);
    }
  }

  /**
   * Campaign Victory & True Good Ending Screen (Normal Tornado Flight vs 7-Emerald Super Sonic Finale!)
   */
  renderEndingScreen(
    ctx: CanvasRenderingContext2D,
    tick: number,
    character: CharacterId,
    score: number,
    emeralds: number
  ): void {
    ctx.imageSmoothingEnabled = false;
    const cx = Math.floor(SCREEN_WIDTH / 2);
    const isGoodEnding = emeralds >= 7;

    // Scrolling sky vista
    this.world.renderParallaxBackground(ctx, tick * 1.8, 12, tick, isGoodEnding ? 'sunset' : 'morning', 'emerald');

    if (isGoodEnding) {
      // Golden aurora shimmer across sky
      ctx.fillStyle = 'rgba(255, 224, 96, 0.14)';
      ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

      // Orbiting 7 Chaos Emeralds halo!
      const heroY = Math.round(112 + Math.sin(tick * 0.08) * 6);
      for (let e = 0; e < 7; e++) {
        const ang = tick * 0.045 + (e * Math.PI * 2) / 7;
        const ex = Math.round(cx + Math.cos(ang) * 78);
        const ey = Math.round(heroY + Math.sin(ang) * 28);
        if (Math.sin(ang) <= 0) {
          this.atlas.draw(ctx, 'spr_gui_emerald', e, ex, ey);
        }
      }

      // Radiant Super Hero soaring (pixel-exact CRAM palette swap for Sonic, Tails & Knuckles — zero sepia!)
      const superPhase = ((tick >> 2) % 4) as 0 | 1 | 2 | 3;
      if (character === 'sonic') {
        this.atlas.drawSuper(ctx, 'spr_sonic_dash_super', Math.floor(tick / 3) % 2, cx, heroY, superPhase, 1);
      } else if (character === 'tails') {
        this.atlas.drawSuperPartner(ctx, 'tails', 'spr_tails_tail_fly', Math.floor(tick / 2) % 2, cx, heroY, superPhase, 1);
        this.atlas.drawSuperPartner(ctx, 'tails', 'spr_tails_fly', Math.floor(tick / 3) % 2, cx, heroY, superPhase, 1);
      } else {
        this.atlas.drawSuperPartner(ctx, 'knuckles', 'spr_knuckles_glide', Math.floor(tick / 4) % 4, cx, heroY, superPhase, 1);
      }
      this.atlas.draw(ctx, 'spr_super_star', Math.floor(tick / 3) % 6, cx, heroY);

      for (let e = 0; e < 7; e++) {
        const ang = tick * 0.045 + (e * Math.PI * 2) / 7;
        const ex = Math.round(cx + Math.cos(ang) * 78);
        const ey = Math.round(heroY + Math.sin(ang) * 28);
        if (Math.sin(ang) > 0) {
          this.atlas.draw(ctx, 'spr_gui_emerald', e, ex, ey);
        }
      }
    } else {
      // Classic Sonic 2 / Sonic 3 Shaded 16-bit Tornado Biplane Victory Flight!
      const planeX = cx;
      const planeY = Math.round(126 + Math.sin(tick * 0.07) * 5);

      // Rescued Flicky flock escorting the Tornado!
      for (let i = 0; i < 4; i++) {
        const fx = planeX - 110 + i * 74 + Math.round(Math.sin(tick * 0.06 + i * 2) * 10);
        const fy = planeY - 40 + (i % 2) * 14 + Math.round(Math.cos(tick * 0.09 + i) * 5);
        this.atlas.draw(ctx, 'spr_animal_flicky', 1 + (Math.floor(tick / 5 + i) % 2), fx, fy, -1);
      }

      // Cockpit pilot rendered behind upper wing/struts; zero duplicate Tails!
      if (character === 'tails') {
        this.atlas.draw(ctx, 'spr_tails_act_clear', Math.floor(tick / 12) % 2, planeX - 5, planeY - 14, 1);
      } else {
        this.atlas.draw(ctx, 'spr_tails_idle', Math.floor(tick / 8) % 8, planeX - 5, planeY - 11, 1);
      }

      // Authentic 16-bit pixel-art Tornado Biplane (108x48x2 with spinning propeller)
      this.atlas.draw(ctx, 'spr_tornado_biplane', Math.floor(tick / 2) % 2, planeX, planeY);

      // Wing rider (Sonic or Knuckles standing triumphantly on top wing; all 6 Knuckles act_clear frames!)
      if (character === 'knuckles') {
        this.atlas.draw(ctx, 'spr_knuckles_act_clear', Math.floor(tick / 8) % 6, planeX + 12, planeY - 37, 1);
      } else if (character === 'sonic') {
        this.atlas.draw(ctx, 'spr_sonic_act_clear', Math.floor(tick / 12) % 2, planeX + 12, planeY - 37, 1);
      }
    }

    // Top Victory Banner
    ctx.fillStyle = 'rgba(4, 12, 40, 0.84)';
    ctx.fillRect(0, 10, SCREEN_WIDTH, 44);
    ctx.fillStyle = '#ffd820';
    ctx.fillRect(0, 10, SCREEN_WIDTH, 2);
    ctx.fillRect(0, 52, SCREEN_WIDTH, 2);
    this.world.drawGenesisLargeText(
      ctx,
      isGoodEnding ? 'GOOD ENDING' : 'CONGRATULATIONS',
      cx,
      27,
      isGoodEnding ? 0.92 : 0.78
    );
    this.atlas.drawSmallText(
      ctx,
      isGoodEnding ? 'ALL 7 CHAOS EMERALDS MASTERED!' : 'ORBITAL FORTRESS SHUT DOWN! ALL 8 ZONES SAVED!',
      cx,
      41,
      isGoodEnding ? '#ffe848' : '#88e8ff',
      'center'
    );

    // Bottom Score & Emeralds Summary Card
    ctx.fillStyle = 'rgba(4, 12, 40, 0.88)';
    ctx.fillRect(32, 168, SCREEN_WIDTH - 64, 58);
    ctx.strokeStyle = '#ffd820';
    ctx.lineWidth = 2;
    ctx.strokeRect(32, 168, SCREEN_WIDTH - 64, 58);

    this.atlas.drawSmallText(ctx, `FINAL SCORE: ${score}`, cx, 177, '#ffffff', 'center');
    this.atlas.drawSmallText(
      ctx,
      isGoodEnding
        ? 'THANK YOU FOR PLAYING SONIC SPG ENGINE!'
        : `EMERALDS: ${emeralds}/7 - FIND ALL 7 FOR TRUE ENDING!`,
      cx,
      194,
      isGoodEnding ? '#ffe848' : '#90e0ff',
      'center'
    );
    if (Math.floor(tick / 20) % 2 === 0) {
      this.atlas.drawSmallText(ctx, 'PREMI INVIO O TOCCA: MENU', cx, 211, '#ffd820', 'center');
    }
  }
}
