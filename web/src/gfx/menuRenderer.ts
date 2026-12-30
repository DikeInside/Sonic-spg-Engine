/**
 * Schermate dei menu (titolo, Data Select, Level Select, opzioni, comandi, Sound Check, finale), separate dal
 * disegno del mondo (Milestone 8, punto 13). Del mondo usano solo lo sfondo a parallasse, il testo grande e la
 * dissolvenza, che il renderer del gioco offre con `MenuWorld`.
 */
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/constants';
import { CharacterId } from '../engine/player';
import type { StageRecord } from '../game/runRecords';
import { BiomeId } from '../game/biome';
import { BuiltInStageId, LEVEL_SELECT_ROWS, StageInfo, stageInfo } from '../game/stages';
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

export type HeroChoice = 'sonic_tails' | 'sonic' | 'tails' | 'knuckles';

export function heroChoiceToChar(choice: HeroChoice): CharacterId {
  return choice === 'sonic_tails' ? 'sonic' : choice;
}

export type { StageRecord } from '../game/runRecords';

export interface CampaignSavePreview {
  stageId: BuiltInStageId;
  score: number;
  lives: number;
}

export interface SelectScreenState {
  selectedSlot: number; // 0 = Campaign/Continue, 1 = All Stages/Boss Rush, 2 = Quick Stage Pick, 3 = Editor/Custom, 4 = Options
  /** Stage shown in slot 2 (Tab / click on the card header cycles it). */
  zonePick: ZonePick;
  heroChoice: HeroChoice;
  campaignSubMode: 'continue' | 'new';
  campaignSave: CampaignSavePreview | null;
  slot1SubMode: 'all' | 'boss_rush';
  bestBossRushFrames: number | null;
  customSubMode: 'editor' | 'play';
  hasCustomLevel: boolean;
  emeralds: number; // 0..7
  timeAttackGhost: boolean;
  records: Partial<Record<BuiltInStageId, StageRecord>>;
}

/** Stage shown on the Data Select zone card (any act from Zone 2 on). */
export type ZonePick = BuiltInStageId;

export interface LevelSelectState {
  /** Row index into LEVEL_SELECT_ROWS. */
  index: number;
  heroChoice: HeroChoice;
  startAtBoss: boolean;
  superTest: boolean;
  emeralds: number;
  records: SelectScreenState['records'];
  /** First visible row of the scrolling stage list. */
  scroll: number;
}

/** Rows of the scrolling part of the Level Select (stages + Special/Bonus) visible at once. */
export const LEVEL_SELECT_VISIBLE = 8;
const LEVEL_SELECT_STEP = 13;
const LEVEL_SELECT_FIRST_OPTION = Math.max(0, LEVEL_SELECT_ROWS.findIndex((r) => r.kind === 'hero'));

/**
 * Baseline Y of a Level Select row, or null when it is scrolled out of view.
 * Stage rows scroll in a window of LEVEL_SELECT_VISIBLE rows; the run options stay fixed below.
 */
export function levelSelectRowY(i: number, scroll = 0): number | null {
  if (i >= LEVEL_SELECT_FIRST_OPTION) {
    return 52 + LEVEL_SELECT_VISIBLE * LEVEL_SELECT_STEP + 10 + (i - LEVEL_SELECT_FIRST_OPTION) * 14;
  }
  if (i < scroll || i >= scroll + LEVEL_SELECT_VISIBLE) return null;
  return 52 + (i - scroll) * LEVEL_SELECT_STEP;
}

/** Scroll offset that keeps the highlighted row visible. */
export function fitLevelSelectScroll(index: number, scroll: number): number {
  const maxScroll = Math.max(0, LEVEL_SELECT_FIRST_OPTION - LEVEL_SELECT_VISIBLE);
  let s = scroll;
  if (index < LEVEL_SELECT_FIRST_OPTION) {
    if (index < s) s = index;
    if (index >= s + LEVEL_SELECT_VISIBLE) s = index - LEVEL_SELECT_VISIBLE + 1;
  }
  return Math.max(0, Math.min(maxScroll, s));
}

export const HERO_LABELS: Record<HeroChoice, string> = {
  sonic_tails: 'SONIC & TAILS',
  sonic: 'SONIC',
  tails: 'TAILS',
  knuckles: 'KNUCKLES',
};

/** Righe del menu Opzioni, nell'ordine in cui appaiono. */
export const OPTIONS_ROWS = [
  'music',
  'sfx',
  'dropDash',
  'peelOut',
  'coyote',
  'jumpBuffer',
  'ghost',
  'crt',
  'aspect',
  'reduceFlash',
  'debug',
  'controls',
  'soundCheck',
  'back',
] as const;
export type OptionsRow = (typeof OPTIONS_ROWS)[number];
/** Distanza fra le righe delle Opzioni (la prima è a quota 54). */
export const OPTIONS_ROW_STEP = 11;

/** Riga delle Opzioni sotto un tocco a quota `py` (coordinate schermo), o -1. */
export function optionsRowAt(py: number): number {
  const i = Math.floor((py - 54 + 8) / OPTIONS_ROW_STEP);
  return i >= 0 && i < OPTIONS_ROWS.length ? i : -1;
}

/** Barra del volume nelle Opzioni: 10 blocchi da 7 px ogni 9 px. */
export const OPTIONS_VOLUME_BAR = { x: 220, w: 88 } as const;

/**
 * Tocco su una barra del volume: -1 sulla metà sinistra (abbassa), +1 sulla
 * destra (alza), 0 fuori dalla barra. Si lascia qualche pixel di margine.
 */
export function optionsVolumeTap(px: number): -1 | 0 | 1 {
  const { x, w } = OPTIONS_VOLUME_BAR;
  if (px < x - 6 || px > x + w + 6) return 0;
  return px < x + w / 2 ? -1 : 1;
}

export interface OptionsScreenState {
  selectedIndex: number;
  musicVolume: number;
  sfxVolume: number;
  dropDash: boolean;
  peelOut: boolean;
  /** Coyote time e buffer del salto: aggiunte moderne, attive di serie. */
  coyote: boolean;
  jumpBuffer: boolean;
  timeAttackGhost: boolean;
  crtScanlines: boolean;
  aspect43: boolean;
  debugMode: boolean;
  reduceFlashes: boolean;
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
    loading: number | null = null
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
      this.world.drawGenesisLargeText(ctx, 'PRESS START', cx, 194, 0.62);
    }

    // Sleek Genesis dark ribbon behind bottom prompt
    ctx.fillStyle = 'rgba(4, 12, 36, 0.84)';
    ctx.fillRect(cx - 144, 207, 288, 14);
    ctx.strokeStyle = '#3870d8';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 144, 207, 288, 14);
    ctx.textAlign = 'center';
    ctx.font = 'bold 8px "Courier New", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('◄ ► EROE  •  ENTER  •  L LEVEL SELECT  •  F2 EDITOR', cx, 217);
    ctx.textAlign = 'left';

    if (audioSuspended && postIntro > 14 && Math.floor(tick / 28) % 2 === 0) {
      ctx.fillStyle = 'rgba(4, 12, 36, 0.8)';
      ctx.fillRect(SCREEN_WIDTH - 154, 6, 148, 13);
      ctx.strokeStyle = '#ffd820';
      ctx.lineWidth = 1;
      ctx.strokeRect(SCREEN_WIDTH - 154, 6, 148, 13);
      this.atlas.drawSmallText(ctx, 'AUDIO: KEY / CLICK', SCREEN_WIDTH - 80, 9, '#ffe848', 'center');
    }

    if (postIntro < 16) {
      this.world.renderFadeOverlay(ctx, 1 - postIntro / 16, 'white');
    }
  }

  /**
   * Authentic Sonic 3 & Knuckles Data / Character / Zone Select Screen
   * Includes Sonic & Tails Duo, Chaos Emeralds shelf, Best Records & Time Attack indicator!
   */
  renderSelectScreen(ctx: CanvasRenderingContext2D, tick: number, state: SelectScreenState): void {
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = '#082068';
    ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
    const scroll = Math.floor(tick * 0.5) & 31;
    ctx.fillStyle = '#0e3088';
    for (let y = -32; y < SCREEN_HEIGHT + 32; y += 32) {
      for (let x = -32; x < SCREEN_WIDTH + 32; x += 32) {
        ctx.fillRect(x + scroll, y + scroll, 16, 16);
        ctx.fillRect(x + 16 + scroll, y + 16 + scroll, 16, 16);
      }
    }
    ctx.fillStyle = 'rgba(0, 12, 48, 0.45)';
    ctx.fillRect(0, 36, SCREEN_WIDTH, 168);

    // Top Header Bar + Shimmering Chaos Emeralds Shelf!
    ctx.fillStyle = '#041038';
    ctx.fillRect(0, 0, SCREEN_WIDTH, 32);
    ctx.fillStyle = '#ffd820';
    ctx.fillRect(0, 30, SCREEN_WIDTH, 2);
    this.world.drawGenesisLargeText(ctx, 'DATA SELECT', 120, 16, 0.78);

    // Chaos Emeralds progress display (top-right!)
    for (let e = 0; e < 7; e++) {
      const ex = 276 + e * 20;
      const ey = 15;
      if (e < state.emeralds) {
        this.atlas.draw(ctx, 'spr_gui_emerald', e, ex, ey);
      } else {
        ctx.fillStyle = '#182858';
        ctx.fillRect(ex - 4, ey - 5, 8, 10);
        ctx.strokeStyle = '#304888';
        ctx.strokeRect(ex - 4, ey - 5, 8, 10);
      }
    }
    if (state.emeralds >= 3 && Math.floor(tick / 16) % 2 === 0) {
      this.atlas.drawSmallText(ctx, 'SUPER READY!', 198, 12, '#ffe848', 'left');
    }

    const cardW = 76;
    const cardH = 152;
    const gap = 6;
    const startX = Math.floor((SCREEN_WIDTH - (cardW * 5 + gap * 4)) / 2);
    const cardY = 42;

    const pickInfo = stageInfo(state.zonePick);
    const hasSave = state.campaignSave !== null && state.campaignSave.stageId !== 'act1';
    const isContinue = hasSave && state.campaignSubMode === 'continue';
    const saveStage = isContinue ? stageInfo(state.campaignSave!.stageId) : null;
    const isBossRush = state.slot1SubMode === 'boss_rush';
    const slots = [
      {
        title: isContinue ? 'CONTINUE' : 'CAMPAIGN',
        sub: saveStage ? `Z${saveStage.zoneNumber} ACT ${saveStage.act}` : 'ZONE 1-8',
        accent: isContinue ? '#20a878' : '#2088ff',
        record: state.records[saveStage ? saveStage.id : 'act1'],
        isStage: true,
        isAllStages: false,
      },
      {
        title: isBossRush ? 'BOSS RUSH' : 'ALL STAGE',
        sub: isBossRush ? '8 ACT2 BOSS' : '8 ZONE/16',
        accent: isBossRush ? '#d82038' : '#f06820',
        record: undefined,
        isStage: false,
        isAllStages: true,
      },
      {
        ...pickInfo.card,
        sub: `Z${pickInfo.zoneNumber} ACT ${pickInfo.act}`,
        record: state.records[state.zonePick],
        isStage: true,
        isAllStages: false,
      },
      {
        title: state.customSubMode === 'play' && state.hasCustomLevel ? 'CUSTOM' : 'EDITOR',
        sub: state.customSubMode === 'play' && state.hasCustomLevel ? 'PLAY MAP' : 'BUILD+URL',
        accent: '#28c870',
        record: undefined,
        isStage: state.customSubMode === 'play' && state.hasCustomLevel,
        isAllStages: false,
      },
      { title: 'OPTIONS', sub: 'CRT/MANIA', accent: '#c048f0', record: undefined, isStage: false, isAllStages: false },
    ];

    const heroLabel =
      state.heroChoice === 'sonic_tails'
        ? 'S & T'
        : state.heroChoice === 'tails'
          ? 'TAILS'
          : state.heroChoice === 'knuckles'
            ? 'KNUX'
            : 'SONIC';

    for (let i = 0; i < slots.length; i++) {
      const sl = slots[i];
      const active = i === state.selectedSlot;
      const x = startX + i * (cardW + gap);
      const y = active ? cardY - 4 : cardY;
      const cx = x + Math.floor(cardW / 2);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(x + 3, y + 3, cardW, cardH);

      ctx.fillStyle = active ? '#102460' : '#0a1640';
      ctx.fillRect(x, y, cardW, cardH);

      ctx.fillStyle = active ? sl.accent : '#1e3068';
      ctx.fillRect(x + 2, y + 2, cardW - 4, 24);

      ctx.strokeStyle = active ? (Math.floor(tick / 10) % 2 === 0 ? '#ffd820' : '#fff8a0') : '#3858a8';
      ctx.lineWidth = active ? 2 : 1;
      ctx.strokeRect(x, y, cardW, cardH);

      this.atlas.drawSmallText(ctx, sl.title, cx, y + 5, '#ffffff', 'center');
      this.atlas.drawSmallText(ctx, sl.sub, cx, y + 16, '#e8f4ff', 'center');

      const winX = x + 6;
      const winY = y + 31;
      const winW = cardW - 12;
      const winH = 54;
      if (i === 0) {
        if (saveStage) {
          this.drawLevelSelectPreview(ctx, saveStage, 'stage', winX, winY, winW, winH, tick);
        } else {
          ctx.fillStyle = '#0048e8';
          ctx.fillRect(winX, winY, winW, 30);
          ctx.fillStyle = '#20a820';
          ctx.fillRect(winX, winY + 30, winW, 8);
          ctx.fillStyle = '#984810';
          ctx.fillRect(winX, winY + 38, winW, 16);
        }
      } else if (i === 1 && isBossRush) {
        // Fiery Boss Rush Gauntlet preview!
        const bg = ctx.createLinearGradient(0, winY, 0, winY + winH);
        bg.addColorStop(0, '#200414');
        bg.addColorStop(1, '#701020');
        ctx.fillStyle = bg;
        ctx.fillRect(winX, winY, winW, winH);
        this.atlas.drawEggmobileTinted(ctx, Math.floor(tick / 12) % 2, cx, winY + 26, 'omega', 1, false);
        ctx.fillStyle = '#ffd820';
        ctx.fillRect(winX, winY + winH - 6, winW, 2);
      } else if (i === 1) {
        // 4-Biome pixel mosaic preview for direct ALL STAGES Level Select access!
        const halfW = Math.floor(winW / 2);
        const halfH = Math.floor(winH / 2);
        // Top-left: Emerald Coast
        ctx.fillStyle = '#0058f0';
        ctx.fillRect(winX, winY, halfW, halfH);
        ctx.fillStyle = '#20a820';
        ctx.fillRect(winX, winY + halfH - 8, halfW, 4);
        ctx.fillStyle = '#984810';
        ctx.fillRect(winX, winY + halfH - 4, halfW, 4);
        // Top-right: Frost Glacier
        ctx.fillStyle = '#1850a0';
        ctx.fillRect(winX + halfW, winY, winW - halfW, halfH);
        ctx.fillStyle = '#88e8ff';
        ctx.fillRect(winX + halfW, winY + halfH - 7, winW - halfW, 7);
        // Bottom-left: Volcano Foundry
        ctx.fillStyle = '#501014';
        ctx.fillRect(winX, winY + halfH, halfW, winH - halfH);
        ctx.fillStyle = '#ff6814';
        ctx.fillRect(winX, winY + winH - 8, halfW, 8);
        // Bottom-right: Neon Metropolis
        ctx.fillStyle = '#140834';
        ctx.fillRect(winX + halfW, winY + halfH, winW - halfW, winH - halfH);
        ctx.fillStyle = Math.floor(tick / 12) % 2 === 0 ? '#ff48d8' : '#38f0ff';
        ctx.fillRect(winX + halfW + 4, winY + halfH + 8, winW - halfW - 8, 3);
        ctx.fillStyle = '#302068';
        ctx.fillRect(winX + halfW, winY + winH - 7, winW - halfW, 7);
        // Crisp mosaic divider cross
        ctx.fillStyle = '#ffd820';
        ctx.fillRect(winX + halfW - 1, winY, 2, winH);
        ctx.fillRect(winX, winY + halfH - 1, winW, 2);
      } else if (i === 2) {
        // Quick Stage Pick preview: supports ALL 16 stages across all 8 Zones!
        const pick = stageInfo(state.zonePick);
        if (state.zonePick === 'act1') {
          ctx.fillStyle = '#0048e8';
          ctx.fillRect(winX, winY, winW, 30);
          ctx.fillStyle = '#20a820';
          ctx.fillRect(winX, winY + 30, winW, 8);
          ctx.fillStyle = '#984810';
          ctx.fillRect(winX, winY + 38, winW, 16);
        } else if (state.zonePick === 'act2') {
          ctx.fillStyle = '#a02850';
          ctx.fillRect(winX, winY, winW, 14);
          ctx.fillStyle = '#f07828';
          ctx.fillRect(winX, winY + 14, winW, 16);
          ctx.fillStyle = '#ffe068';
          ctx.beginPath();
          ctx.arc(cx, winY + 26, 8, Math.PI, 0);
          ctx.fill();
          ctx.fillStyle = '#289020';
          ctx.fillRect(winX, winY + 30, winW, 8);
          ctx.fillStyle = '#1878b8';
          ctx.fillRect(winX, winY + 38, winW, 16);
        } else if (isZoneBiome(pick.biome)) {
          drawZoneThumb(ctx, pick.biome, pick.act, winX, winY, winW, winH, tick);
        } else if (state.zonePick === 'foundry') {
          const sky = ctx.createLinearGradient(0, winY, 0, winY + 30);
          sky.addColorStop(0, '#1a060a');
          sky.addColorStop(1, '#a02a0c');
          ctx.fillStyle = sky;
          ctx.fillRect(winX, winY, winW, 30);
          // Volcano with glowing crater
          ctx.fillStyle = '#3a0e14';
          ctx.beginPath();
          ctx.moveTo(winX + 8, winY + 30);
          ctx.lineTo(cx - 6, winY + 8);
          ctx.lineTo(cx + 6, winY + 8);
          ctx.lineTo(winX + winW - 8, winY + 30);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = blinkOn(tick, 16, 8) ? '#ffc838' : '#ff8c18';
          ctx.fillRect(cx - 6, winY + 7, 12, 2);
          ctx.fillStyle = '#ff5010';
          ctx.fillRect(cx - 2, winY + 9, 2, 12);
          // Steel walkway + hazard stripe
          ctx.fillStyle = '#8c92a4';
          ctx.fillRect(winX, winY + 30, winW, 3);
          for (let hx = winX; hx < winX + winW; hx += 8) {
            ctx.fillStyle = '#f0b818';
            ctx.fillRect(hx, winY + 33, 4, 3);
            ctx.fillStyle = '#1c1a1e';
            ctx.fillRect(hx + 4, winY + 33, 4, 3);
          }
          ctx.fillStyle = '#2c1a1e';
          ctx.fillRect(winX, winY + 36, winW, 6);
          ctx.fillStyle = '#ff7a14';
          ctx.fillRect(winX, winY + 42, winW, 12);
          ctx.fillStyle = '#ffd860';
          ctx.fillRect(winX + ((tick >> 2) % 20), winY + 44, 6, 1);
          ctx.fillRect(winX + 30 + ((tick >> 3) % 16), winY + 48, 5, 1);
        } else if (state.zonePick === 'foundry2') {
          this.drawLavaShaftPreview(ctx, winX, winY, winW, winH, tick);
        } else if (state.zonePick === 'ruins2') {
          ctx.fillStyle = '#0e3268';
          ctx.fillRect(winX, winY, winW, 24);
          ctx.fillStyle = '#247898';
          ctx.fillRect(winX + 6, winY + 6, 10, 18);
          ctx.fillRect(winX + winW - 16, winY + 4, 10, 20);
          ctx.fillStyle = '#ffd858';
          ctx.fillRect(winX, winY + 24, winW, 5);
          ctx.fillStyle = '#20989c';
          ctx.fillRect(winX, winY + 29, winW, 11);
          ctx.fillStyle = '#18a8d8';
          ctx.fillRect(winX, winY + 40, winW, 14);
        } else {
          ctx.fillStyle = '#180c42';
          ctx.fillRect(winX, winY, winW, 24);
          ctx.fillStyle = '#502890';
          ctx.fillRect(winX + 6, winY + 6, 10, 18);
          ctx.fillRect(winX + winW - 16, winY + 4, 10, 20);
          ctx.fillStyle = '#e8b840';
          ctx.fillRect(winX, winY + 24, winW, 5);
          ctx.fillStyle = '#207880';
          ctx.fillRect(winX, winY + 29, winW, 11);
          ctx.fillStyle = '#1460a8';
          ctx.fillRect(winX, winY + 40, winW, 14);
        }
      } else if (i === 3) {
        ctx.fillStyle = '#0c2838';
        ctx.fillRect(winX, winY, winW, winH);
        ctx.strokeStyle = 'rgba(56, 224, 160, 0.28)';
        for (let gx = winX + 10; gx < winX + winW; gx += 10) {
          ctx.beginPath();
          ctx.moveTo(gx, winY);
          ctx.lineTo(gx, winY + winH);
          ctx.stroke();
        }
        for (let gy = winY + 10; gy < winY + winH; gy += 10) {
          ctx.beginPath();
          ctx.moveTo(winX, gy);
          ctx.lineTo(winX + winW, gy);
          ctx.stroke();
        }
        if (state.customSubMode === 'editor' || !state.hasCustomLevel) {
          ctx.strokeStyle = '#ffd820';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, winY + 27, 13, 0, Math.PI * 2);
          ctx.stroke();
          this.atlas.draw(ctx, 'spr_ring', Math.floor(tick / 8) % 4, cx, winY + 27);
        }
      } else {
        ctx.fillStyle = '#181030';
        ctx.fillRect(winX, winY, winW, winH);
        ctx.strokeStyle = '#d888ff';
        ctx.lineWidth = 2;
        ctx.strokeRect(winX + 11, winY + 10, winW - 22, 32);
        ctx.fillStyle = '#48a8ff';
        for (let sy = winY + 14; sy < winY + 38; sy += 4) {
          ctx.fillRect(winX + 15, sy, winW - 30, 2);
        }
      }
      ctx.strokeStyle = '#6898e8';
      ctx.lineWidth = 1;
      ctx.strokeRect(winX, winY, winW, winH);

      if (sl.isStage) {
        const py = winY + 34;
        if (state.heroChoice === 'sonic_tails') {
          this.atlas.draw(ctx, 'spr_tails_tail_idle', Math.floor(tick / 6) % 5, cx - 10, py + 3);
          this.atlas.draw(ctx, 'spr_tails_idle', Math.floor(tick / 6) % 31, cx - 10, py + 3);
          this.atlas.draw(ctx, 'spr_sonic_idle', 0, cx + 8, py - 1);
        } else if (state.heroChoice === 'tails') {
          this.atlas.draw(ctx, 'spr_tails_tail_idle', Math.floor(tick / 6) % 5, cx, py + 3);
          this.atlas.draw(ctx, 'spr_tails_idle', Math.floor(tick / 6) % 31, cx, py + 3);
        } else if (state.heroChoice === 'knuckles') {
          this.atlas.draw(ctx, 'spr_knuckles_idle', 0, cx, py - 1);
        } else {
          this.atlas.draw(ctx, 'spr_sonic_idle', 0, cx, py - 1);
        }
      }

      if (sl.isStage || sl.isAllStages) {
        const iconY = y + 100;
        const spinF = active ? Math.floor(tick / 8) % 3 : 0;
        if (state.heroChoice === 'sonic_tails') {
          this.atlas.draw(ctx, 'spr_gui_save_sonic', spinF, x + 13, iconY);
          this.atlas.draw(ctx, 'spr_gui_save_tails', spinF, x + 25, iconY);
          this.atlas.drawSmallText(ctx, heroLabel, x + 53, iconY - 4, active ? '#ffd820' : '#c0d8ff', 'center');
        } else {
          const saveIconSpr =
            state.heroChoice === 'tails'
              ? 'spr_gui_save_tails'
              : state.heroChoice === 'knuckles'
                ? 'spr_gui_save_knuckles'
                : 'spr_gui_save_sonic';
          this.atlas.draw(ctx, saveIconSpr, spinF, x + 16, iconY);
          this.atlas.drawSmallText(ctx, heroLabel, x + 48, iconY - 4, active ? '#ffd820' : '#c0d8ff', 'center');
        }

        if (active) {
          const hint =
            i === 2
              ? 'TAB ZONA'
              : i === 1
                ? 'TAB: RUSH'
                : hasSave
                  ? isContinue
                    ? 'TAB: NEW'
                    : 'TAB: CONT'
                  : 'UP/DN EROE';
          this.atlas.drawSmallText(ctx, hint, cx, y + 111, '#68e8ff', 'center');
        }

        if (sl.isAllStages) {
          if (isBossRush) {
            if (state.bestBossRushFrames) {
              const s = Math.floor(state.bestBossRushFrames / 60);
              const tStr = `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
              this.atlas.drawSmallText(ctx, 'BEST TIME', cx, y + 125, '#ffd820', 'center');
              this.atlas.drawSmallText(ctx, tStr, cx, y + 137, '#90f8a0', 'center');
            } else {
              this.atlas.drawSmallText(ctx, '8 BOSSES', cx, y + 125, '#ff8890', 'center');
              this.atlas.drawSmallText(ctx, 'TIMED RUN', cx, y + 137, '#ffd820', 'center');
            }
          } else {
            this.atlas.drawSmallText(ctx, '16 STAGES', cx, y + 125, '#ffd820', 'center');
            this.atlas.drawSmallText(ctx, 'BOSS+SUPER', cx, y + 137, '#90f8a0', 'center');
          }
        } else if (i === 0 && isContinue && state.campaignSave) {
          this.atlas.drawSmallText(ctx, `SC ${state.campaignSave.score}`, cx, y + 125, '#90f8a0', 'center');
          this.atlas.drawSmallText(ctx, `LIVES ${state.campaignSave.lives}`, cx, y + 137, '#c8e0ff', 'center');
        } else if (sl.record) {
          const secs = Math.floor(sl.record.bestTimeFrames / 60);
          const mm = Math.floor(secs / 60);
          const ss = (secs % 60).toString().padStart(2, '0');
          this.atlas.drawSmallText(ctx, `${sl.record.legacy ? 'OLD' : 'HI'} ${sl.record.bestScore}`, cx, y + 125, '#90f8a0', 'center');
          this.atlas.drawSmallText(ctx, `${mm}:${ss}`, cx, y + 137, '#c8e0ff', 'center');
        } else {
          this.atlas.drawSmallText(ctx, 'NEW RUN', cx, y + 131, '#7090c8', 'center');
        }
      } else if (i === 3) {
        this.atlas.drawSmallText(ctx, 'STUDIO', cx, y + 98, '#78ffb8', 'center');
        this.atlas.drawSmallText(ctx, state.hasCustomLevel ? 'UP/DN PLAY' : 'BUILD MAP', cx, y + 114, '#c8e4ff', 'center');
        this.atlas.drawSmallText(ctx, 'F2 IN GAME', cx, y + 132, '#ffd820', 'center');
      } else {
        this.atlas.drawSmallText(ctx, 'OPTIONS', cx, y + 98, '#e8b0ff', 'center');
        this.atlas.drawSmallText(ctx, 'PEEL-OUT', cx, y + 114, '#c8e4ff', 'center');
        this.atlas.drawSmallText(ctx, 'CRT+AUDIO', cx, y + 132, '#c8e4ff', 'center');
      }
    }

    ctx.fillStyle = '#041038';
    ctx.fillRect(0, SCREEN_HEIGHT - 30, SCREEN_WIDTH, 30);
    ctx.fillStyle = '#3870d8';
    ctx.fillRect(0, SCREEN_HEIGHT - 30, SCREEN_WIDTH, 2);

    const abilityDesc =
      state.heroChoice === 'sonic_tails'
        ? 'SONIC & TAILS: CO-OP CARRY + PEEL-OUT + SUPER FLIGHT'
        : state.heroChoice === 'tails'
          ? 'TAILS: HELICOPTER FLIGHT (8S) + TAIL ATTACK'
          : state.heroChoice === 'knuckles'
            ? 'KNUCKLES: GLIDE + WALL CLIMB + WALL SMASH'
            : 'SONIC: PEEL-OUT + DROP DASH + INSTA-SHIELD + SUPER';

    this.atlas.drawSmallText(ctx, abilityDesc, Math.floor(SCREEN_WIDTH / 2), SCREEN_HEIGHT - 24, '#ffd820', 'center');
    this.atlas.drawSmallText(
      ctx,
      '< > SLOT * UP/DN EROE/ACT * TAB MODO * ENTER START',
      Math.floor(SCREEN_WIDTH / 2),
      SCREEN_HEIGHT - 12,
      '#a8c8f8',
      'center'
    );
  }

  /**
   * Classic 16-bit Genesis Options Screen (Audio, Drop Dash, Time Attack Ghost, CRT, 4:3, Debug)
   */
  /** Sfondo a scacchi che scorre e intestazione dei menu (Opzioni, Sound Check). */
  private drawMenuBackdrop(ctx: CanvasRenderingContext2D, tick: number, title: string, scale: number): void {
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
    this.world.drawGenesisLargeText(ctx, title, Math.floor(SCREEN_WIDTH / 2), 16, scale);
  }

  /** TASTI: rimappare i comandi della tastiera. */
  renderControls(ctx: CanvasRenderingContext2D, tick: number, state: ControlsState, bindings: KeyBindings, player2: Player2Keys): void {
    this.drawMenuBackdrop(ctx, tick, 'TASTI', 0.85);
    drawControls(ctx, this.atlas, tick, state, bindings, player2);
  }

  /** Sound Check: elenco di musiche ed effetti da ascoltare uno per uno. */
  renderSoundCheck(ctx: CanvasRenderingContext2D, tick: number, view: SoundCheckView): void {
    this.drawMenuBackdrop(ctx, tick, 'SOUND CHECK', 0.8);
    drawSoundCheck(ctx, this.atlas, tick, view);
  }

  renderOptionsScreen(ctx: CanvasRenderingContext2D, tick: number, opts: OptionsScreenState): void {
    this.drawMenuBackdrop(ctx, tick, 'OPTIONS', 0.85);
    const cx = Math.floor(SCREEN_WIDTH / 2);

    ctx.fillStyle = 'rgba(6, 14, 42, 0.92)';
    ctx.fillRect(46, 40, SCREEN_WIDTH - 92, 174);
    ctx.strokeStyle = '#ffd820';
    ctx.lineWidth = 2;
    ctx.strokeRect(46, 40, SCREEN_WIDTH - 92, 174);

    const onOff = (on: boolean) => (on ? '< ON >' : '< OFF >');
    const byRow: Record<OptionsRow, { label: string; value: string; bar?: number }> = {
      music: { label: 'MUSIC VOLUME', value: `${Math.round(opts.musicVolume * 100)}%`, bar: opts.musicVolume },
      sfx: { label: 'SFX VOLUME', value: `${Math.round(opts.sfxVolume * 100)}%`, bar: opts.sfxVolume },
      dropDash: { label: 'MANIA DROP DASH', value: onOff(opts.dropDash) },
      peelOut: { label: 'MANIA PEEL-OUT', value: onOff(opts.peelOut) },
      coyote: { label: 'COYOTE TIME', value: onOff(opts.coyote) },
      jumpBuffer: { label: 'BUFFER DEL SALTO', value: onOff(opts.jumpBuffer) },
      ghost: { label: 'TIME ATTACK GHOST', value: onOff(opts.timeAttackGhost) },
      crt: { label: 'CRT SCANLINES', value: onOff(opts.crtScanlines) },
      aspect: { label: 'ASPECT RATIO', value: opts.aspect43 ? '< 4:3 GENESIS >' : '< 16:9 WIDE >' },
      debug: { label: 'DEBUG SPG HUD', value: onOff(opts.debugMode) },
      reduceFlash: { label: 'RIDUCI LAMPI E SCOSSONI', value: onOff(opts.reduceFlashes) },
      controls: { label: 'TASTI', value: '>' },
      soundCheck: { label: 'SOUND CHECK', value: '>' },
      back: { label: 'BACK TO SELECT', value: '' },
    };
    const rows = OPTIONS_ROWS.map((r) => byRow[r]);

    const ringFrame = Math.floor(tick / 6) % 4;
    rows.forEach((row, i) => {
      const y = 54 + i * OPTIONS_ROW_STEP;
      const active = i === opts.selectedIndex;
      if (active) {
        ctx.fillStyle = 'rgba(40, 100, 230, 0.35)';
        ctx.fillRect(52, y - 8, SCREEN_WIDTH - 104, OPTIONS_ROW_STEP);
        this.atlas.draw(ctx, 'spr_ring', ringFrame, 64, y - 3);
      }

      this.atlas.drawSmallText(ctx, row.label, 80, y - 6, active ? '#ffd820' : '#d0e2ff', 'left');

      if (row.bar !== undefined) {
        const barX = OPTIONS_VOLUME_BAR.x;
        const blocks = 10;
        const filled = Math.round(row.bar * blocks);
        for (let b = 0; b < blocks; b++) {
          ctx.fillStyle = b < filled ? (active ? '#ffd820' : '#40d0ff') : '#243458';
          ctx.fillRect(barX + b * 9, y - 7, 7, 8);
        }
        this.atlas.drawSmallText(ctx, row.value, barX + 96, y - 6, '#ffffff', 'left');
      } else if (row.value) {
        this.atlas.drawSmallText(ctx, row.value, SCREEN_WIDTH - 60, y - 6, active ? '#80ff98' : '#a8c8f8', 'right');
      }
    });

    this.atlas.drawSmallText(ctx, 'UP/DN VOCE * < > REGOLA * ENTER/ESC BACK', cx, 222, '#a8c8f8', 'center');
    this.atlas.drawSmallText(ctx, 'TOCCO: SCEGLI E USI * VOLUME: TOCCA I LATI DELLA BARRA', cx, 231, '#7890c0', 'center');
  }

  /**
   * Sonic 2-style LEVEL SELECT: every built-in Act (from the STAGES registry), Special & Bonus Stage,
   * plus run options (hero, start at the boss arena, Super Sonic test).
   */
  renderLevelSelect(ctx: CanvasRenderingContext2D, tick: number, state: LevelSelectState): void {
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

    // Header + Chaos Emerald shelf
    ctx.fillStyle = '#041038';
    ctx.fillRect(0, 0, SCREEN_WIDTH, 32);
    ctx.fillStyle = '#ffd820';
    ctx.fillRect(0, 30, SCREEN_WIDTH, 2);
    this.world.drawGenesisLargeText(ctx, 'LEVEL SELECT', 132, 16, 0.78);
    const shownEmeralds = state.superTest ? 7 : state.emeralds;
    for (let e = 0; e < 7; e++) {
      const ex = 276 + e * 20;
      if (e < shownEmeralds) {
        this.atlas.draw(ctx, 'spr_gui_emerald', e, ex, 15);
      } else {
        ctx.fillStyle = '#182858';
        ctx.fillRect(ex - 4, 10, 8, 10);
        ctx.strokeStyle = '#304888';
        ctx.lineWidth = 1;
        ctx.strokeRect(ex - 4, 10, 8, 10);
      }
    }

    // Left panel: stage list + run options
    const listX = 10;
    const listW = 258;
    ctx.fillStyle = 'rgba(6, 14, 42, 0.92)';
    ctx.fillRect(listX, 38, listW, 178);
    ctx.strokeStyle = '#ffd820';
    ctx.lineWidth = 2;
    ctx.strokeRect(listX, 38, listW, 178);

    const ringFrame = Math.floor(tick / 6) % 4;
    let prevZone = '';
    const listScroll = fitLevelSelectScroll(state.index, state.scroll);
    if (Math.floor(tick / 14) % 2 === 0) {
      ctx.fillStyle = '#ffd820';
      ctx.font = 'bold 8px "Courier New", monospace';
      ctx.textAlign = 'right';
      if (listScroll > 0) ctx.fillText('▲', listX + listW - 8, 48);
      if (listScroll + LEVEL_SELECT_VISIBLE < LEVEL_SELECT_FIRST_OPTION) {
        ctx.fillText('▼', listX + listW - 8, 52 + (LEVEL_SELECT_VISIBLE - 1) * LEVEL_SELECT_STEP + 8);
      }
      ctx.textAlign = 'left';
    }
    LEVEL_SELECT_ROWS.forEach((row, i) => {
      const yy = levelSelectRowY(i, listScroll);
      if (yy === null) return;
      const y = yy;
      const active = i === state.index;
      if (row.kind === 'hero') {
        ctx.fillStyle = '#3858a8';
        ctx.fillRect(listX + 10, y - 12, listW - 20, 1);
      }
      if (active) {
        ctx.fillStyle = 'rgba(40, 100, 230, 0.4)';
        ctx.fillRect(listX + 6, y - 9, listW - 12, 13);
        this.atlas.draw(ctx, 'spr_ring', ringFrame, listX + 16, y - 3);
      }
      const labelX = listX + 26;
      if (row.kind === 'stage') {
        const st = row.stage;
        if (st.zone !== prevZone || active) {
          this.atlas.drawSmallText(ctx, st.zone, labelX, y - 6, active ? '#ffd820' : '#d0e2ff', 'left');
        }
        prevZone = st.zone;
        this.atlas.drawSmallText(ctx, `ACT ${st.act}`, listX + 172, y - 6, active ? '#ffffff' : '#a8c8f8', 'left');
        const rec = state.records[st.id];
        if (rec && !rec.legacy) {
          this.atlas.drawSmallText(ctx, '*', listX + 224, y - 6, '#90f8a0', 'left');
        }
        return;
      }
      prevZone = '';
      const label =
        row.kind === 'special'
          ? 'SPECIAL STAGE'
          : row.kind === 'bonus'
            ? 'BONUS STAGE'
            : row.kind === 'hero'
              ? 'HERO'
              : row.kind === 'start'
                ? 'START'
                : 'SUPER TEST';
      this.atlas.drawSmallText(
        ctx,
        label,
        labelX,
        y - 6,
        active ? '#ffd820' : row.kind === 'special' || row.kind === 'bonus' ? '#d0e2ff' : '#b8c8e8',
        'left'
      );
      let value = '';
      if (row.kind === 'hero') value = HERO_LABELS[state.heroChoice];
      else if (row.kind === 'start') value = state.startAtBoss ? 'BOSS ARENA' : 'ACT START';
      else if (row.kind === 'super') value = state.superTest ? 'ON' : 'OFF';
      if (value) {
        this.atlas.drawSmallText(
          ctx,
          `<${value}>`,
          listX + listW - 10,
          y - 6,
          active ? '#80ff98' : row.kind === 'super' && state.superTest ? '#ffe848' : '#a8c8f8',
          'right'
        );
      }
    });

    // Right panel: preview + details of the highlighted row
    const px = 276;
    const pw = SCREEN_WIDTH - px - 10;
    ctx.fillStyle = 'rgba(6, 14, 42, 0.92)';
    ctx.fillRect(px, 38, pw, 178);
    ctx.strokeStyle = '#3870d8';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, 38, pw, 178);

    const row = LEVEL_SELECT_ROWS[state.index] ?? LEVEL_SELECT_ROWS[0];
    const winX = px + 8;
    const winY = 46;
    const winW = pw - 16;
    const winH = 56;
    this.drawLevelSelectPreview(ctx, row.kind === 'stage' ? row.stage : null, row.kind, winX, winY, winW, winH, tick);
    ctx.strokeStyle = '#6898e8';
    ctx.lineWidth = 1;
    ctx.strokeRect(winX, winY, winW, winH);

    const lines: Array<{ text: string; color: string }> = [];
    if (row.kind === 'stage') {
      const st = row.stage;
      lines.push({ text: `ZONE ${st.zoneNumber} ACT ${st.act}`, color: '#ffffff' });
      lines.push({ text: 'BOSS:', color: '#ff8090' });
      lines.push({ text: st.boss.slice(0, 17), color: '#ffc0c8' });
      const rec = state.records[st.id];
      if (rec) {
        const secs = Math.floor(rec.bestTimeFrames / 60);
        lines.push({ text: `${rec.legacy ? 'OLD' : 'HI'} ${rec.bestScore} ${Math.floor(secs / 60)}:${(secs % 60).toString().padStart(2, '0')}`, color: '#90f8a0' });
      } else {
        lines.push({ text: 'NO RECORD YET', color: '#7090c8' });
      }
      lines.push({ text: state.startAtBoss ? 'START: BOSS' : 'START: ACT 1', color: '#68e8ff' });
    } else if (row.kind === 'special') {
      lines.push({ text: 'EMERALD RUSH', color: '#ffffff' });
      lines.push({ text: '7 UNIQUE STAGES', color: '#c8e0ff' });
      lines.push({ text: 'WIN = EMERALD!', color: '#90f8a0' });
      lines.push({ text: `EMERALDS: ${state.emeralds}/7`, color: '#ffd820' });
    } else if (row.kind === 'bonus') {
      lines.push({ text: 'PINBALL BONUS', color: '#ffffff' });
      lines.push({ text: 'JUMP ON PAD =', color: '#68e8ff' });
      lines.push({ text: 'SUPER LAUNCH!', color: '#ffe848' });
      lines.push({ text: 'RINGS + SHIELD', color: '#90f8a0' });
    } else if (row.kind === 'hero') {
      lines.push({ text: '< > PICK HERO', color: '#ffffff' });
      lines.push({ text: 'SUPER FLIGHT:', color: '#ffe848' });
      lines.push({ text: 'SONIC OR S&T', color: '#c8e0ff' });
    } else if (row.kind === 'start') {
      lines.push({ text: 'BOSS ARENA:', color: '#ffffff' });
      lines.push({ text: 'SPAWN IN FRONT', color: '#c8e0ff' });
      lines.push({ text: 'OF ACT BOSS!', color: '#c8e0ff' });
    } else {
      lines.push({ text: '7 EMERALDS +50R', color: '#ffffff' });
      lines.push({ text: 'AIR JUMP =', color: '#ffe848' });
      lines.push({ text: 'SUPER SONIC!', color: '#ffe848' });
      lines.push({ text: 'AIR JUMP AGAIN', color: '#68e8ff' });
      lines.push({ text: '= FREE FLIGHT!', color: '#68e8ff' });
    }
    lines.forEach((ln, i) => {
      this.atlas.drawSmallText(ctx, ln.text, px + 8, 112 + i * 13, ln.color, 'left');
    });

    this.atlas.drawSmallText(
      ctx,
      'UP/DN PICK * < > OPT * ENTER PLAY * B BOSS RUSH * ESC',
      Math.floor(SCREEN_WIDTH / 2),
      222,
      '#a8c8f8',
      'center'
    );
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

  private drawLevelSelectPreview(
    ctx: CanvasRenderingContext2D,
    stage: StageInfo | null,
    kind: string,
    x: number,
    y: number,
    w: number,
    h: number,
    tick: number
  ): void {
    const cx = x + Math.floor(w / 2);
    if (!stage) {
      if (kind === 'special') {
        ctx.fillStyle = '#101860';
        ctx.fillRect(x, y, w, h);
        for (let r = 0; r < 5; r++) {
          const ry = y + 22 + r * 7;
          const half = 10 + r * 12;
          ctx.fillStyle = r % 2 === 0 ? '#3068f0' : '#f0f0f8';
          ctx.fillRect(cx - half, ry, half * 2, 7);
        }
        this.atlas.draw(ctx, 'spr_gui_emerald', Math.floor(tick / 20) % 7, cx, y + 12);
      } else if (kind === 'bonus') {
        ctx.fillStyle = '#281040';
        ctx.fillRect(x, y, w, h);
        for (let i = 0; i < 5; i++) {
          this.atlas.draw(ctx, 'spr_bumper', 0, x + 14 + i * 24, y + 16 + (i % 2) * 22);
        }
      } else {
        ctx.fillStyle = '#0c2838';
        ctx.fillRect(x, y, w, h);
        ctx.font = 'bold 9px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#68e8ff';
        ctx.fillText('OPZIONI PROVA', cx, y + h / 2 + 3);
        ctx.textAlign = 'left';
      }
      return;
    }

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
    this.atlas.draw(ctx, 'spr_sonic_idle', 0, cx, y + 22);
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
      this.atlas.drawSmallText(ctx, 'PRESS ENTER FOR DATA SELECT', cx, 211, '#ffd820', 'center');
    }
  }
}
