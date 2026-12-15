import { SonicAnimName } from '../engine/animator';
import {
  PHYS,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  TILE_SIZE,
  byteAngleToRad,
} from '../engine/constants';
import { Camera } from '../engine/camera';
import { CharacterId, Player } from '../engine/player';
import { TerrainMap } from '../engine/terrain';
import { TILE, TileDef } from '../engine/tiles';
import { BiomeId } from '../game/biome';
import { GhostSample } from '../game/ghost';
import { LevelData } from '../game/levelEmeraldCoast';
import { BuiltInStageId, LEVEL_SELECT_ROWS, StageInfo, stageInfo } from '../game/stages';
import {
  BossObj,
  FLAME_JET_WARNING_FRAMES,
  INFERNO_FLAME_OFFSET_Y,
  INFERNO_FLAME_REACH,
  LevelObjects,
  MonitorKind,
  Particle,
  VULCAN_HEAD_BOTTOM,
  VULCAN_HEAD_TOP,
  VULCAN_HEAD_W,
  flameJetHeight,
  flameJetPhase,
  neonPlatformState,
  QUICKSAND_PIT_DEPTH,
} from '../game/objects';
import { isZoneBossKind } from '../game/zoneBosses';
import { BiomeStyle, biomeStyle } from './biomeStyle';
import { drawPluginBadniks, drawPluginGimmicks } from './pluginArt';
import { SoundCheckView, drawSoundCheck } from './soundCheckArt';
import { drawZoneBoss } from './zoneBossArt';
import {
  drawBiomeBumper,
  drawGravityZone,
  drawIceSheet,
  drawLaserGate,
  drawNeonPlatform,
  drawQuicksand,
  drawSkinProjectile,
  drawVine,
  drawZoneScenery,
  isZoneScenery,
} from './zoneObjectsArt';
import { ZONE_BIOMES, ZoneBiome } from './zoneArt';
import { drawZoneBackdrop, drawZoneThumb } from './zoneBackdrop';

const isZoneBiome = (b: BiomeId | undefined): b is ZoneBiome => (ZONE_BIOMES as readonly string[]).includes(b ?? '');
import { SpriteAtlas } from './pixelAtlas';
import { accessibility, blinkOn, hitFlashOn, strobeOn } from '../game/accessibility';
import { KeyBindings } from '../game/accessibility';
import { ControlsState } from '../game/controlsScreen';
import { drawControls } from './controlsArt';

export type HeroChoice = 'sonic_tails' | 'sonic' | 'tails' | 'knuckles';

export function heroChoiceToChar(choice: HeroChoice): CharacterId {
  return choice === 'sonic_tails' ? 'sonic' : choice;
}

const MONITOR_CARD_FRAME: Record<MonitorKind, number> = {
  ring: 2,
  shoes: 3,
  bubble: 5,
  flame: 6,
  lightning: 7,
  invincibility: 8,
};

const EHZ_BG_LAYERS: Array<{ sprite: string; height: number; speed: number; bgFill?: string }> = [
  { sprite: 'spr_bg_ehz_1', height: 80, speed: 0.05, bgFill: '#0000a8' },
  { sprite: 'spr_bg_ehz_2', height: 33, speed: 0.05, bgFill: '#0048e8' },
  { sprite: 'spr_bg_ehz_3', height: 15, speed: 0.10, bgFill: '#0048e8' },
  { sprite: 'spr_bg_ehz_4', height: 16, speed: 0.14 },
  { sprite: 'spr_bg_ehz_5', height: 15, speed: 0.20 },
  { sprite: 'spr_bg_ehz_6', height: 18, speed: 0.28 },
  { sprite: 'spr_bg_ehz_7', height: 45, speed: 0.36 },
  { sprite: 'spr_bg_ehz_8', height: 34, speed: 0.46 },
];

export interface ActClearTallyState {
  timer: number;
  timeBonus: number;
  ringBonus: number;
  totalAdded: number;
  done: boolean;
}

export interface PauseMenuState {
  active: boolean;
  selectedIndex: number;
}

export type PauseMenuItem = 'resume' | 'restart' | 'level_select' | 'editor' | 'music' | 'data_select';
export const PAUSE_MENU_ITEMS: readonly PauseMenuItem[] = ['resume', 'restart', 'level_select', 'editor', 'music', 'data_select'];
const PAUSE_MENU_LABELS: Record<PauseMenuItem, string> = {
  resume: 'RESUME',
  restart: 'RESTART ACT',
  level_select: 'LEVEL SELECT (L)',
  editor: 'LEVEL EDITOR (F2)',
  music: 'MUSIC',
  data_select: 'DATA SELECT',
};

export interface StageRecord {
  bestScore: number;
  bestTimeFrames: number;
}

export interface CampaignSavePreview {
  stageId: BuiltInStageId;
  score: number;
  lives: number;
}

export interface BossRushHudInfo {
  index: number;
  total: number;
  frames: number;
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

/**
 * Native 424x240 16-bit Mega Drive Pixel Art Renderer
 */
export class PixelRenderer {
  /** Cache per oggetto TileDef (WeakMap): due livelli con tile custom diverse allo stesso id non si sovrappongono mai. */
  private tileCache = new WeakMap<TileDef, Map<string, HTMLCanvasElement>>();
  /** Raw RGBA pixels of each biome's 128x128 ground texture, read once when the texture is ready. */
  private texPixels = new Map<string, Uint8ClampedArray>();

  constructor(private atlas: SpriteAtlas) {}

  private ensureTexPixels(spriteName: string): Uint8ClampedArray | null {
    const cached = this.texPixels.get(spriteName);
    if (cached) return cached;
    const spr = this.atlas.get(spriteName);
    if (!spr) return null;
    const tmp = document.createElement('canvas');
    tmp.width = 128;
    tmp.height = 128;
    const tctx = tmp.getContext('2d')!;
    tctx.drawImage(spr.img, 0, 0);
    const data = tctx.getImageData(0, 0, 128, 128).data;
    this.texPixels.set(spriteName, data);
    this.tileCache = new WeakMap();
    return data;
  }

  private getTileCanvas(
    def: TileDef,
    tx: number,
    ty: number,
    dim = false,
    biome: BiomeId = 'emerald'
  ): HTMLCanvasElement {
    const style = biomeStyle(biome);
    const src = this.ensureTexPixels(style.stoneTex);
    const hasTex = src !== null;
    const ox = tx & 7;
    const oy = ty & 7;
    const key = `${biome}_${ox}_${oy}_${dim ? 1 : 0}_${hasTex ? 1 : 0}`;
    let perDef = this.tileCache.get(def);
    const existing = perDef?.get(key);
    if (existing) return existing;
    if (!perDef) {
      perDef = new Map();
      this.tileCache.set(def, perDef);
    }

    const c = document.createElement('canvas');
    c.width = TILE_SIZE;
    c.height = TILE_SIZE;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    if (def.kind === 'empty') {
      perDef.set(key, c);
      return c;
    }

    const imgData = ctx.createImageData(TILE_SIZE, TILE_SIZE);
    const out = imgData.data;

    for (let y = 0; y < TILE_SIZE; y++) {
      const wy = (oy * TILE_SIZE + y) & 127;
      for (let x = 0; x < TILE_SIZE; x++) {
        if (!def.mask[y * TILE_SIZE + x]) continue;

        const wx = (ox * TILE_SIZE + x) & 127;
        const dstI = (y * TILE_SIZE + x) * 4;

        let r: number;
        let g: number;
        let b: number;

        if (src) {
          const srcI = (wy * 128 + wx) * 4;
          r = src[srcI];
          g = src[srcI + 1];
          b = src[srcI + 2];
          if (dim) {
            r = Math.floor(r * 0.52);
            g = Math.floor(g * 0.5);
            b = Math.floor(b * 0.54);
          }
        } else {
          const isLight = (((x >> 3) + (y >> 3)) & 1) === 0;
          const [cr, cg, cb] = style.fallback[isLight ? 0 : 1];
          r = dim ? Math.floor(cr * 0.5) : cr;
          g = dim ? Math.floor(cg * 0.5) : cg;
          b = dim ? Math.floor(cb * 0.52) : cb;
        }

        if (def.visual === 'loop_curve' && !def.hasGrassTop) {
          const isEdge =
            y === 0 ||
            y === 15 ||
            x === 0 ||
            x === 15 ||
            !def.mask[Math.max(0, y - 1) * 16 + x] ||
            !def.mask[Math.min(15, y + 1) * 16 + x] ||
            !def.mask[y * 16 + Math.max(0, x - 1)] ||
            !def.mask[y * 16 + Math.min(15, x + 1)];
          if (isEdge) {
            const [er, eg, eb] = style.loopEdge;
            r = dim ? Math.floor(er * 0.6) : er;
            g = dim ? Math.floor(eg * 0.55) : eg;
            b = dim ? Math.floor(eb * 0.5) : eb;
          }
        }

        out[dstI] = r;
        out[dstI + 1] = g;
        out[dstI + 2] = b;
        out[dstI + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    perDef.set(key, c);
    return c;
  }

  /** Authentic Mega Drive 3-bit stepped black/white fade overlay */
  renderFadeOverlay(ctx: CanvasRenderingContext2D, alpha: number, color: 'black' | 'white' = 'black'): void {
    if (alpha <= 0.01) return;
    const stepped = Math.min(1, Math.max(0, Math.round(alpha * 7) / 7));
    if (accessibility.reduceFlashes) color = 'black';
    ctx.fillStyle = color === 'white' ? `rgba(255, 255, 255, ${stepped})` : `rgba(0, 0, 0, ${stepped})`;
    ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
  }

  /**
   * Authentic 16-bit Pixel-Art Sonic 3 / Sonic Mania Cinematic Boot Intro + Title Screen!
   * - Phase 1 (frames 0..52): Sleek Sega/Mania metallic-sheen "16-BIT SPG ENGINE" splash + white flash!
   * - Phase 2 (frames 52+): Live scrolling Emerald Coast vista with swaying Palm Trees, winged golden emblem,
   *   Sonic & Tails rhythm finger-wag & blinking PRESS START!
   */
  renderTitleScreen(
    ctx: CanvasRenderingContext2D,
    tick: number,
    introTimer: number,
    heroChoice: HeroChoice,
    audioSuspended = false
  ): void {
    ctx.imageSmoothingEnabled = false;
    const cx = Math.floor(SCREEN_WIDTH / 2);

    // Phase 1: Authentic Genesis / Mania Cinematic Splash Intro (frames 0..52)
    if (introTimer < 52) {
      const grad = ctx.createLinearGradient(0, 0, 0, SCREEN_HEIGHT);
      grad.addColorStop(0, '#04081c');
      grad.addColorStop(0.5, '#0a1c52');
      grad.addColorStop(1, '#04081c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

      // Subtle diagonal speed-lines
      ctx.fillStyle = 'rgba(56, 168, 255, 0.14)';
      const stripeShift = (introTimer * 8) % 48;
      for (let sx = -48 + stripeShift; sx < SCREEN_WIDTH + 48; sx += 48) {
        ctx.fillRect(sx, 0, 2, SCREEN_HEIGHT);
      }

      // Blue Genesis ribbon bar behind main title
      const barW = Math.min(SCREEN_WIDTH, introTimer * 18);
      ctx.fillStyle = '#0c2878';
      ctx.fillRect(Math.floor(cx - barW / 2), 86, barW, 64);
      ctx.fillStyle = '#ffd820';
      ctx.fillRect(Math.floor(cx - barW / 2), 86, barW, 2);
      ctx.fillRect(Math.floor(cx - barW / 2), 148, barW, 2);

      // Main 16-bit Genesis text + animated metallic sheen sweep!
      if (introTimer >= 6) {
        this.drawGenesisLargeText(ctx, 'SPG ENGINE', cx, 108, 1.05);
        ctx.font = 'bold 9px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#88dcff';
        ctx.fillText('16-BIT SONIC 3 & MANIA EDITION', cx, 134);
        ctx.textAlign = 'left';

        // Metallic light glint sweeping left-to-right across the logo
        const sheenX = Math.floor(-60 + ((introTimer - 6) / 34) * (SCREEN_WIDTH + 120));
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
      const ringA = introTimer * 0.22;
      this.atlas.draw(
        ctx,
        'spr_ring',
        Math.floor(introTimer / 3) % 4,
        Math.round(cx + Math.cos(ringA) * 124),
        Math.round(118 + Math.sin(ringA) * 26)
      );

      // Fade in (frames 0..8) and dramatic white flash into Title Screen (frames 44..52)
      if (introTimer < 8) {
        this.renderFadeOverlay(ctx, 1 - introTimer / 8, 'black');
      } else if (introTimer >= 44) {
        this.renderFadeOverlay(ctx, (introTimer - 44) / 8, 'white');
      }
      return;
    }

    const postIntro = introTimer - 52;
    this.renderParallaxBackground(ctx, tick * 1.4, 24, tick, 'morning', 'emerald');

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
    const bustSprite =
      heroChoice === 'sonic_tails'
        ? 'spr_title_bust_sonic_tails'
        : heroChoice === 'tails'
          ? 'spr_title_bust_tails'
          : heroChoice === 'knuckles'
            ? 'spr_title_bust_knuckles'
            : 'spr_title_bust_sonic';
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
    this.atlas.draw(ctx, bustSprite, bustFrame, cx, ey + 23 + riseOffset + breatheY);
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
    this.drawGenesisLargeText(ctx, 'EMERALD COAST', cx, ey + 38, 0.82);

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
      this.drawGenesisLargeText(ctx, 'PRESS START', cx, 194, 0.62);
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
      this.renderFadeOverlay(ctx, 1 - postIntro / 16, 'white');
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
    this.drawGenesisLargeText(ctx, 'DATA SELECT', 120, 16, 0.78);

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
          this.atlas.drawSmallText(ctx, `HI ${sl.record.bestScore}`, cx, y + 125, '#90f8a0', 'center');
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
    this.drawGenesisLargeText(ctx, title, Math.floor(SCREEN_WIDTH / 2), 16, scale);
  }

  /** TASTI: rimappare i comandi della tastiera. */
  renderControls(ctx: CanvasRenderingContext2D, tick: number, state: ControlsState, bindings: KeyBindings): void {
    this.drawMenuBackdrop(ctx, tick, 'TASTI', 0.85);
    drawControls(ctx, this.atlas, tick, state, bindings);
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
    this.drawGenesisLargeText(ctx, 'LEVEL SELECT', 132, 16, 0.78);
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
        if (rec) {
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
        lines.push({ text: `HI ${rec.bestScore} ${Math.floor(secs / 60)}:${(secs % 60).toString().padStart(2, '0')}`, color: '#90f8a0' });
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

  /** Renders live 16-bit world inside the Visual Level Editor */
  renderEditorWorld(
    ctx: CanvasRenderingContext2D,
    level: LevelData,
    camX: number,
    camY: number,
    tick: number,
    character: CharacterId
  ): void {
    ctx.imageSmoothingEnabled = false;
    const cx = Math.floor(camX);
    const cy = Math.floor(camY);
    const biome = level.biome ?? 'emerald';
    const theme = level.theme ?? (level.actNumber === 2 ? 'sunset' : 'morning');
    this.renderParallaxBackground(ctx, cx, cy, tick, theme, biome);
    this.renderScenery(ctx, level.objects, cx, cy, tick, biome, level.terrain, level.waterLevelY);
    if (level.objects.lavaLevelY !== null) {
      this.renderLava(ctx, level.objects.lavaLevelY, cx, cy, tick);
    }
    this.renderTerrain(ctx, level.terrain, cx, cy, 0, false, biome);
    this.renderObjects(ctx, level.objects, cx, cy, tick, character, biome);
    drawPluginGimmicks(ctx, level.objects, cx, cy, tick, 'front');
    if (level.waterLevelY !== undefined) {
      this.renderWater(ctx, level.waterLevelY, cx, cy, tick, theme, biome);
    }
  }

  /** Schermata d'appoggio per la vista rimpicciolita dell'editor. */
  private zoomCanvas: HTMLCanvasElement | null = null;

  /**
   * Vista dell'editor rimpicciolita (50% o 25%, Milestone 8, punto 9): il cielo una volta sola, poi il mondo a pezzi
   * grandi una schermata (con gli stessi tagli fuori schermo del gioco), ciascuno ridotto al suo posto.
   */
  renderEditorWorldZoomed(
    ctx: CanvasRenderingContext2D,
    level: LevelData,
    camX: number,
    camY: number,
    tick: number,
    character: CharacterId,
    zoom: number
  ): void {
    if (zoom >= 1) {
      this.renderEditorWorld(ctx, level, camX, camY, tick, character);
      return;
    }
    const cx = Math.floor(camX);
    const cy = Math.floor(camY);
    const biome = level.biome ?? 'emerald';
    const theme = level.theme ?? (level.actNumber === 2 ? 'sunset' : 'morning');
    ctx.imageSmoothingEnabled = false;
    this.renderParallaxBackground(ctx, cx, cy, tick, theme, biome);
    if (!this.zoomCanvas) {
      this.zoomCanvas = document.createElement('canvas');
      this.zoomCanvas.width = SCREEN_WIDTH;
      this.zoomCanvas.height = SCREEN_HEIGHT;
    }
    const zc = this.zoomCanvas.getContext('2d')!;
    zc.imageSmoothingEnabled = false;
    const n = Math.round(1 / zoom);
    const prevSmoothing = ctx.imageSmoothingEnabled;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const px = cx + i * SCREEN_WIDTH;
        const py = cy + j * SCREEN_HEIGHT;
        zc.clearRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
        this.renderScenery(zc, level.objects, px, py, tick, biome, level.terrain, level.waterLevelY);
        if (level.objects.lavaLevelY !== null) this.renderLava(zc, level.objects.lavaLevelY, px, py, tick);
        this.renderTerrain(zc, level.terrain, px, py, 0, false, biome);
        this.renderObjects(zc, level.objects, px, py, tick, character, biome);
        drawPluginGimmicks(zc, level.objects, px, py, tick, 'front');
        if (level.waterLevelY !== undefined) this.renderWater(zc, level.waterLevelY, px, py, tick, theme, biome);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(this.zoomCanvas, i * SCREEN_WIDTH * zoom, j * SCREEN_HEIGHT * zoom, SCREEN_WIDTH * zoom, SCREEN_HEIGHT * zoom);
        ctx.imageSmoothingEnabled = prevSmoothing;
      }
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    terrain: TerrainMap,
    player: Player,
    anim: { sprite: SonicAnimName; frame: number },
    objects: LevelObjects,
    camera: Camera,
    tick: number,
    score: number,
    rings: number,
    lives: number,
    timeFrames: number,
    actNumber: 1 | 2,
    zoneName: string,
    theme: 'morning' | 'sunset',
    biome: BiomeId,
    waterLevelY: number | undefined,
    sidekick: { player: Player; anim: { sprite: string; frame: number } } | null,
    ghostSample: GhostSample | null,
    emeralds: number,
    titleCardTimer: number,
    actClearState: ActClearTallyState | null,
    gameOverTimer: number,
    pauseState: PauseMenuState,
    muted: boolean,
    oneUpTimer: number,
    debugMode: boolean,
    seamlessTitleCard = false,
    bossRushInfo: BossRushHudInfo | null = null
  ): void {
    ctx.imageSmoothingEnabled = false;
    const camX = Math.floor(camera.x + camera.shakeX);
    const camY = Math.floor(camera.y + camera.shakeY);

    // 1. Authentic seamless 16-bit Parallax Background (Emerald Coast or Hydro Ruins!)
    this.renderParallaxBackground(ctx, camX, camY, tick, theme, biome);

    // 2. Palms, Temple Pillars, Waterfalls, Flowers & Scenery behind terrain edge
    this.renderScenery(ctx, objects, camX, camY, tick, biome, terrain, waterLevelY);

    // 2b. Volcano Foundry molten lava fills the pits (terrain stays in front of it)
    if (objects.lavaLevelY !== null) {
      this.renderLava(ctx, objects.lavaLevelY, camX, camY, tick);
    }

    // 3. Terrain
    this.renderTerrain(ctx, terrain, camX, camY, player.layer, false, biome);

    // 4. World Objects (Bridges, Collapsing Ledges, Swinging Platforms, Dash Pads, Boss, etc.)
    this.renderObjects(ctx, objects, camX, camY, tick, player.character, biome);

    // 4b. Translucent Cyan Time Attack Ghost Replay!
    if (ghostSample) {
      const gx = Math.floor(ghostSample.x - camX);
      const gy = Math.floor(ghostSample.y - camY);
      if (gx > -48 && gx < SCREEN_WIDTH + 48) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.filter = 'hue-rotate(150deg) saturate(1.8) brightness(1.4)';
        this.atlas.draw(ctx, ghostSample.sprite, ghostSample.frame, gx, gy - 1, ghostSample.facing);
        ctx.restore();
        this.atlas.drawSmallText(ctx, 'GHOST', gx, gy - 28, '#40f0ff', 'center');
      }
    }

    // 4c. Sonic & Tails AI Sidekick rendered right behind Sonic!
    if (sidekick && !player.dead) {
      this.renderPlayer(ctx, sidekick.player, sidekick.anim, camX, camY, tick);
    }

    // 5. Living Player
    if (!player.dead) {
      this.renderPlayer(ctx, player, anim, camX, camY, tick);
    }

    // 5b. Quicksand in front of the hero: a sinking hero disappears into the sand
    if (objects.quicksands.length > 0) this.renderQuicksands(ctx, objects, camX, camY, tick);

    // 5c. Gimmick dei plugin disegnati davanti all'eroe (`layer: 'front'`)
    drawPluginGimmicks(ctx, objects, camX, camY, tick, 'front');

    // 6. Foreground loop arch overlay
    this.renderTerrain(ctx, terrain, camX, camY, player.layer, true, biome);

    // 6a. Underwater Surface Wave & Translucent Water Volume!
    if (waterLevelY !== undefined) {
      this.renderWater(ctx, waterLevelY, camX, camY, tick, theme, biome);
    }

    // 6a2. Volcano Foundry Act 2: lava risen above its resting level floods over the terrain
    this.renderRisenLava(ctx, objects, camX, camY, tick);

    // 6b. Dead Player always renders ON TOP of everything
    if (player.dead) {
      this.renderPlayer(ctx, player, anim, camX, camY, tick);
    }

    // 7. Particles & Sprite VFX
    this.renderParticles(ctx, objects.particles, camX, camY);

    // Subtle warm sunset atmosphere wash on Sunset Emerald stages (skip for cool twilight Ruins!)
    if (theme === 'sunset' && biome === 'emerald') {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 110, 30, 0.08)';
      ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
      ctx.restore();
    }
    // Volcano Foundry: pulsing furnace heat glow from below
    if (biome === 'foundry') {
      ctx.save();
      const pulse = 0.05 + Math.sin(tick * 0.05) * 0.02;
      const heat = ctx.createLinearGradient(0, SCREEN_HEIGHT * 0.45, 0, SCREEN_HEIGHT);
      heat.addColorStop(0, 'rgba(255, 80, 16, 0)');
      heat.addColorStop(1, `rgba(255, 80, 16, ${pulse.toFixed(3)})`);
      ctx.fillStyle = heat;
      ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
      ctx.restore();
    }

    // 7b. Live 16-bit Biome Atmospheric Weather (snow/blizzard, embers, neon rain, fireflies, sand gusts, orbital sparks!)
    this.renderBiomeWeather(ctx, biome, theme, camX, camY, tick);

    // 8. Authentic Sonic 3 & Knuckles HUD (+ Super Ready / Emeralds / Boss HP / Boss Rush)
    this.renderHUD(ctx, score, rings, lives, timeFrames, tick, player, emeralds, oneUpTimer, objects, bossRushInfo);
    this.renderLavaWarning(ctx, objects, tick);

    // 9. Sonic 3 Zone Title Card (seamless Act 1 -> Act 2 skips dark fade!)
    if (titleCardTimer > 0) {
      this.renderTitleCard(ctx, titleCardTimer, actNumber, zoneName, player.character, seamlessTitleCard);
    }

    // 10. Authentic Sonic 3 Act Clear Results Tally
    if (actClearState && actClearState.timer > 0) {
      this.renderActClear(ctx, actClearState, actNumber, player.character, tick);
    }

    // 11. Death fade-to-black & Game Over screen
    if (player.dead && player.deathTimer > 85) {
      this.renderFadeOverlay(ctx, Math.min(1, (player.deathTimer - 85) / 30), 'black');
    }
    if (gameOverTimer > 0) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
      ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
      this.drawGenesisLargeText(ctx, 'GAME  OVER', Math.floor(SCREEN_WIDTH / 2), 114, 1.0);
    }

    // 12. Genesis Pause Menu Overlay
    if (pauseState.active) {
      this.renderPauseMenu(ctx, pauseState.selectedIndex, muted, tick);
    }

    // 13. F1 SPG Debug overlay
    if (debugMode) {
      this.renderDebug(ctx, terrain, player, anim, camX, camY);
    }
  }

  private renderWater(
    ctx: CanvasRenderingContext2D,
    waterLevelY: number,
    camX: number,
    camY: number,
    tick: number,
    theme: 'morning' | 'sunset',
    biome: BiomeId = 'emerald'
  ): void {
    const sy = Math.floor(waterLevelY - camY);
    if (sy >= SCREEN_HEIGHT + 16) return;

    const topY = Math.max(0, sy);
    ctx.save();
    ctx.fillStyle =
      biome === 'ruins'
        ? 'rgba(22, 138, 176, 0.40)'
        : theme === 'sunset'
          ? 'rgba(20, 108, 176, 0.38)'
          : 'rgba(16, 136, 224, 0.34)';
    ctx.fillRect(0, topY, SCREEN_WIDTH, SCREEN_HEIGHT - topY);

    // Animated diagonal underwater light caustics shafts (Hydrocity Zone 16-bit polish!)
    if (SCREEN_HEIGHT - topY > 12) {
      ctx.fillStyle = biome === 'ruins' ? 'rgba(130, 244, 255, 0.10)' : 'rgba(160, 240, 255, 0.08)';
      const causticsShift = ((Math.floor(camX * 0.45) % 56) + 56) % 56;
      for (let i = -1; i < 10; i++) {
        const bx = i * 56 - causticsShift + Math.round(Math.sin(tick * 0.045 + i * 1.1) * 8);
        const shaftW = 14 + (i & 1) * 8;
        ctx.beginPath();
        ctx.moveTo(bx, topY + 6);
        ctx.lineTo(bx + shaftW, topY + 6);
        ctx.lineTo(bx + shaftW - 26, SCREEN_HEIGHT);
        ctx.lineTo(bx - 26, SCREEN_HEIGHT);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Animated Mega Drive water surface crest!
    if (sy >= -16 && sy <= SCREEN_HEIGHT + 8) {
      const waveFrame = Math.floor(tick / 6) % 4;
      const offX = ((camX % 64) + 64) % 64;
      for (let x = -offX; x < SCREEN_WIDTH + 64; x += 64) {
        this.atlas.draw(ctx, 'spr_water', waveFrame, x, sy);
      }
    }
    ctx.restore();
  }

  /**
   * Rising lava drawn again in front of the terrain: submerged floors and ledges glow through it.
   * Fades in over the first tiles so the resting lava keeps its usual look (behind the pit walls).
   */
  private renderRisenLava(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number): void {
    const lr = objects.lavaRise;
    const lavaY = objects.lavaLevelY;
    if (!lr || lavaY === null || lavaY >= lr.baseY) return;
    const alpha = Math.min(0.8, (lr.baseY - lavaY) / 48);
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    this.renderLava(ctx, lavaY, camX, camY, tick);
    ctx.restore();
  }

  /** Blinking "LA LAVA SALE!" banner while the ground rumbles and the lava climbs. */
  private renderLavaWarning(ctx: CanvasRenderingContext2D, objects: LevelObjects, tick: number): void {
    const st = objects.lavaRise?.state;
    if (st !== 'rumble' && st !== 'rising') return;
    if (st === 'rising' && Math.floor(tick / 14) % 2 === 1) return;
    const text = '! LA LAVA SALE !';
    const cx = SCREEN_WIDTH / 2;
    const y = 58;
    ctx.save();
    const w = text.length * 7 + 16;
    ctx.fillStyle = 'rgba(40, 4, 4, 0.84)';
    ctx.fillRect(cx - w / 2, y - 11, w, 16);
    ctx.fillStyle = st === 'rumble' && blinkOn(tick, 8, 4) ? '#ffd820' : '#ff5010';
    ctx.fillRect(cx - w / 2, y - 11, w, 2);
    ctx.fillRect(cx - w / 2, y + 3, w, 2);
    this.atlas.drawSmallText(ctx, text, cx, y - 6, st === 'rumble' && blinkOn(tick, 8, 4) ? '#ffffff' : '#ffd860', 'center');
    ctx.restore();
  }

  /**
   * EGGMOBILE VULCAN: steel Eggmobile with a twin-piston forge hammer. While aiming, a blinking
   * marker shows where the hammer will land; the striking face glows hot after the slam.
   */
  private drawVulcanBoss(
    ctx: CanvasRenderingContext2D,
    b: BossObj,
    bx: number,
    by: number,
    camX: number,
    camY: number,
    tick: number
  ): void {
    const hState = b.hammerState ?? 'patrol';
    const active = b.state === 'active';
    const floorSy = Math.floor(b.homeY + 112 - camY);
    const halfW = VULCAN_HEAD_W / 2;

    // Aim telegraph: landing marker + falling arrows
    if (active && hState === 'aim') {
      const tx = Math.floor((b.hammerX ?? b.x) - camX);
      const blink = blinkOn(tick, 6, 3);
      ctx.fillStyle = blink ? 'rgba(255, 56, 32, 0.55)' : 'rgba(255, 200, 56, 0.45)';
      ctx.fillRect(tx - halfW, floorSy - 3, VULCAN_HEAD_W, 3);
      ctx.fillStyle = blink ? '#ff3820' : '#ffd860';
      ctx.fillRect(tx - halfW - 2, floorSy - 9, 2, 9);
      ctx.fillRect(tx + halfW, floorSy - 9, 2, 9);
      for (let k = 0; k < 2; k++) {
        const ay = floorSy - 30 + k * 9 + ((tick >> 1) % 4);
        ctx.beginPath();
        ctx.moveTo(tx - 5, ay);
        ctx.lineTo(tx + 5, ay);
        ctx.lineTo(tx, ay + 6);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Twin pistons
    const headTop = by + VULCAN_HEAD_TOP;
    const headBot = by + VULCAN_HEAD_BOTTOM;
    const rodTop = by + 14;
    ctx.fillStyle = '#3c404c';
    ctx.fillRect(bx - 12, rodTop, 6, headTop - rodTop);
    ctx.fillRect(bx + 6, rodTop, 6, headTop - rodTop);
    ctx.fillStyle = '#b4bccc';
    ctx.fillRect(bx - 11, rodTop, 2, headTop - rodTop);
    ctx.fillRect(bx + 7, rodTop, 2, headTop - rodTop);

    // Hammer head: steel block, hazard band, hot striking face
    const hl = bx - halfW;
    ctx.fillStyle = '#1c1e26';
    ctx.fillRect(hl, headTop, VULCAN_HEAD_W, headBot - headTop);
    ctx.fillStyle = '#6a7084';
    ctx.fillRect(hl + 1, headTop + 1, VULCAN_HEAD_W - 2, 4);
    ctx.fillStyle = '#3c404c';
    ctx.fillRect(hl + 1, headTop + 5, VULCAN_HEAD_W - 2, 11);
    for (let sx = 0; sx < VULCAN_HEAD_W - 2; sx += 6) {
      ctx.fillStyle = '#f0b818';
      ctx.fillRect(hl + 1 + sx, headTop + 16, 3, 4);
      ctx.fillStyle = '#1c1a1e';
      ctx.fillRect(hl + 4 + sx, headTop + 16, 3, 4);
    }
    ctx.fillStyle = '#c8ccd8';
    ctx.fillRect(hl + 4, headTop + 8, 2, 2);
    ctx.fillRect(hl + VULCAN_HEAD_W - 6, headTop + 8, 2, 2);
    const heat =
      active && hState === 'aim'
        ? blinkOn(tick, 4, 2)
          ? '#fff0a0'
          : '#ff7a14'
        : active && (hState === 'slam' || hState === 'stuck')
          ? '#ff5010'
          : '#7a2410';
    ctx.fillStyle = heat;
    ctx.fillRect(hl + 1, headBot - 5, VULCAN_HEAD_W - 2, 4);
    // Phase 2 Enraged: pulsing white-hot molten cracks glowing across the hammer head!
    if (b.enraged && b.state !== 'dying') {
      const crackCol = blinkOn(tick, 6, 3) ? '#fff8b0' : '#ff7a14';
      ctx.fillStyle = crackCol;
      ctx.fillRect(hl + 6, headTop + 6, 3, 9);
      ctx.fillRect(hl + 8, headTop + 10, 5, 2);
      ctx.fillRect(hl + VULCAN_HEAD_W - 10, headTop + 5, 3, 10);
      ctx.fillRect(hl + VULCAN_HEAD_W - 14, headTop + 11, 5, 2);
    }

    // Steam venting while the hammer is wedged in the floor
    if (active && hState === 'stuck') {
      for (let k = 0; k < 3; k++) {
        const t = ((tick + k * 9) % 27) / 27;
        const side = k % 2 === 0 ? -1 : 1;
        ctx.fillStyle = `rgba(220, 220, 228, ${0.6 * (1 - t)})`;
        const r = 2 + Math.round(t * 4);
        ctx.fillRect(bx + side * (halfW + 2 + t * 6) - r, headTop + 6 - t * 20 - r, r * 2, r * 2);
      }
    }

    // Rear thruster
    const flip: 1 | -1 = b.facing === 1 ? -1 : 1;
    const flameLen = (Math.floor(tick / 3) % 2 === 0 ? 12 : 7) + (b.enraged ? 6 : 0);
    const exhaustX = bx + flip * 38;
    ctx.fillStyle = b.enraged ? '#ff3810' : '#ff9018';
    ctx.fillRect(flip > 0 ? exhaustX : exhaustX - flameLen, by + 6, flameLen, 6);
    ctx.fillStyle = '#fff080';
    ctx.fillRect(flip > 0 ? exhaustX : exhaustX - Math.floor(flameLen / 2), by + 7, Math.floor(flameLen / 2), 4);

    const hitFlash = hitFlashOn(b.hurtTimer, tick);
    const eggFrame =
      b.state === 'dying' || b.hurtTimer > 0 || b.enraged ? 2 : hState === 'slam' || hState === 'stuck' ? 1 : 0;
    this.atlas.drawEggmobileTinted(ctx, eggFrame, bx, by, 'vulcan', flip, hitFlash);
  }

  /** Volcano Foundry molten lava: opaque glowing body with a rolling crest and popping bubbles. */
  private renderLava(ctx: CanvasRenderingContext2D, lavaY: number, camX: number, camY: number, tick: number): void {
    const sy = Math.floor(lavaY - camY);
    if (sy >= SCREEN_HEIGHT + 8) return;
    ctx.save();
    const top = Math.max(0, sy + 1);
    const body = ctx.createLinearGradient(0, sy, 0, sy + 72);
    body.addColorStop(0, '#ff7a14');
    body.addColorStop(0.12, '#e8400c');
    body.addColorStop(0.5, '#b0200a');
    body.addColorStop(1, '#5a0c06');
    ctx.fillStyle = body;
    ctx.fillRect(0, top, SCREEN_WIDTH, SCREEN_HEIGHT - top);

    // Slow-drifting dark crust plates & bright magma veins inside the body
    for (let row = 0; row < 4; row++) {
      const ry = sy + 10 + row * 14;
      if (ry > SCREEN_HEIGHT || ry < -4) continue;
      const spacing = 52 + row * 18;
      const shift = Math.floor(camX * (1 - row * 0.08) + tick * (0.25 + row * 0.1));
      const off = ((shift % spacing) + spacing) % spacing;
      for (let x = -off; x < SCREEN_WIDTH; x += spacing) {
        ctx.fillStyle = row % 2 === 0 ? 'rgba(90, 12, 6, 0.55)' : 'rgba(255, 176, 48, 0.35)';
        ctx.fillRect(x, ry, 18 + row * 4, 2);
        ctx.fillRect(x + 4, ry + 2, 10 + row * 3, 1);
      }
    }

    // Rolling crest (two interfering waves, 2px pixel columns)
    for (let x = 0; x < SCREEN_WIDTH; x += 2) {
      const wx = x + camX;
      const h = Math.round(Math.sin(wx * 0.08 + tick * 0.12) * 1.5 + Math.sin(wx * 0.031 - tick * 0.07) * 1.5);
      const crestY = sy - 2 + h;
      ctx.fillStyle = '#ffc838';
      ctx.fillRect(x, crestY, 2, sy + 3 - crestY);
      ctx.fillStyle = '#fff0a0';
      ctx.fillRect(x, crestY, 2, 1);
    }

    // Popping bubbles at deterministic world spots
    const cell = 56;
    const firstCell = Math.floor(camX / cell) - 1;
    for (let c = firstCell; c < firstCell + Math.ceil(SCREEN_WIDTH / cell) + 3; c++) {
      const hash = ((c * 2654435761) >>> 0) % 997;
      const phase = (tick + hash) % 110;
      if (phase > 26) continue;
      const bx = Math.floor(c * cell + (hash % 40) - camX);
      const rise = Math.floor(phase / 3);
      if (phase < 20) {
        ctx.fillStyle = '#ffb030';
        ctx.fillRect(bx - 2, sy - rise, 4, 4);
        ctx.fillStyle = '#fff0a0';
        ctx.fillRect(bx - 1, sy - rise, 1, 1);
      } else {
        ctx.fillStyle = '#ffd860';
        ctx.fillRect(bx - 5, sy - 8, 2, 2);
        ctx.fillRect(bx + 3, sy - 9, 2, 2);
        ctx.fillRect(bx - 1, sy - 11, 2, 2);
      }
    }
    ctx.restore();
  }

  /** Conveyor belt: rubber belt with moving treads over a riveted frame with spinning rollers. */
  private renderConveyor(
    ctx: CanvasRenderingContext2D,
    left: number,
    top: number,
    width: number,
    scroll: number,
    speed: number,
    tick: number
  ): void {
    ctx.save();
    // Frame
    ctx.fillStyle = '#22242c';
    ctx.fillRect(left, top + 2, width, 14);
    ctx.fillStyle = '#3c404c';
    ctx.fillRect(left + 1, top + 4, width - 2, 10);
    ctx.fillStyle = '#5c6274';
    ctx.fillRect(left + 1, top + 4, width - 2, 1);
    // Belt (top surface) with treads moving in the belt direction
    ctx.fillStyle = '#1c1a1e';
    ctx.fillRect(left, top - 1, width, 4);
    const off = ((Math.floor(scroll) % 8) + 8) % 8;
    ctx.fillStyle = '#6c7284';
    for (let x = off; x < width; x += 8) {
      ctx.fillRect(left + x, top, 3, 1);
    }
    // Rollers every 24px + ends
    const spin = Math.floor(scroll / 3);
    for (let x = 6; x <= width - 6; x += 24) {
      const rx = left + Math.min(x, width - 6);
      ctx.fillStyle = '#8c92a4';
      ctx.fillRect(rx - 4, top + 5, 8, 8);
      ctx.fillStyle = '#22242c';
      ctx.fillRect(rx - 1, top + 8, 2, 2);
      ctx.fillStyle = '#c8ccd8';
      const a = ((spin % 4) + 4) % 4;
      const dx = [0, 2, 0, -2][a];
      const dy = [-2, 0, 2, 0][a];
      ctx.fillRect(rx + dx - 1, top + 8 + dy, 2, 2);
    }
    // Blinking direction chevrons
    if (Math.floor(tick / 16) % 2 === 0) {
      ctx.fillStyle = '#f0b818';
      const dir = speed < 0 ? -1 : 1;
      for (let x = 18; x < width - 12; x += 48) {
        const cx = left + x;
        const tipX = dir > 0 ? cx + 2 : cx;
        const tailX = dir > 0 ? cx : cx + 2;
        ctx.fillRect(tailX, top + 5, 2, 2);
        ctx.fillRect(tipX, top + 7, 2, 2);
        ctx.fillRect(tailX, top + 9, 2, 2);
      }
    }
    ctx.restore();
  }

  /** Flame jet vent: idle glow, smoking warning, then a roaring fire column. */
  private renderFlameJet(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    phase: 'idle' | 'warning' | 'active',
    colH: number,
    fj: { timer: number; period: number; activeFrames: number },
    tick: number
  ): void {
    ctx.save();
    if (phase === 'active' && colH > 0) {
      ctx.fillStyle = 'rgba(255, 96, 24, 0.18)';
      ctx.fillRect(sx - 14, sy - colH - 6, 28, colH + 4);
      for (let y = 0; y < colH; y += 4) {
        const t = y / Math.max(1, colH);
        const wob = Math.round(Math.sin(tick * 0.7 + y * 0.3) * 2);
        const half = Math.max(2, Math.round(9 - t * 5) + wob);
        const yy = sy - 6 - y - 4;
        ctx.fillStyle = t > 0.85 ? '#c02808' : '#e8400c';
        ctx.fillRect(sx - half, yy, half * 2, 4);
        ctx.fillStyle = '#ff8c18';
        ctx.fillRect(sx - Math.max(1, half - 3), yy, Math.max(2, (half - 3) * 2), 4);
        if (t < 0.75) {
          ctx.fillStyle = t < 0.35 ? '#fff0a0' : '#ffd860';
          ctx.fillRect(sx - 2, yy, 4, 4);
        }
      }
    } else if (phase === 'warning') {
      const activeStart = fj.period - fj.activeFrames;
      const k = 1 - (activeStart - fj.timer) / FLAME_JET_WARNING_FRAMES; // 0 -> 1
      const flick = blinkOn(tick, 4, 2);
      ctx.fillStyle = flick ? '#ff8c18' : '#e8400c';
      const h = 3 + Math.round(k * 6);
      ctx.fillRect(sx - 3, sy - 6 - h, 6, h);
      ctx.fillStyle = 'rgba(70, 50, 50, 0.6)';
      const puff = (tick % 24) / 24;
      ctx.fillRect(sx - 4 + Math.round(Math.sin(tick * 0.2) * 2), sy - 14 - Math.round(puff * 14), 6, 5);
    }
    // Vent grill (flush with the floor)
    ctx.fillStyle = '#22242c';
    ctx.fillRect(sx - 12, sy - 6, 24, 6);
    ctx.fillStyle = '#5c6274';
    ctx.fillRect(sx - 11, sy - 5, 22, 1);
    ctx.fillStyle = phase === 'idle' ? '#7a1004' : phase === 'warning' ? '#ff8c18' : '#fff0a0';
    ctx.fillRect(sx - 7, sy - 3, 14, 2);
    ctx.fillStyle = '#22242c';
    for (let gx = -6; gx <= 6; gx += 4) ctx.fillRect(sx + gx, sy - 4, 1, 4);
    ctx.fillStyle = '#f0b818';
    ctx.fillRect(sx - 12, sy - 6, 2, 2);
    ctx.fillRect(sx + 10, sy - 6, 2, 2);
    ctx.restore();
  }

  private renderParallaxBackground(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    tick: number,
    theme: 'morning' | 'sunset' = 'morning',
    biome: BiomeId = 'emerald'
  ): void {
    // Zones 4-8: procedural biomes (day sky in Act 1, night / interior variant in Act 2)
    if (isZoneBiome(biome)) {
      drawZoneBackdrop(ctx, this.atlas, biome, theme === 'sunset', camX, camY, tick);
      return;
    }
    const startY = -Math.min(16, Math.max(0, Math.floor(camY * 0.04)));

    // Zone 3: Volcano Foundry (furnace sky, erupting volcanoes, factory skyline, lava lake)
    if (biome === 'foundry') {
      // Act 2 ("sunset" theme) is the furnace heart: a cavern under the crater instead of open sky
      const cavern = theme === 'sunset';
      const drawBand = (spriteName: string, y: number, speed: number, filter?: string) => {
        const spr = this.atlas.get(spriteName);
        if (!spr) return;
        const offset = ((Math.floor(camX * speed) % spr.width) + spr.width) % spr.width;
        if (filter) {
          ctx.save();
          ctx.filter = filter;
        }
        for (let x = -offset; x < SCREEN_WIDTH; x += spr.width) {
          ctx.drawImage(spr.img, x, y);
        }
        if (filter) ctx.restore();
      };
      const sky = ctx.createLinearGradient(0, 0, 0, SCREEN_HEIGHT);
      sky.addColorStop(0, cavern ? '#06020a' : '#0c0408');
      sky.addColorStop(0.32, cavern ? '#1a0608' : '#2a080c');
      sky.addColorStop(0.58, cavern ? '#5a1008' : '#6a160c');
      sky.addColorStop(0.8, cavern ? '#a02a0a' : '#b0300c');
      sky.addColorStop(1, '#3a0a08');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

      if (cavern) {
        // Jagged cave ceiling with stalactites and glowing magma veins
        const cell = 22;
        const shift = Math.floor(camX * 0.1);
        const first = Math.floor(shift / cell) - 1;
        for (let c = first; c < first + Math.ceil(SCREEN_WIDTH / cell) + 3; c++) {
          const hash = ((c * 2654435761) >>> 0) % 1000;
          const x = c * cell - shift;
          const drop = 18 + (hash % 34) + startY;
          ctx.fillStyle = '#14060a';
          ctx.beginPath();
          ctx.moveTo(x - 4, 0);
          ctx.lineTo(x + cell + 4, 0);
          ctx.lineTo(x + cell * 0.62, drop * 0.55);
          ctx.lineTo(x + cell * 0.5, drop);
          ctx.lineTo(x + cell * 0.36, drop * 0.6);
          ctx.closePath();
          ctx.fill();
          if (hash % 3 === 0) {
            ctx.fillStyle = Math.floor(tick / 18 + c) % 3 === 0 ? '#ff8c18' : '#c02808';
            ctx.fillRect(Math.round(x + cell * 0.48), Math.round(drop * 0.3), 1, Math.round(drop * 0.55));
          }
        }
        ctx.fillStyle = '#14060a';
        ctx.fillRect(0, 0, SCREEN_WIDTH, 6 + startY);
      }

      // Drifting ash clouds (open crater sky only)
      for (let band = 0; band < (cavern ? 0 : 2); band++) {
        const spacing = 170 - band * 40;
        const shift = Math.floor(camX * (0.02 + band * 0.02) + tick * (0.08 + band * 0.05));
        const off = ((shift % spacing) + spacing) % spacing;
        const by = startY + 14 + band * 26;
        ctx.fillStyle = band === 0 ? 'rgba(40, 14, 18, 0.85)' : 'rgba(70, 22, 20, 0.7)';
        for (let x = -off - spacing; x < SCREEN_WIDTH + spacing; x += spacing) {
          ctx.fillRect(x, by + 4, 70, 6);
          ctx.fillRect(x + 12, by, 40, 5);
          ctx.fillRect(x + 22, by - 3, 18, 3);
          ctx.fillStyle = 'rgba(255, 96, 24, 0.25)';
          ctx.fillRect(x + 4, by + 10, 60, 1);
          ctx.fillStyle = band === 0 ? 'rgba(40, 14, 18, 0.85)' : 'rgba(70, 22, 20, 0.7)';
        }
      }

      drawBand('bg_foundry_far', startY + 40, 0.05, cavern ? 'brightness(0.7) saturate(1.3)' : undefined);

      // Embers floating up from the furnaces
      for (let i = 0; i < 16; i++) {
        const ex = (((i * 89 - Math.floor(camX * 0.18) + Math.floor(Math.sin(tick * 0.04 + i) * 10)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
        const ey = SCREEN_HEIGHT - ((((i * 53 + Math.floor(tick * (0.4 + (i % 4) * 0.15))) % 220) + 220) % 220);
        ctx.fillStyle = i % 3 === 0 ? '#ffd860' : '#ff7a14';
        ctx.fillRect(ex, ey, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
      }

      drawBand('bg_foundry_mid', startY + 100, 0.14);

      // Distant lava lake with shimmering glints
      const lakeY = startY + 204;
      const lake = ctx.createLinearGradient(0, lakeY, 0, SCREEN_HEIGHT);
      lake.addColorStop(0, '#ff8c18');
      lake.addColorStop(0.2, '#d03a0a');
      lake.addColorStop(1, '#6a1006');
      ctx.fillStyle = lake;
      ctx.fillRect(0, lakeY, SCREEN_WIDTH, SCREEN_HEIGHT - lakeY);
      ctx.fillStyle = '#ffd860';
      for (let row = 0; row < 4; row++) {
        const ry = lakeY + 3 + row * 6;
        const spacing = 40 + row * 12;
        const shift = Math.floor(camX * (0.22 + row * 0.03) + tick * (0.3 + row * 0.1));
        const off = ((shift % spacing) + spacing) % spacing;
        const len = Math.floor(tick / 10 + row) % 2 === 0 ? 8 + row * 2 : 5 + row;
        for (let gx = -off; gx < SCREEN_WIDTH; gx += spacing) {
          ctx.fillRect(gx, ry, len, 1);
        }
      }
      // Foreground furnace pipework & trusses passing IN FRONT of the distant lava lake!
      drawBand('bg_foundry_near', startY + 184, 0.26);
      return;
    }

    // Zone 2: Authentic Hydro Ruins Zone (Act 1 Twilight Starry Temple vs Act 2 Sunlit Aqueduct Dawn!)
    if (biome === 'ruins') {
      const drawBand = (
        spriteName: string,
        y: number,
        speed: number,
        srcY = 0,
        drawH?: number,
        alpha = 1,
        filter?: string
      ) => {
        const spr = this.atlas.get(spriteName);
        if (!spr) return;
        const h = Math.min(drawH ?? spr.height - srcY, spr.height - srcY);
        const scroll = Math.floor(camX * speed);
        const offset = ((scroll % spr.width) + spr.width) % spr.width;
        ctx.save();
        if (alpha < 1) ctx.globalAlpha = alpha;
        if (filter) ctx.filter = filter;
        for (let x = -offset; x < SCREEN_WIDTH; x += spr.width) {
          ctx.drawImage(spr.img, 0, srcY, spr.width, h, x, y, spr.width, h);
        }
        ctx.restore();
      };

      if (theme === 'morning') {
        // ACT 2: Bright Sunlit Aquamarine Dawn (pure seamless 16-bit sky + dawn sun + pixel clouds, zero seams!)
        const skyGrad = ctx.createLinearGradient(0, 0, 0, SCREEN_HEIGHT);
        skyGrad.addColorStop(0, '#0a3c80');
        skyGrad.addColorStop(0.28, '#1676b8');
        skyGrad.addColorStop(0.52, '#48ccd4');
        skyGrad.addColorStop(0.62, '#96f2e8');
        skyGrad.addColorStop(1, '#1a7c94');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

        // Warm sunlit dawn sun disc + concentric 16-bit atmospheric glow rings
        const sunX = 320 - ((Math.floor(camX * 0.025) % 480) + 480) % 480 + 80;
        ctx.fillStyle = 'rgba(255, 248, 200, 0.22)';
        ctx.beginPath();
        ctx.arc(sunX, startY + 52, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 250, 212, 0.45)';
        ctx.beginPath();
        ctx.arc(sunX, startY + 52, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fffce0';
        ctx.beginPath();
        ctx.arc(sunX, startY + 52, 13, 0, Math.PI * 2);
        ctx.fill();

        // Crisp layered 16-bit sunlit dawn cloud banks (pure transparent background, zero foreign EHZ hills!)
        const drawCloudBank = (speed: number, baseY: number, spacing: number, scale: number) => {
          const shift = ((Math.floor(camX * speed) % spacing) + spacing) % spacing;
          for (let cx0 = -shift - spacing; cx0 < SCREEN_WIDTH + spacing; cx0 += spacing) {
            const w = Math.round(52 * scale);
            const h = Math.round(12 * scale);
            // Soft cyan under-shadow
            ctx.fillStyle = '#88e4f0';
            ctx.fillRect(cx0 + 2, baseY + h - 4, w - 4, 5);
            // Main warm sunlit cloud body
            ctx.fillStyle = '#e8ffff';
            ctx.fillRect(cx0, baseY + 3, w, h - 5);
            ctx.fillRect(cx0 + Math.round(8 * scale), baseY - 2, Math.round(28 * scale), h - 2);
            ctx.fillRect(cx0 + Math.round(16 * scale), baseY - 6, Math.round(16 * scale), 6);
            // Bright white top highlight rim
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(cx0 + Math.round(10 * scale), baseY - 2, Math.round(24 * scale), 2);
            ctx.fillRect(cx0 + Math.round(18 * scale), baseY - 6, Math.round(12 * scale), 2);
          }
        };
        drawCloudBank(0.03, startY + 26, 156, 1.15);
        drawCloudBank(0.055, startY + 54, 128, 0.85);

        // Sunlit teal-marble temple spires (transparent sky!)
        drawBand('spr_bg_tsz_8', startY + 54, 0.16, 0, 96, 1, 'hue-rotate(-72deg) saturate(0.85) brightness(1.22)');
        // Sparkling sunlit turquoise temple reservoir (srcY=8 skips black top bar!)
        drawBand('spr_bg_tsz_10', startY + 132, 0.28, 8, 120, 0.92, 'hue-rotate(-72deg) saturate(0.95) brightness(1.24)');
      } else {
        // ACT 1: Starlit Twilight Ruins (full seamless spr_bg_tsz_2 + no black bar at y=132!)
        const skyGrad = ctx.createLinearGradient(0, 0, 0, SCREEN_HEIGHT);
        skyGrad.addColorStop(0, '#040414');
        skyGrad.addColorStop(0.5, '#180c42');
        skyGrad.addColorStop(1, '#102854');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

        // Full 120px height starry dusk skyline behind temple spires (zero horizontal cut!)
        drawBand('spr_bg_tsz_2', startY, 0.06, 0, 120, 1);
        // Glowing violet-magenta temple spires
        drawBand('spr_bg_tsz_8', startY + 54, 0.16, 0, 96, 1);
        // Sparkling purple-aqua temple reservoir (srcY=8 skips the black top border!)
        drawBand('spr_bg_tsz_10', startY + 132, 0.28, 8, 120, 1);
      }

      // Animated mystic cyan-gold lake shimmers!
      ctx.fillStyle = theme === 'morning' ? '#e0fffc' : '#88f0ff';
      for (let row = 0; row < 6; row++) {
        const ry = startY + 142 + row * 12;
        const spacing = 48 + row * 10;
        const shift = Math.floor(camX * (0.14 + row * 0.03) + tick * (0.4 + row * 0.12));
        const off = ((shift % spacing) + spacing) % spacing;
        const len = Math.floor(tick / 9 + row) % 2 === 0 ? 10 + row * 2 : 6 + row; // non è un lampo: il riflesso si allunga
        for (let gx = -off; gx < SCREEN_WIDTH; gx += spacing) {
          ctx.fillRect(gx, ry, len, 1);
        }
      }

      // Subtle floating mystic temple fireflies / water motes
      for (let i = 0; i < 8; i++) {
        const fx = (((i * 67 - Math.floor(camX * 0.22) + Math.floor(Math.sin(tick * 0.03 + i) * 14)) % SCREEN_WIDTH) + SCREEN_WIDTH) % SCREEN_WIDTH;
        const fy = (((i * 39 - Math.floor(tick * (0.25 + (i % 3) * 0.12))) % 190) + 190) % 190 + 18;
        ctx.fillStyle = i % 2 === 0 ? (theme === 'morning' ? '#fff698' : '#80f8ff') : '#ffd860';
        ctx.fillRect(fx, fy, 2, 2);
      }
      return;
    }

    let yCursor = startY;

    for (let i = 0; i < EHZ_BG_LAYERS.length; i++) {
      const layer = EHZ_BG_LAYERS[i];
      if (layer.bgFill) {
        if (theme === 'sunset') {
          if (i === 0) {
            const skyGrad = ctx.createLinearGradient(0, yCursor, 0, yCursor + layer.height);
            skyGrad.addColorStop(0, '#381058');
            skyGrad.addColorStop(0.45, '#a82848');
            skyGrad.addColorStop(0.82, '#e86820');
            skyGrad.addColorStop(1, '#ffa830');
            ctx.fillStyle = skyGrad;
            ctx.fillRect(0, yCursor, SCREEN_WIDTH, layer.height + 2);
            const sunX = 310 - ((Math.floor(camX * 0.02) % 480) + 480) % 480 + 110;
            ctx.fillStyle = '#ffe878';
            ctx.beginPath();
            ctx.arc(sunX, yCursor + 66, 22, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(sunX, yCursor + 66, 13, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = i === 1 ? '#b84048' : '#782848';
            ctx.fillRect(0, yCursor, SCREEN_WIDTH, layer.height + 2);
          }
        } else {
          ctx.fillStyle = layer.bgFill;
          ctx.fillRect(0, yCursor, SCREEN_WIDTH, layer.height + 2);
        }
      }

      const spr = this.atlas.get(layer.sprite);
      if (spr) {
        const scroll = Math.floor(camX * layer.speed);
        const offset = ((scroll % spr.width) + spr.width) % spr.width;
        ctx.save();
        if (theme === 'sunset' && i <= 2) {
          ctx.globalAlpha = i === 0 ? 0.62 : 0.55;
        }
        for (let x = -offset; x < SCREEN_WIDTH; x += spr.width) {
          ctx.drawImage(spr.img, x, yCursor);
        }
        ctx.restore();
      }

      if (theme === 'sunset' && i >= 3) {
        ctx.fillStyle = i < 6 ? 'rgba(220, 72, 24, 0.24)' : 'rgba(180, 56, 16, 0.16)';
        ctx.fillRect(0, yCursor, SCREEN_WIDTH, layer.height);
      }

      yCursor += layer.height;
    }

    const waterY = startY + 80;
    const glintColor = theme === 'sunset' ? '#ffe078' : '#a8f0ff';
    ctx.fillStyle = glintColor;
    for (let row = 0; row < 5; row++) {
      const ry = waterY + 3 + row * 6;
      const spacing = 44 + row * 12;
      const shift = Math.floor(camX * (0.06 + row * 0.025) + tick * (0.35 + row * 0.1));
      const off = ((shift % spacing) + spacing) % spacing;
      const pulse = Math.floor(tick / 8 + row) % 2 === 0; // non è un lampo: il riflesso si allunga
      const len = pulse ? 8 + row * 2 : 5 + row;
      for (let gx = -off; gx < SCREEN_WIDTH; gx += spacing) {
        ctx.fillRect(gx, ry, len, 1);
      }
    }
  }

  /** Background lava cascade: pours from a steel spout down to the lava surface or the first floor below. */
  private renderLavafall(
    ctx: CanvasRenderingContext2D,
    worldX: number,
    worldY: number,
    camX: number,
    camY: number,
    tick: number,
    terrain: TerrainMap | undefined,
    lavaLevelY: number | null
  ): void {
    let bottomWorldY = worldY + 182;
    if (lavaLevelY !== null && lavaLevelY > worldY + 24) {
      bottomWorldY = lavaLevelY + 2;
    } else if (terrain) {
      const tx = Math.max(0, Math.min(terrain.width - 1, Math.floor(worldX / TILE_SIZE)));
      bottomWorldY = terrain.pixelHeight;
      for (let ty = Math.max(0, Math.floor((worldY + 24) / TILE_SIZE)); ty < terrain.height; ty++) {
        if (terrain.solid[ty * terrain.width + tx] !== TILE.EMPTY) {
          bottomWorldY = ty * TILE_SIZE + 2;
          break;
        }
      }
    }
    const sx = Math.floor(worldX - camX);
    const topY = Math.floor(worldY - camY);
    const botY = Math.floor(bottomWorldY - camY);
    if (botY < -20 || topY > SCREEN_HEIGHT + 20) return;
    ctx.save();
    // Glow halo
    ctx.fillStyle = 'rgba(255, 100, 24, 0.16)';
    ctx.fillRect(sx - 20, topY + 6, 40, botY - topY - 6);
    // Molten stream body
    ctx.fillStyle = '#d83a0a';
    ctx.fillRect(sx - 12, topY + 6, 24, botY - topY - 6);
    ctx.fillStyle = '#ff7a14';
    ctx.fillRect(sx - 9, topY + 6, 18, botY - topY - 6);
    // Falling bright streaks
    for (let i = 0; i < 4; i++) {
      const lane = sx - 8 + i * 5;
      const period = 34 + i * 7;
      for (let y = topY + 6 + ((tick * (3 + (i % 2)) + i * 17) % period); y < botY; y += period) {
        ctx.fillStyle = i % 2 === 0 ? '#ffc838' : '#fff0a0';
        ctx.fillRect(lane, y, 2, Math.min(10, botY - y));
      }
    }
    // Steel spout
    ctx.fillStyle = '#22242c';
    ctx.fillRect(sx - 16, topY - 2, 32, 10);
    ctx.fillStyle = '#8c92a4';
    ctx.fillRect(sx - 15, topY - 1, 30, 2);
    ctx.fillStyle = '#5c6274';
    ctx.fillRect(sx - 15, topY + 1, 30, 5);
    ctx.fillStyle = '#ff8c18';
    ctx.fillRect(sx - 12, topY + 6, 24, 2);
    // Splash where it lands
    const pulse = blinkOn(tick, 8, 4) ? 0 : 1;
    for (let b = 0; b < 5; b++) {
      ctx.fillStyle = b % 2 === pulse ? '#ffd860' : '#ff7a14';
      ctx.fillRect(sx - 16 + b * 7, botY - 5 + ((b + pulse) % 3) * 2, 5, 4);
    }
    ctx.restore();
  }

  private renderScenery(
    ctx: CanvasRenderingContext2D,
    objects: LevelObjects,
    camX: number,
    camY: number,
    tick: number,
    biome: BiomeId = 'emerald',
    terrain?: TerrainMap,
    waterLevelY?: number
  ): void {
    const style = biomeStyle(biome);
    for (const prop of objects.scenery) {
      const sx = Math.floor(prop.x - camX);
      const sy = Math.floor(prop.y - camY);
      if (sx < -80 || sx > SCREEN_WIDTH + 80) continue;
      if (prop.kind !== 'waterfall' && prop.kind !== 'lavafall' && (sy < -180 || sy > SCREEN_HEIGHT + 180)) continue;
      if (isZoneScenery(prop.kind)) {
        drawZoneScenery(ctx, prop.kind, sx, sy, tick);
        continue;
      }
      if (prop.kind === 'lavafall') {
        this.renderLavafall(ctx, prop.x, prop.y, camX, camY, tick, terrain, objects.lavaLevelY);
        continue;
      }
      if (prop.kind === 'foundry_stack') {
        this.atlas.draw(ctx, 'spr_foundry_stack', 0, sx, sy);
        // Puffing smoke from the rim
        for (let i = 0; i < 5; i++) {
          const life = (tick + i * 23) % 115;
          const px = sx + Math.round(Math.sin((tick + i * 40) * 0.03) * 3 + life * 0.12);
          const py = sy - 160 - Math.floor(life * 0.55);
          const size = 5 + Math.floor(life / 14);
          ctx.fillStyle = life < 20 ? 'rgba(120, 60, 50, 0.55)' : 'rgba(60, 40, 44, 0.45)';
          ctx.fillRect(px - size / 2, py - size / 2, size, size);
        }
        continue;
      }
      if (prop.kind === 'waterfall') {
        const wf = this.atlas.get('spr_waterfall');
        const dirt = this.atlas.get(style.stoneTex);
        const grass = this.atlas.get(style.topTex);
        if (wf) {
          const f = Math.floor(tick / 5) % wf.frameCount;
          const topY = sy;

          // Dynamically extend waterfall all the way down to waterLevelY or the solid ravine floor (NEVER floating!)
          let bottomWorldY = prop.y + 182;
          if (waterLevelY !== undefined && waterLevelY > prop.y + 32) {
            bottomWorldY = waterLevelY + 4;
          } else if (terrain) {
            const tx = Math.max(0, Math.min(terrain.width - 1, Math.floor(prop.x / TILE_SIZE)));
            const startTy = Math.max(0, Math.floor((prop.y + 32) / TILE_SIZE));
            bottomWorldY = terrain.pixelHeight;
            for (let ty = startTy; ty < terrain.height; ty++) {
              if (terrain.solid[ty * terrain.width + tx] !== TILE.EMPTY) {
                bottomWorldY = ty * TILE_SIZE + 4;
                break;
              }
            }
          }
          const fallH = Math.max(48, Math.round(bottomWorldY - (prop.y + 6)));
          if (topY > SCREEN_HEIGHT + 40 || topY + 6 + fallH < -40) continue;

          // Tile cascading water stream cleanly down to the pool/floor!
          const chunkH = 176;
          let drawn = 0;
          while (drawn < fallH) {
            const segH = Math.min(chunkH, fallH - drawn);
            ctx.drawImage(wf.img, f * wf.width, 0, wf.width, segH, sx - 32, topY + 6 + drawn, wf.width, segH);
            drawn += segH;
          }

          // Stone cliff spout framing the waterfall outlet so it NEVER floats out of thin air!
          if (dirt) {
            ctx.drawImage(dirt.img, 0, 0, 14, 20, sx - 42, topY - 4, 14, 20);
            ctx.drawImage(dirt.img, 16, 0, 14, 20, sx + 28, topY - 4, 14, 20);
            ctx.fillStyle = style.edgeDark;
            ctx.fillRect(sx - 42, topY + 16, 14, 2);
            ctx.fillRect(sx + 28, topY + 16, 14, 2);
          }
          if (grass) {
            ctx.drawImage(grass.img, 0, 0, 16, 14, sx - 44, topY - 9, 16, 14);
            ctx.drawImage(grass.img, 16, 0, 16, 14, sx + 28, topY - 9, 16, 14);
          }
          // Animated frothy white crest bubbling over the waterfall lip!
          const crestPulse = Math.floor(tick / 4) % 2; // non è un lampo: le bolle si spostano di 2 px
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 30, topY + 4, 60, 4);
          ctx.fillStyle = '#a8e8ff';
          ctx.fillRect(sx - 32, topY + 8, 64, 3);
          for (let b = 0; b < 5; b++) {
            const bx = sx - 26 + b * 12 + (crestPulse ? 2 : 0);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(bx, topY + 2 + (b % 2), 6, 4);
          }
          // Animated splashing mist foam resting right on the water/ground surface!
          const botY = topY + 6 + fallH;
          for (let b = 0; b < 6; b++) {
            const bx = sx - 32 + b * 11 + (crestPulse ? 3 : 0);
            ctx.fillStyle = b % 2 === crestPulse ? '#ffffff' : '#90e0ff';
            ctx.fillRect(bx, botY - 8 + ((b + crestPulse) % 3) * 2, 8, 6);
          }
        }
      } else if (prop.kind === 'ruins_pillar') {
        this.atlas.draw(ctx, 'spr_ruins_pillar', 0, sx, sy);
      } else if (prop.kind === 'palm') {
        this.atlas.draw(ctx, 'spr_palm_ehz', 0, sx, sy);
      } else if (prop.kind === 'sunflower_ghz') {
        ctx.fillStyle = '#007018';
        ctx.fillRect(sx - 2, sy - 20, 4, 20);
        ctx.fillStyle = '#28c028';
        ctx.fillRect(sx - 1, sy - 20, 2, 18);
        this.atlas.draw(ctx, 'spr_asset_ghz_1', Math.floor(tick / 12) % 2, sx, sy - 28);
      } else if (prop.kind === 'purple_flower') {
        this.atlas.draw(ctx, 'spr_asset_ghz_2', Math.floor(tick / 4) % 18, sx, sy - 14);
      }
    }
  }

  private renderTerrain(
    ctx: CanvasRenderingContext2D,
    terrain: TerrainMap,
    camX: number,
    camY: number,
    activeLayer: 0 | 1,
    foregroundPass: boolean,
    biome: BiomeId = 'emerald'
  ): void {
    const style = biomeStyle(biome);
    const startTx = Math.max(0, Math.floor(camX / TILE_SIZE) - 1);
    const endTx = Math.min(terrain.width - 1, Math.ceil((camX + SCREEN_WIDTH) / TILE_SIZE) + 1);
    const startTy = Math.max(0, Math.floor(camY / TILE_SIZE) - 1);
    const endTy = Math.min(terrain.height - 1, Math.ceil((camY + SCREEN_HEIGHT) / TILE_SIZE) + 1);

    for (let ty = startTy; ty <= endTy; ty++) {
      const dy = ty * TILE_SIZE - camY;
      for (let tx = startTx; tx <= endTx; tx++) {
        const dx = tx * TILE_SIZE - camX;
        const idx = ty * terrain.width + tx;

        if (foregroundPass) {
          const fgId = terrain.fgOverlay[idx];
          if (fgId !== TILE.EMPTY && activeLayer === 1) {
            ctx.drawImage(this.getTileCanvas(terrain.registry.get(fgId), tx, ty, false, biome), dx, dy);
          }
          continue;
        }

        const solidId = terrain.solid[idx];
        const aId = terrain.planeA[idx];
        const bId = terrain.planeB[idx];

        if (solidId !== TILE.EMPTY) {
          if (
            solidId === TILE.BRIDGE_LOG &&
            this.atlas.draw(ctx, style.bridge, 0, dx + 8, dy + 8)
          ) {
            // drawn
          } else if (solidId === TILE.PLATFORM_GRASS) {
            const dirtSpr = this.atlas.get(style.stoneTex);
            const isLeftEdge =
              !terrain.inBounds(tx - 1, ty) || terrain.solid[ty * terrain.width + (tx - 1)] !== TILE.PLATFORM_GRASS;
            const isRightEdge =
              !terrain.inBounds(tx + 1, ty) || terrain.solid[ty * terrain.width + (tx + 1)] !== TILE.PLATFORM_GRASS;
            const sx = (tx * TILE_SIZE) & 127;
            const sy = (ty * TILE_SIZE) & 127;
            if (dirtSpr) {
              ctx.drawImage(dirtSpr.img, sx, sy, TILE_SIZE, 16, dx, dy, TILE_SIZE, 16);
              const trimL = isLeftEdge ? 4 : 0;
              const trimR = isRightEdge ? 4 : 0;
              const uw = TILE_SIZE - trimL - trimR;
              ctx.drawImage(dirtSpr.img, (sx + trimL) & 127, (sy + 16) & 127, uw, 8, dx + trimL, dy + 16, uw, 8);
              ctx.fillStyle = style.edgeDark;
              ctx.fillRect(
                dx + trimL + (isLeftEdge ? 2 : 0),
                dy + 24,
                uw - (isLeftEdge ? 2 : 0) - (isRightEdge ? 2 : 0),
                3
              );
              if (isLeftEdge) {
                ctx.fillRect(dx, dy + 6, 2, 12);
                ctx.fillRect(dx + 2, dy + 16, 2, 8);
              }
              if (isRightEdge) {
                ctx.fillRect(dx + 14, dy + 6, 2, 12);
                ctx.fillRect(dx + 12, dy + 16, 2, 8);
              }
            } else {
              ctx.fillStyle = style.platformFallback;
              ctx.fillRect(dx, dy, TILE_SIZE, 22);
              ctx.fillStyle = style.edgeDark;
              ctx.fillRect(dx, dy + 22, TILE_SIZE, 3);
            }
          } else {
            ctx.drawImage(this.getTileCanvas(terrain.registry.get(solidId), tx, ty, false, biome), dx, dy);
            // Auto-tiling exposed-edge 16-bit volume (cliffs, walls, tunnel ceilings pop in 3D!)
            if (solidId === TILE.DIRT_FULL || solidId === TILE.GRASS_FLAT) {
              const isOpen = (ntx: number, nty: number): boolean => {
                if (!terrain.inBounds(ntx, nty)) return false;
                const nid = terrain.solid[nty * terrain.width + ntx];
                return nid === TILE.EMPTY || nid === TILE.PLATFORM_GRASS;
              };
              const leftEmpty = isOpen(tx - 1, ty);
              const rightEmpty = isOpen(tx + 1, ty);
              const botEmpty = isOpen(tx, ty + 1);
              if (leftEmpty) {
                ctx.fillStyle = style.edgeDark;
                ctx.fillRect(dx, dy, 1, TILE_SIZE);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
                ctx.fillRect(dx + 1, dy, 2, TILE_SIZE);
              }
              if (rightEmpty) {
                ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
                ctx.fillRect(dx + TILE_SIZE - 3, dy, 2, TILE_SIZE);
                ctx.fillStyle = style.edgeDark;
                ctx.fillRect(dx + TILE_SIZE - 1, dy, 1, TILE_SIZE);
              }
              if (botEmpty) {
                ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
                ctx.fillRect(dx, dy + TILE_SIZE - 3, TILE_SIZE, 2);
                ctx.fillStyle = style.edgeDark;
                ctx.fillRect(dx, dy + TILE_SIZE - 1, TILE_SIZE, 1);
              }
            }
          }
        }
        if (activeLayer === 0) {
          if (bId !== TILE.EMPTY && bId !== aId) {
            ctx.drawImage(this.getTileCanvas(terrain.registry.get(bId), tx, ty, true, biome), dx, dy);
          }
          if (aId !== TILE.EMPTY) {
            ctx.drawImage(this.getTileCanvas(terrain.registry.get(aId), tx, ty, false, biome), dx, dy);
          }
        } else {
          if (aId !== TILE.EMPTY && aId !== bId) {
            ctx.drawImage(this.getTileCanvas(terrain.registry.get(aId), tx, ty, true, biome), dx, dy);
          }
          if (bId !== TILE.EMPTY) {
            ctx.drawImage(this.getTileCanvas(terrain.registry.get(bId), tx, ty, false, biome), dx, dy);
          }
        }
      }
    }

    if (foregroundPass) return;

    const grassSpr = this.atlas.get(style.topTex);
    if (!grassSpr) return;
    const topOffset = style.topOffset;

    for (let ty = startTy; ty <= endTy; ty++) {
      for (let tx = startTx; tx <= endTx; tx++) {
        const idx = ty * terrain.width + tx;
        const ids = [terrain.solid[idx], terrain.planeA[idx], terrain.planeB[idx]];
        let grassDef: TileDef | null = null;
        for (const id of ids) {
          if (id === TILE.EMPTY) continue;
          const d = terrain.registry.get(id);
          if (d.hasGrassTop) {
            grassDef = d;
            break;
          }
        }
        if (!grassDef) continue;

        const isFlat = grassDef.id === TILE.GRASS_FLAT;
        const isPlatform = grassDef.id === TILE.PLATFORM_GRASS;
        const drawH = isPlatform ? Math.min(18, grassSpr.height) : grassSpr.height;

        if (isFlat || isPlatform) {
          const sx = (tx * TILE_SIZE) & 127;
          ctx.drawImage(
            grassSpr.img,
            sx,
            0,
            TILE_SIZE,
            drawH,
            tx * TILE_SIZE - camX,
            ty * TILE_SIZE - camY - topOffset,
            TILE_SIZE,
            drawH
          );
        } else {
          for (let px = 0; px < TILE_SIZE; px++) {
            const h = grassDef.heightFromBottom[px];
            if (h === 0) continue;
            const wx = tx * TILE_SIZE + px;
            const surfaceY = (ty + 1) * TILE_SIZE - h;
            const sx = wx & 127;
            ctx.drawImage(grassSpr.img, sx, 0, 1, drawH, wx - camX, surfaceY - camY - topOffset, 1, drawH);
          }
        }
      }
    }
  }

  /** Desert quicksand pools (pit body under the surface). */
  private renderQuicksands(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number): void {
    for (const qs of objects.quicksands) {
      const left = Math.floor(qs.x - qs.width / 2 - camX);
      if (left > SCREEN_WIDTH || left + qs.width < 0) continue;
      drawQuicksand(ctx, left, Math.floor(qs.y - camY), qs.width, QUICKSAND_PIT_DEPTH, tick);
    }
  }

  private renderObjects(
    ctx: CanvasRenderingContext2D,
    objects: LevelObjects,
    camX: number,
    camY: number,
    tick: number,
    character: CharacterId,
    biome: BiomeId = 'emerald'
  ): void {
    const style = biomeStyle(biome);
    // 0a. Physical Sagging Log Bridges
    this.renderBridges(ctx, objects, camX, camY, style);

    // 0b. Moving Floating Island / Temple Platforms
    this.renderMovingPlatforms(ctx, objects, camX, camY, style);

    // 0c. Collapsing Ledges (shake dramatically right before crumbling!)
    this.renderCollapsingLedges(ctx, objects, camX, camY, tick);

    // 0d. Swinging Pendulum Platforms (chain links from pivot -> swinging deck!)
    this.renderSwingingPlatforms(ctx, objects, camX, camY, style);

    // 0e. Solid Rocks
    this.renderRocks(ctx, objects, camX, camY);

    // 0f. Breakable Checkered / Temple Walls
    this.renderBreakableWalls(ctx, objects, camX, camY, style);

    // 0g. Authentic 16-bit Animated Dash Pads (spr_dash_pad!) + Turbo Trigger Flash!
    this.renderDashPads(ctx, objects, camX, camY, tick);

    // 0g2. Pinball / Biome-Themed Bumpers (crystal in Glacier, golden scarab in Desert, cyber in Neon, plasma in Fortress!)
    this.renderBumpers(ctx, objects, camX, camY, tick, biome);

    // 0g3. Pushable Temple / Emerald Blocks (spr_pushable_block / spr_pushable_block_tsz)
    this.renderPushBlocks(ctx, objects, camX, camY, style);

    // 0h. Underwater Air Bubblers & Rising Breathable Bubbles
    this.renderAirBubbles(ctx, objects, camX, camY, tick);

    // 0i. Volcano Foundry Conveyor Belts
    this.renderConveyors(ctx, objects, camX, camY, tick);

    // 0j. Volcano Foundry Flame Jets
    this.renderFlameJets(ctx, objects, camX, camY, tick);

    // 0k. Zone 4–8 gimmicks: anti-gravity fields, ice sheets, vines, quicksand, neon platforms
    this.renderZoneGimmicks(ctx, objects, camX, camY, tick);

    // 1. Authentic Genesis Rings
    this.renderRings(ctx, objects, camX, camY, tick);

    // 1b. Hidden Giant Rings (Special Stage Portal!)
    this.renderGiantRings(ctx, objects, camX, camY, tick);

    // 2. Springs
    this.renderSprings(ctx, objects, camX, camY);

    // 3. Spikes
    this.renderSpikes(ctx, objects, camX, camY);

    // 4. Monitors
    this.renderMonitors(ctx, objects, camX, camY, tick);

    // 5. Starpost Checkpoints
    this.renderCheckpoints(ctx, objects, camX, camY, tick);

    // 5b. Gimmick dei plugin
    drawPluginGimmicks(ctx, objects, camX, camY, tick);

    // 6. Badniks (Moto Bug, Crabmeat, Buzz Bomber, Chopper, Coconuts, Newtron, Sol, Masher!)
    this.renderBadniks(ctx, objects, camX, camY, tick, biome);

    // 6a. Badnik dei plugin
    drawPluginBadniks(ctx, objects, camX, camY, tick);

    // 6b. Enemy & Boss Projectiles
    this.renderProjectiles(ctx, objects, camX, camY, tick);

    // 6c. Rescued Critters
    this.renderCritters(ctx, objects, camX, camY);

    // 6d. Mini-Boss (Multi-Phase Eggmobile Wrecking-Ball OR Giganorbi!)
    this.renderBoss(ctx, objects, camX, camY, tick);

    // 6e. End-of-Act-2 Animal Capsule
    this.renderCapsule(ctx, objects, camX, camY);

    // 7. Authentic Spinning Goal Signpost
    this.renderSignpost(ctx, objects, camX, camY, tick, character);
  }

  /** 0a. Physical Sagging Log Bridges */
  private renderBridges(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, style: BiomeStyle): void {
    const bridgeSpr = style.bridge;
    for (const br of objects.bridges) {
      for (let i = 0; i < br.logCount; i++) {
        const lx = Math.floor(br.x + i * 16 + 8 - camX);
        const ly = Math.floor(br.y + br.logOffsets[i] + 6 - camY);
        if (lx < -24 || lx > SCREEN_WIDTH + 24) continue;
        this.atlas.draw(ctx, bridgeSpr, 0, lx, ly);
      }
    }
  }

  /** 0b. Moving Floating Island / Temple Platforms */
  private renderMovingPlatforms(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, style: BiomeStyle): void {
    const movingPlatSpr = style.movingPlatform;
    for (const mp of objects.movingPlatforms) {
      const sx = Math.floor(mp.x - camX);
      const sy = Math.floor(mp.y - camY);
      if (sx < -64 || sx > SCREEN_WIDTH + 64) continue;
      this.atlas.draw(ctx, movingPlatSpr, 0, sx, sy);
    }
  }

  /** 0c. Collapsing Ledges (shake dramatically right before crumbling!) */
  private renderCollapsingLedges(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number): void {
    for (const cl of objects.collapsingLedges) {
      if (cl.state === 'collapsed') continue;
      const shake = cl.state === 'shaking' ? (tick % 2 === 0 ? 1 : -1) : 0;
      const sx = Math.floor(cl.x - camX) + shake;
      const sy = Math.floor(cl.y - camY);
      if (sx < -72 || sx > SCREEN_WIDTH + 72) continue;
      this.atlas.draw(ctx, 'spr_collapsing_floor', 0, sx, sy);
    }
  }

  /** 0d. Swinging Pendulum Platforms (chain links from pivot -> swinging deck!) */
  private renderSwingingPlatforms(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, style: BiomeStyle): void {
    const swingChainSpr = style.swingChain;
    const swingDeckSpr = style.swingDeck;
    for (const sw of objects.swingingPlatforms) {
      const px = Math.floor(sw.pivotX - camX);
      const py = Math.floor(sw.pivotY - camY);
      const sx = Math.floor(sw.x - camX);
      const sy = Math.floor(sw.y - camY);
      if (px < -120 || px > SCREEN_WIDTH + 120) continue;
      for (let i = 0; i < sw.chainLinks; i++) {
        const t = i / sw.chainLinks;
        const lx = Math.floor(px + (sx - px) * t);
        const ly = Math.floor(py + (sy - py) * t);
        this.atlas.draw(ctx, swingChainSpr, 0, lx, ly);
      }
      this.atlas.draw(ctx, swingDeckSpr, 0, sx, sy);
    }
  }

  /** 0e. Solid Rocks */
  private renderRocks(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number): void {
    for (const rk of objects.rocks) {
      const sx = Math.floor(rk.x - camX);
      const sy = Math.floor(rk.y - camY);
      if (sx < -60 || sx > SCREEN_WIDTH + 60) continue;
      this.atlas.draw(ctx, 'spr_rock_ghz', 0, sx, sy - 16);
    }
  }

  /** 0f. Breakable Checkered / Temple Walls */
  private renderBreakableWalls(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, style: BiomeStyle): void {
    const breakWallSpr = style.breakWall;
    const breakWallFrame = style.breakWallFrame;
    for (const bw of objects.breakableWalls) {
      if (bw.broken) continue;
      const sx = Math.floor(bw.x - camX);
      const sy = Math.floor(bw.y - camY);
      if (sx < -40 || sx > SCREEN_WIDTH + 40) continue;
      this.atlas.draw(ctx, breakWallSpr, breakWallFrame, sx, sy - 32);
    }
  }

  /** 0g. Authentic 16-bit Animated Dash Pads (spr_dash_pad!) + Turbo Trigger Flash! */
  private renderDashPads(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number): void {
    for (const dp of objects.dashPads) {
      const sx = Math.floor(dp.x - camX);
      const sy = Math.floor(dp.y - camY);
      if (sx < -48 || sx > SCREEN_WIDTH + 48) continue;
      if (dp.cooldown > 0) {
        ctx.save();
        ctx.fillStyle = strobeOn(tick, 1) ? 'rgba(255, 224, 64, 0.35)' : 'rgba(80, 240, 255, 0.30)';
        ctx.fillRect(sx - 26, sy - 14, 52, 14);
        ctx.restore();
      }
      this.atlas.draw(ctx, 'spr_dash_pad', Math.floor(tick / 4) % 4, sx, sy, dp.dir);
    }
  }

  /** 0g2. Pinball / Biome-Themed Bumpers (crystal in Glacier, golden scarab in Desert, cyber in Neon, plasma in Fortress!) */
  private renderBumpers(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number, biome: BiomeId): void {
    for (const bp of objects.bumpers) {
      const sx = Math.floor(bp.x - camX);
      const sy = Math.floor(bp.y - camY);
      if (sx < -36 || sx > SCREEN_WIDTH + 36) continue;
      if (!drawBiomeBumper(ctx, biome, sx, sy, bp.hitTimer, tick)) {
        const frame = bp.hitTimer > 0 ? Math.min(3, 1 + Math.floor((16 - bp.hitTimer) / 4)) : 0;
        this.atlas.draw(ctx, 'spr_bumper', frame, sx, sy);
      }
    }
  }

  /** 0g3. Pushable Temple / Emerald Blocks (spr_pushable_block / spr_pushable_block_tsz) */
  private renderPushBlocks(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, style: BiomeStyle): void {
    const pushBlockSpr = style.pushBlock;
    for (const pb of objects.pushBlocks) {
      const sx = Math.floor(pb.x - camX);
      const sy = Math.floor(pb.y - camY);
      if (sx < -36 || sx > SCREEN_WIDTH + 36) continue;
      this.atlas.draw(ctx, pushBlockSpr, 0, sx, sy - 16);
    }
  }

  /** 0h. Underwater Air Bubblers & Rising Breathable Bubbles */
  private renderAirBubbles(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number): void {
    for (const ab of objects.airBubblers) {
      const sx = Math.floor(ab.x - camX);
      const sy = Math.floor(ab.y - camY);
      if (sx < -24 || sx > SCREEN_WIDTH + 24) continue;
      this.atlas.draw(ctx, 'spr_air_bubbler', Math.floor(tick / 10) % 2, sx, sy - 8);
    }
    for (const wb of objects.waterBubbles) {
      const sx = Math.floor(wb.x - camX);
      const sy = Math.floor(wb.y - camY);
      if (sx < -24 || sx > SCREEN_WIDTH + 24) continue;
      this.atlas.draw(ctx, 'spr_bubble', wb.big ? 5 : 1, sx, sy);
    }
  }

  /** 0i. Volcano Foundry Conveyor Belts */
  private renderConveyors(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number): void {
    for (const cv of objects.conveyors) {
      const left = Math.floor(cv.x - cv.width / 2 - camX);
      const top = Math.floor(cv.y - camY);
      if (left > SCREEN_WIDTH + 16 || left + cv.width < -16) continue;
      this.renderConveyor(ctx, left, top, cv.width, cv.scroll, cv.speed, tick);
    }
  }

  /** 0j. Volcano Foundry Flame Jets */
  private renderFlameJets(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number): void {
    for (const fj of objects.flameJets) {
      const sx = Math.floor(fj.x - camX);
      const sy = Math.floor(fj.y - camY);
      if (sx < -32 || sx > SCREEN_WIDTH + 32) continue;
      if (fj.laser) drawLaserGate(ctx, sx, sy, flameJetPhase(fj), flameJetHeight(fj), fj, tick);
      else this.renderFlameJet(ctx, sx, sy, flameJetPhase(fj), flameJetHeight(fj), fj, tick);
    }
  }

  /** 0k. Zone 4–8 gimmicks: anti-gravity fields, ice sheets, vines, quicksand, neon platforms */
  private renderZoneGimmicks(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number): void {
    for (const gz of objects.gravityZones) {
      const left = Math.floor(gz.x - gz.width / 2 - camX);
      if (left > SCREEN_WIDTH || left + gz.width < 0) continue;
      drawGravityZone(ctx, left, gz.width, tick);
    }
    for (const ice of objects.iceSheets) {
      const left = Math.floor(ice.x - ice.width / 2 - camX);
      if (left > SCREEN_WIDTH || left + ice.width < 0) continue;
      drawIceSheet(ctx, left, Math.floor(ice.y - camY), ice.width, tick);
    }
    for (const v of objects.vines) {
      const pxv = Math.floor(v.pivotX - camX);
      if (pxv < -200 || pxv > SCREEN_WIDTH + 200) continue;
      drawVine(ctx, pxv, Math.floor(v.pivotY - camY), Math.floor(v.x - camX), Math.floor(v.y - camY), tick);
    }
    this.renderQuicksands(ctx, objects, camX, camY, tick);
    for (const np of objects.neonPlatforms) {
      const left = Math.floor(np.x - np.width / 2 - camX);
      if (left > SCREEN_WIDTH || left + np.width < 0) continue;
      const hue = Math.floor(np.x / 64) % 2 === 0 ? 'pink' : 'cyan';
      drawNeonPlatform(ctx, left, Math.floor(np.y - camY), np.width, neonPlatformState(np), tick, hue);
    }
  }

  /** 1. Authentic Genesis Rings */
  private renderRings(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number): void {
    const ringFrame = Math.floor(tick / 8) % 4;
    for (const r of objects.rings) {
      if (r.collected) continue;
      if (r.scattered && r.life < 60 && !accessibility.reduceFlashes && tick % 6 < 3) continue;
      const sx = Math.floor(r.x - camX);
      const sy = Math.floor(r.y - camY);
      if (sx < -16 || sx > SCREEN_WIDTH + 16 || sy < -16 || sy > SCREEN_HEIGHT + 16) continue;
      this.atlas.draw(ctx, 'spr_ring', ringFrame, sx, sy);
    }
  }

  /** 1b. Hidden Giant Rings (Special Stage Portal!) */
  private renderGiantRings(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number): void {
    for (const gr of objects.giantRings) {
      const sx = Math.floor(gr.x - camX);
      const sy = Math.floor(gr.y - camY);
      if (sx < -48 || sx > SCREEN_WIDTH + 48) continue;
      if (!gr.collected) {
        this.atlas.draw(ctx, 'spr_giant_ring', Math.floor(tick / 7) % 4, sx, sy);
      } else if (gr.flashTimer > 0) {
        const f = Math.min(7, Math.floor((24 - gr.flashTimer) / 3));
        this.atlas.draw(ctx, 'spr_giant_ring_flash', f, sx, sy);
      }
    }
  }

  /** 2. Springs */
  private renderSprings(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number): void {
    for (const s of objects.springs) {
      const sx = Math.floor(s.x - camX);
      const sy = Math.floor(s.y - camY);
      if (sx < -48 || sx > SCREEN_WIDTH + 48) continue;
      const frame = s.animTimer > 0 ? Math.min(9, Math.floor((20 - s.animTimer) / 2) + 1) : 0;
      if (s.dir === 'up') {
        const spr = s.color === 'red' ? 'spr_spring_v_red' : 'spr_spring_v_yellow';
        this.atlas.draw(ctx, spr, frame, sx, sy - 8);
      } else if (s.dir === 'up_right') {
        const spr = s.color === 'red' ? 'spr_spring_d_red' : 'spr_spring_d_yellow';
        this.atlas.draw(ctx, spr, frame, sx, sy - 14);
      } else {
        const spr = s.color === 'red' ? 'spr_spring_h_red' : 'spr_spring_h_yellow';
        this.atlas.draw(ctx, spr, frame, sx, sy - 16);
      }
    }
  }

  /** 3. Spikes */
  private renderSpikes(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number): void {
    for (const sp of objects.spikes) {
      const sx = Math.floor(sp.x - camX);
      const sy = Math.floor(sp.y - camY);
      if (sx < -40 || sx > SCREEN_WIDTH + 40) continue;
      this.atlas.draw(ctx, 'spr_spikes_v', 0, sx, sy - 16);
    }
  }

  /** 4. Monitors */
  private renderMonitors(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number): void {
    for (const m of objects.monitors) {
      const sx = Math.floor(m.x - camX);
      const sy = Math.floor(m.y - camY);
      if (sx < -40 || sx > SCREEN_WIDTH + 40) continue;
      if (m.broken) {
        this.atlas.draw(ctx, 'spr_item_box_destroyed', 2, sx, sy - 15);
      } else {
        this.atlas.draw(ctx, 'spr_item_box', 0, sx, sy - 15);
        ctx.fillStyle = '#080c18';
        ctx.fillRect(sx - 8, sy - 27, 16, 14);
        const cardFrame = tick % 64 === 0 ? 0 : MONITOR_CARD_FRAME[m.kind];
        this.atlas.draw(ctx, 'spr_item_card', cardFrame, sx, sy - 19);
      }
    }
  }

  /** 5. Starpost Checkpoints */
  private renderCheckpoints(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number): void {
    for (const cp of objects.checkpoints) {
      const sx = Math.floor(cp.x - camX);
      const sy = Math.floor(cp.y - camY);
      if (sx < -40 || sx > SCREEN_WIDTH + 40) continue;
      if (!cp.activated) {
        this.atlas.draw(ctx, 'spr_star_post', 0, sx, sy - 24);
      } else {
        this.atlas.draw(ctx, 'spr_star_post', 1, sx, sy - 24);
        let lx = sx;
        let ly = sy - 56;
        if (cp.spinTimer && cp.spinTimer > 0) {
          const ang = (36 - cp.spinTimer) * 0.45;
          lx = sx + Math.sin(ang) * 11;
          ly = sy - 56 + (1 - Math.cos(ang)) * 11;
        }
        const lampFrame = blinkOn(tick, 8, 4) ? 0 : 1;
        this.atlas.draw(ctx, 'spr_star_post_lamp', lampFrame, lx, ly);

        // Spinning S3&K Star Ring Bonus Stage Portal (when activated with 25+ rings!)
        if (cp.bonusPortalTimer && cp.bonusPortalTimer > 0) {
          const portalY = sy - 68;
          const starFrame = Math.floor(tick / 3) % 4;
          const radius = 16 + Math.sin(tick * 0.14) * 2;
          for (let si = 0; si < 6; si++) {
            const ang = tick * 0.12 + (si * Math.PI * 2) / 6;
            const px = Math.round(sx + Math.cos(ang) * radius);
            const py = Math.round(portalY + Math.sin(ang) * radius * 0.65);
            this.atlas.draw(ctx, 'spr_star_post_star', (starFrame + si) % 4, px, py);
          }
        }
      }
    }
  }

  /** 6. Badniks (Moto Bug, Crabmeat, Buzz Bomber, Chopper, Coconuts, Newtron, Sol, Masher!) */
  private renderBadniks(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number, biome: BiomeId): void {
    for (const e of objects.enemies) {
      if (!e.alive) continue;
      const sx = Math.floor(e.x - camX);
      const sy = Math.floor(e.y - camY);
      if (sx < -60 || sx > SCREEN_WIDTH + 60) continue;
      const flip: 1 | -1 = e.vx > 0 ? -1 : 1;
      if (e.kind === 'motobug') {
        this.atlas.draw(ctx, 'spr_moto_bug', Math.floor(tick / 6), sx, sy, flip);
      } else if (e.kind === 'crabmeat') {
        if (e.aiState === 'fire') {
          this.atlas.draw(ctx, 'spr_crabmeat_fire', 0, sx, sy);
        } else if (e.aiState === 'hover') {
          this.atlas.draw(ctx, 'spr_crabmeat_idle', Math.floor(tick / 8) % 2, sx, sy);
        } else {
          this.atlas.draw(ctx, 'spr_crabmeat_move', Math.floor(tick / 7) % 3, sx, sy, flip);
        }
      } else if (e.kind === 'chopper') {
        this.atlas.draw(ctx, 'spr_chopper', Math.floor(tick / 6) % 2, sx, sy);
      } else if (e.kind === 'coconuts') {
        const cFlip: 1 | -1 = (e.facing ?? -1) > 0 ? -1 : 1;
        this.atlas.draw(ctx, 'spr_coconuts', Math.floor(tick / 10) % 2, sx, sy, cFlip);
        // Align arm cleanly to Coconuts' shoulder/chest (sy + 6..7) with windup (hover -> frame 2) then throw (fire -> 1..0)!
        if (e.aiState === 'hover') {
          this.atlas.draw(ctx, 'spr_coconuts_hand', 2, sx - cFlip * 2, sy + 6, cFlip);
        } else if (e.aiState === 'fire') {
          const hFrame = (e.aiTimer ?? 0) > 8 ? 1 : 0;
          this.atlas.draw(ctx, 'spr_coconuts_hand', hFrame, sx - cFlip * 6, sy + 7, cFlip);
        }
      } else if (e.kind === 'newtron') {
        const nFlip: 1 | -1 = (e.facing ?? -1) > 0 ? -1 : 1;
        let nFrame = 0;
        if (e.aiState === 'fire') {
          const elapsed = 32 - (e.aiTimer ?? 0);
          nFrame = elapsed < 12 ? 3 : elapsed < 20 ? 4 : elapsed < 26 ? 5 : 6;
        } else if (e.aiState === 'hover') {
          const elapsed = 24 - (e.aiTimer ?? 0);
          nFrame = elapsed < 8 ? 0 : elapsed < 16 ? 1 : 2;
        }
        // Use sleek Blue Newtron sprites in cool/tech biomes (ice, ruins, neon, fortress) & Green in organic zones!
        const useBlue = biome === 'ice' || biome === 'ruins' || biome === 'neon' || biome === 'fortress';
        const newtronSpr = useBlue ? 'spr_newtron_fire_blue' : 'spr_newtron_fire_green';
        ctx.save();
        if (e.aiState !== 'fire' && e.aiState !== 'hover') {
          ctx.globalAlpha = 0.65;
        }
        this.atlas.draw(ctx, newtronSpr, nFrame, sx, sy, nFlip);
        ctx.restore();
      } else if (e.kind === 'sol') {
        const sFlip: 1 | -1 = (e.facing ?? -1) > 0 ? -1 : 1;
        const fireFlip: 1 | -1 = Math.floor(tick / 4) % 2 === 0 ? 1 : -1;
        this.atlas.draw(ctx, 'spr_sol', 0, sx, sy, sFlip);
        for (let fi = 0; fi < 4; fi++) {
          const ang = e.phase * 1.15 + fi * (Math.PI / 2);
          const fx = Math.round(sx + Math.cos(ang) * 26);
          const fy = Math.round(sy + Math.sin(ang) * 26);
          this.atlas.draw(ctx, 'spr_sol_fireball', 0, fx, fy, fireFlip);
        }
      } else if (e.kind === 'masher') {
        const mFrame = (e.vy ?? 0) < 0 ? Math.floor(tick / 4) % 2 : 0;
        this.atlas.draw(ctx, 'spr_masher', mFrame, sx, sy);
      } else {
        const spr =
          e.aiState === 'fire'
            ? 'spr_buzz_bomber_fire'
            : e.aiState === 'hover'
              ? 'spr_buzz_bomber_hover'
              : 'spr_buzz_bomber_roam';
        this.atlas.draw(ctx, spr, Math.floor(tick / 4), sx, sy, flip);
      }
    }
  }

  /** 6b. Enemy & Boss Projectiles */
  private renderProjectiles(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number): void {
    for (const pr of objects.projectiles) {
      const sx = Math.floor(pr.x - camX);
      const sy = Math.floor(pr.y - camY);
      if (pr.skin) {
        drawSkinProjectile(ctx, pr, sx, sy, tick);
      } else if (pr.debris) {
        // Ceiling rock: dark basalt with a glowing crack, dust trail
        ctx.fillStyle = 'rgba(90, 60, 56, 0.5)';
        ctx.fillRect(sx - 2, sy - 13, 4, 4);
        ctx.save();
        ctx.filter = 'grayscale(0.7) brightness(0.75)';
        this.atlas.draw(ctx, 'spr_magma_bomb', 0, sx, sy, 1, tick * 0.08);
        ctx.restore();
      } else if (pr.magmaBomb) {
        // Smoke trail + tumbling molten rock
        ctx.fillStyle = 'rgba(70, 40, 40, 0.5)';
        ctx.fillRect(sx - 3, sy - 14, 6, 5);
        ctx.fillRect(sx - 2, sy - 20, 4, 4);
        this.atlas.draw(ctx, 'spr_magma_bomb', Math.floor(tick / 4) % 2, sx, sy, 1, tick * 0.15);
      } else if (pr.fireball) {
        const fireFlip: 1 | -1 = Math.floor(tick / 4) % 2 === 0 ? 1 : -1;
        this.atlas.draw(ctx, 'spr_sol_fireball', 0, sx, sy, fireFlip);
      } else if (pr.coconut) {
        this.atlas.draw(ctx, 'spr_cocontus_projectile', 0, sx, sy, 1, tick * 0.25);
      } else if (pr.plasmaBolt) {
        this.atlas.draw(ctx, 'spr_badnik_projectile', Math.floor(tick / 3) % 2, sx, sy);
      } else if (pr.crabOrb) {
        this.atlas.draw(ctx, 'spr_crabmeat_projectile', Math.floor(tick / 4) % 2, sx, sy);
      } else {
        this.atlas.draw(ctx, 'spr_buzz_bomber_projectile_flare', Math.floor(tick / 3) % 2, sx, sy);
      }
    }
  }

  /** 6c. Rescued Critters */
  private renderCritters(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number): void {
    for (const c of objects.critters) {
      const sx = Math.floor(c.x - camX);
      const sy = Math.floor(c.y - camY);
      const flip: 1 | -1 = c.vx < 0 ? 1 : -1;
      const frame = c.vy < 0 ? 1 : 2;
      this.atlas.draw(ctx, c.sprite, frame, sx, sy, flip);
    }
  }

  /** 6d. Mini-Boss (Multi-Phase Eggmobile Wrecking-Ball OR Giganorbi!) */
  private renderBoss(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number): void {
    if (objects.boss && objects.boss.state !== 'sleeping' && objects.boss.state !== 'defeated') {
      const b = objects.boss;
      const bx = Math.floor(b.x - camX);
      const by = Math.floor(b.y - camY);

      if (isZoneBossKind(b.kind)) {
        drawZoneBoss(ctx, this.atlas, b, camX, camY, tick);
      } else if (b.kind === 'eggmobile_hammer') {
        this.drawVulcanBoss(ctx, b, bx, by, camX, camY, tick);
      } else if (b.kind === 'eggmobile_flame') {
        // EGGMOBILE INFERNO: Volcano Foundry magma bomber + flamethrower
        const flip: 1 | -1 = b.facing === 1 ? -1 : 1;
        const dir = b.facing ?? -1;
        const fState = b.flameState ?? 'patrol';

        // Flamethrower jet (drawn behind the hull)
        if (b.state === 'active' && fState === 'blast') {
          const nearX = bx + dir * 34;
          const fy = by + INFERNO_FLAME_OFFSET_Y;
          for (let i = 0; i < INFERNO_FLAME_REACH; i += 4) {
            const t = i / INFERNO_FLAME_REACH;
            const wob = Math.round(Math.sin(tick * 0.6 + i * 0.35) * 2);
            const half = Math.round(5 + t * 7) + wob;
            const x = dir > 0 ? nearX + i : nearX - i - 4;
            ctx.fillStyle = t > 0.82 ? '#c02808' : '#e8400c';
            ctx.fillRect(x, fy - half, 4, half * 2);
            ctx.fillStyle = '#ff8c18';
            ctx.fillRect(x, fy - Math.max(1, half - 3), 4, Math.max(2, (half - 3) * 2));
            if (t < 0.7) {
              ctx.fillStyle = t < 0.3 ? '#fff0a0' : '#ffd860';
              ctx.fillRect(x, fy - 2, 4, 4);
            }
          }
        }

        // Under-hull flamethrower nozzle pod
        const nozzleX = bx + dir * 22;
        ctx.fillStyle = '#22242c';
        ctx.fillRect(bx - 14, by + 16, 28, 10);
        ctx.fillStyle = '#5c6274';
        ctx.fillRect(bx - 13, by + 17, 26, 3);
        ctx.fillStyle = '#f0b818';
        ctx.fillRect(bx - 13, by + 22, 26, 2);
        ctx.fillStyle = '#3c404c';
        ctx.fillRect(dir > 0 ? nozzleX : nozzleX - 12, by + 8, 12, 8);
        const charging = b.state === 'active' && fState === 'charge';
        const glow = fState === 'blast' && b.state === 'active' ? '#fff0a0' : charging && blinkOn(tick, 4, 2) ? '#ffd860' : '#c02808';
        ctx.fillStyle = glow;
        ctx.fillRect(dir > 0 ? nozzleX + 10 : nozzleX - 12, by + 9, 2, 6);
        if (charging) {
          // Gathering embers telegraph
          const r = 6 + ((tick >> 1) % 5);
          ctx.fillStyle = '#ff8c18';
          for (let k = 0; k < 4; k++) {
            const a = tick * 0.3 + k * (Math.PI / 2);
            ctx.fillRect(Math.round(nozzleX + dir * 14 + Math.cos(a) * r), Math.round(by + 12 + Math.sin(a) * r), 2, 2);
          }
        }

        // Rear thruster
        const flameLen = (Math.floor(tick / 3) % 2 === 0 ? 12 : 7) + (b.enraged ? 6 : 0);
        const exhaustX = bx + flip * 38;
        ctx.fillStyle = b.enraged ? '#ff3810' : '#ff9018';
        ctx.fillRect(flip > 0 ? exhaustX : exhaustX - flameLen, by + 6, flameLen, 6);
        ctx.fillStyle = '#fff080';
        ctx.fillRect(flip > 0 ? exhaustX : exhaustX - Math.floor(flameLen / 2), by + 7, Math.floor(flameLen / 2), 4);

        const hitFlash = hitFlashOn(b.hurtTimer, tick);
        const eggFrame = b.state === 'dying' || b.hurtTimer > 0 || b.enraged ? 2 : fState === 'blast' ? 1 : 0;
        this.atlas.drawEggmobileTinted(ctx, eggFrame, bx, by, 'inferno', flip, hitFlash);
      } else if (b.kind === 'eggmobile_laser') {
        // EGGMOBILE POSEIDON: Hydro Ruins Act 2 Plasma-Laser Boss!
        const floorSy = Math.floor(b.homeY + 112 - camY);
        const lx = Math.floor((b.laserX ?? b.x) - camX);

        if (b.state === 'active') {
          if (b.laserState === 'aim') {
            // Telegraph cyan vertical targeting sightline + charging energy orb!
            ctx.save();
            ctx.strokeStyle = strobeOn(tick) ? '#40f8ff' : '#ffffff';
            ctx.lineWidth = strobeOn(tick) ? 2 : 1;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(lx, by + 28);
            ctx.lineTo(lx, floorSy);
            ctx.stroke();
            ctx.setLineDash([]);
            // Crisp pixel-art raster charging orb (zero blurry ctx.arc!)
            const chargeR = Math.round(5 + ((28 - (b.laserTimer ?? 0)) % 8) * 0.9);
            for (let dy = -chargeR; dy <= chargeR; dy++) {
              const hw = Math.round(Math.sqrt(chargeR * chargeR - dy * dy));
              ctx.fillStyle = '#082048';
              ctx.fillRect(lx - hw - 1, by + 28 + dy, hw * 2 + 2, 1);
              ctx.fillStyle = '#40f8ff';
              ctx.fillRect(lx - hw, by + 28 + dy, hw * 2, 1);
            }
            const coreR = Math.max(2, Math.floor(chargeR * 0.5));
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(lx - coreR, by + 28 - coreR, coreR * 2, coreR * 2);
            ctx.restore();
          } else if (b.laserState === 'beam') {
            // Blazing multi-layer 16-bit Plasma Laser Beam!
            const beamH = Math.max(8, floorSy - (by + 24));
            const pulseW = strobeOn(tick, 1) ? 20 : 16;
            ctx.save();
            ctx.fillStyle = 'rgba(0, 196, 255, 0.72)';
            ctx.fillRect(lx - pulseW / 2, by + 24, pulseW, beamH);
            ctx.fillStyle = '#88f8ff';
            ctx.fillRect(lx - (pulseW - 6) / 2, by + 24, pulseW - 6, beamH);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(lx - 4, by + 24, 8, beamH);
            // Floor impact flare!
            const flare = !accessibility.reduceFlashes && strobeOn(tick, 1);
            ctx.fillStyle = flare ? '#ffffff' : '#60f0ff';
            ctx.beginPath();
            ctx.arc(lx, floorSy - 2, flare ? 15 : 11, Math.PI, 0);
            ctx.fill();
            ctx.restore();
          }
        }

        // Phase 2 Enraged Poseidon: twin golden-cyan plasma wing coils unfold on both flanks!
        if (b.enraged && b.state !== 'dying') {
          for (const s of [-1, 1] as const) {
            const wx = s < 0 ? bx - 46 : bx + 28;
            ctx.fillStyle = '#081838';
            ctx.fillRect(wx - 1, by - 14, 20, 22);
            ctx.fillStyle = '#185088';
            ctx.fillRect(wx, by - 13, 18, 20);
            ctx.fillStyle = '#ffd838';
            ctx.fillRect(wx + 1, by - 12, 16, 3);
            ctx.fillStyle = blinkOn(tick, 6, 3) ? '#ffffff' : '#40f8ff';
            ctx.fillRect(wx + 4, by - 5, 10, 4);
            ctx.fillRect(wx + 4, by + 1, 10, 3);
          }
        }

        // Under-hull Poseidon Plasma Turret pod
        ctx.fillStyle = '#081838';
        ctx.fillRect(bx - 13, by + 17, 26, 12);
        ctx.fillStyle = '#183858';
        ctx.fillRect(bx - 12, by + 18, 24, 10);
        ctx.fillStyle = '#ffd838';
        ctx.fillRect(bx - 12, by + 18, 24, 2);
        ctx.fillStyle = b.laserState === 'beam' ? '#ffffff' : '#40f0ff';
        ctx.fillRect(bx - 5, by + 24, 10, 4);

        const flip: 1 | -1 = b.facing === 1 ? -1 : 1;
        const flameLen = (Math.floor(tick / 3) % 2 === 0 ? 12 : 7) + (b.enraged ? 5 : 0);
        const exhaustX = bx + flip * 38;
        ctx.fillStyle = b.enraged ? '#ff3810' : '#30c8ff';
        ctx.fillRect(flip > 0 ? exhaustX : exhaustX - flameLen, by + 6, flameLen, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(flip > 0 ? exhaustX : exhaustX - Math.floor(flameLen / 2), by + 7, Math.floor(flameLen / 2), 4);

        const hitFlash = hitFlashOn(b.hurtTimer, tick);
        const eggFrame = b.state === 'dying' || b.hurtTimer > 0 || b.enraged ? 2 : b.laserState === 'beam' ? 1 : 0;
        this.atlas.drawEggmobileTinted(ctx, eggFrame, bx, by, 'blizzard', flip, hitFlash);
      } else if (b.kind === 'eggmobile') {
        const links = b.chainLinks ?? 4;
        const ballSx = Math.floor((b.ballX ?? b.x) - camX);
        const ballSy = Math.floor((b.ballY ?? b.y + 20 + links * 16) - camY);

        // Draw swinging steel chain + heavy checkered Wrecking Ball (unless dying!)
        if (b.state !== 'dying') {
          const winchY = by + 26;
          for (let i = 0; i < links; i++) {
            const t = i / links;
            const lx = Math.floor(bx + (ballSx - bx) * t);
            const ly = Math.floor(winchY + (ballSy - winchY) * t);
            this.atlas.draw(ctx, 'spr_platform_swing_ghz_chain', 0, lx, ly);
          }
          this.atlas.draw(ctx, 'spr_wrecking_ball', 0, ballSx, ballSy);
        }

        // Animated jet exhaust flame behind Eggmobile rear thruster nozzle
        const flip: 1 | -1 = b.facing === 1 ? -1 : 1;
        const flameLen = (Math.floor(tick / 3) % 2 === 0 ? 12 : 7) + (b.enraged ? 5 : 0);
        const exhaustX = bx + flip * 38;
        ctx.fillStyle = b.enraged ? '#ff3810' : '#ff9018';
        ctx.fillRect(flip > 0 ? exhaustX : exhaustX - flameLen, by + 6, flameLen, 6);
        ctx.fillStyle = '#fff080';
        ctx.fillRect(flip > 0 ? exhaustX : exhaustX - Math.floor(flameLen / 2), by + 7, Math.floor(flameLen / 2), 4);

        const hitFlash = hitFlashOn(b.hurtTimer, tick);
        const eggFrame = b.state === 'dying' || b.hurtTimer > 0 || b.enraged ? 2 : b.diveTimer > 0 ? 1 : 0;
        if (hitFlash) {
          ctx.save();
          ctx.filter = 'brightness(3.5) contrast(0.5)';
          this.atlas.draw(ctx, 'spr_eggmobile', eggFrame, bx, by, flip);
          ctx.restore();
        } else {
          this.atlas.draw(ctx, 'spr_eggmobile', eggFrame, bx, by, flip);
        }
      } else {
        const orbitR = b.enraged ? 46 + Math.sin(b.phase * 4) * 8 : 46;
        if (b.state !== 'dying') {
          if (b.enraged) {
            // Phase 2 Giganorbi crimson-gold overdrive pulse ring!
            for (let k = 0; k < 8; k++) {
              const a = tick * 0.16 + (k * Math.PI) / 4;
              ctx.fillStyle = (k + (accessibility.reduceFlashes ? 0 : tick >> 1)) % 2 === 0 ? '#ff3820' : '#ffe848';
              ctx.fillRect(Math.round(bx + Math.cos(a) * 34) - 1, Math.round(by + Math.sin(a) * 28) - 1, 3, 3);
            }
          }
          for (let i = 0; i < b.spikeCount; i++) {
            const ang = b.spikeOrbitAngle + (i * Math.PI * 2) / b.spikeCount;
            const depth = Math.sin(ang);
            if (depth <= 0) {
              this.atlas.draw(
                ctx,
                'spr_giganorbi_spike',
                2,
                Math.floor(bx + Math.cos(ang) * orbitR),
                Math.floor(by + depth * 18)
              );
            }
          }
        }

        if (b.state === 'dying') {
          this.atlas.draw(ctx, 'spr_giganorbi_defeated', Math.floor(tick / 5) % 4, bx, by);
        } else {
          const hitFlash = hitFlashOn(b.hurtTimer, tick);
          const bodyFrame = b.hurtTimer > 0 || b.enraged ? 2 : b.diveTimer > 0 ? 1 : 0;
          if (hitFlash) {
            ctx.save();
            ctx.filter = 'brightness(3.5) contrast(0.5)';
            this.atlas.draw(ctx, 'spr_giganorbi', bodyFrame, bx, by);
            ctx.restore();
          } else {
            this.atlas.draw(ctx, 'spr_giganorbi', bodyFrame, bx, by);
          }
        }

        if (b.state !== 'dying') {
          for (let i = 0; i < b.spikeCount; i++) {
            const ang = b.spikeOrbitAngle + (i * Math.PI * 2) / b.spikeCount;
            const depth = Math.sin(ang);
            if (depth > 0) {
              this.atlas.draw(
                ctx,
                'spr_giganorbi_spike',
                depth > 0.6 ? 0 : 1,
                Math.floor(bx + Math.cos(ang) * orbitR),
                Math.floor(by + depth * 18)
              );
            }
          }
        }
      }
    }
  }

  /** 6e. End-of-Act-2 Animal Capsule */
  private renderCapsule(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number): void {
    if (objects.capsule) {
      const cap = objects.capsule;
      const sx = Math.floor(cap.x - camX);
      const sy = Math.floor(cap.y - camY);
      if (sx > -80 && sx < SCREEN_WIDTH + 80) {
        const btnOffset = cap.opened ? 8 : 0;
        this.atlas.draw(ctx, 'spr_capsule_button', 0, sx, sy - 66 + btnOffset);
        this.atlas.draw(ctx, 'spr_capsule', 0, sx, sy - 33);
        if (!cap.opened) {
          this.atlas.draw(ctx, 'spr_capsule_gate', 0, sx, sy - 38);
        } else if (cap.openTimer < 18) {
          this.atlas.draw(ctx, 'spr_capsule_gate', Math.min(2, Math.floor(cap.openTimer / 6)), sx, sy - 38);
        }
      }
    }
  }

  /** 7. Authentic Spinning Goal Signpost */
  private renderSignpost(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number, character: CharacterId): void {
    if (objects.signpost && !objects.signpost.hidden) {
      const sg = objects.signpost;
      const sx = Math.floor(sg.x - camX);
      const sy = Math.floor(sg.y - camY);
      const heroSign =
        character === 'tails'
          ? 'spr_sign_post_tails'
          : character === 'knuckles'
            ? 'spr_sign_post_knuckles'
            : 'spr_sign_post_sonic';
      if (sg.falling || sg.spinTimer > 0) {
        const elapsed = sg.falling ? tick : 110 - sg.spinTimer;
        const spinStep = Math.floor(elapsed / (sg.falling || sg.spinTimer > 40 ? 2 : 4));
        const cycle = spinStep % 8;
        if (cycle < 4) {
          this.atlas.draw(ctx, 'spr_sign_post', cycle, sx, sy - 24);
        } else {
          this.atlas.draw(ctx, heroSign, cycle - 4, sx, sy - 24);
        }
      } else if (sg.triggered) {
        this.atlas.draw(ctx, heroSign, 0, sx, sy - 24);
      } else {
        this.atlas.draw(ctx, 'spr_sign_post', 0, sx, sy - 24);
      }
    }
  }

  private renderPlayer(
    ctx: CanvasRenderingContext2D,
    player: Player,
    anim: { sprite: SonicAnimName; frame: number },
    camX: number,
    camY: number,
    tick: number
  ): void {
    // «Riduci lampi»: l'eroe invulnerabile resta semitrasparente invece di lampeggiare.
    if (accessibility.reduceFlashes && !player.dead && player.invulnTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      this.renderPlayerSprite(ctx, player, anim, camX, camY, tick);
      ctx.restore();
    } else {
      this.renderPlayerSprite(ctx, player, anim, camX, camY, tick);
    }
  }

  private renderPlayerSprite(
    ctx: CanvasRenderingContext2D,
    player: Player,
    anim: { sprite: SonicAnimName; frame: number },
    camX: number,
    camY: number,
    tick: number
  ): void {
    // Speed Shoes / Flame Dash / Super Sonic translucent afterimages (CRAM palette-swapped, zero sepia blur!)
    if (!player.dead && player.afterimages.length > 0) {
      ctx.save();
      const ghostPhase = (((tick >> 2) + 2) % 4) as 0 | 1 | 2 | 3;
      for (let i = 0; i < player.afterimages.length; i++) {
        const g = player.afterimages[i];
        ctx.globalAlpha = 0.14 + (i / player.afterimages.length) * 0.28;
        if (player.isSuper && player.character === 'sonic') {
          this.atlas.drawSuper(ctx, g.sprite, g.frame, Math.floor(g.x - camX), Math.floor(g.y - camY) - 1, ghostPhase, g.facing, g.angle);
        } else {
          this.atlas.draw(ctx, g.sprite, g.frame, Math.floor(g.x - camX), Math.floor(g.y - camY) - 1, g.facing, g.angle);
        }
      }
      ctx.restore();
    }

    if (!player.dead && player.invulnTimer > 0 && !accessibility.reduceFlashes && Math.floor(tick / 2) % 2 === 0) {
      return;
    }

    const sx = Math.floor(player.x - camX);
    const sy = Math.floor(player.y - camY);

    const isBall = player.rolling || player.jumping || player.spindashing;
    let rotRad = 0;
    if (!player.dead && player.superFlying) {
      rotRad = Math.max(-0.34, Math.min(0.34, player.ysp * 0.055)) * player.facing;
    } else if (!player.dead && !isBall && !player.hurt && !player.flying && !player.gliding && !player.climbing && player.visualAngle !== 0) {
      if (player.visualAngle > 8 && player.visualAngle < 248) {
        rotRad = -byteAngleToRad(player.visualAngle);
      }
    }

    if (!player.dead && player.skimmingWater) {
      this.atlas.draw(
        ctx,
        'spr_water_trail',
        Math.floor(tick / 3) % 5,
        sx,
        sy + player.heightRadius,
        player.facing
      );
    }

    if (!player.dead && player.spindashing) {
      this.atlas.draw(
        ctx,
        'spr_spin_dash_dust',
        Math.floor(tick / 2),
        sx - player.facing * 6,
        sy + player.heightRadius,
        player.facing
      );
    }

    let drawY = sy - 1;
    if (player.character === 'tails') {
      if (player.flying || player.hurt || player.dead || player.rolling || player.jumping) {
        drawY = sy;
      } else {
        drawY = sy - 1;
      }
    }

    // Tails separate animated Twin Fox Tails / Official 16-bit Helicopter Rotor (`spr_tails_tail_fly`)!
    if (player.character === 'tails' && !player.dead && !player.hurt) {
      if (player.flying) {
        const flyFrame = Math.floor(tick / (player.flyTired ? 4 : 2)) % 2; // non è un lampo: la coda gira
        this.atlas.draw(ctx, 'spr_tails_tail_fly', flyFrame, sx, drawY, player.facing);
      } else if (player.spindashing || player.rolling || player.jumping) {
        this.atlas.draw(ctx, 'spr_tails_tail', Math.floor(tick / 3) % 4, sx, drawY, player.facing);
      } else if (Math.abs(player.gsp) < 0.25 && !player.pushing) {
        this.atlas.draw(ctx, 'spr_tails_tail_idle', Math.floor(tick / 6) % 5, sx, drawY, player.facing, rotRad);
      } else {
        this.atlas.draw(ctx, 'spr_tails_tail', Math.floor(tick / 3) % 4, sx, drawY, player.facing, rotRad);
      }
    }

    // Super Sonic: Pixel-Exact Mega Drive CRAM Golden Palette Swap (skin/shoes/gloves intact, ruby eyes!)
    if (player.isSuper && !player.dead && player.character === 'sonic') {
      // Crisp pixel-snapped golden aura sparks during Super Flight / Super Dash!
      if (player.superFlying || player.superDashTimer > 0) {
        const auraR = player.superDashTimer > 0 ? 22 + (tick % 3) * 2 : 18 + (tick % 4 < 2 ? 1 : 0);
        const count = player.superDashTimer > 0 ? 12 : 8;
        for (let k = 0; k < count; k++) {
          const a = tick * 0.22 + (k * Math.PI * 2) / count;
          const ax = Math.round(sx + Math.cos(a) * auraR);
          const ay = Math.round(sy + Math.sin(a) * auraR);
          ctx.fillStyle = (k + (accessibility.reduceFlashes ? 0 : tick >> 1)) % 2 === 0 ? '#ffffff' : '#ffe848';
          ctx.fillRect(ax - 1, ay - 1, player.superDashTimer > 0 ? 3 : 2, player.superDashTimer > 0 ? 3 : 2);
        }
      }
      // During transform: frames 0..3 stay classic blue, frame 4 pure white burst, frames 5+ golden CRAM!
      if (player.superTransformTimer > 0 && anim.sprite === 'spr_sonic_transform') {
        if (anim.frame <= 3) {
          this.atlas.draw(ctx, anim.sprite, anim.frame, sx, drawY, player.facing, rotRad);
        } else if (anim.frame === 4) {
          this.atlas.drawSuper(ctx, anim.sprite, anim.frame, sx, drawY, 'flash', player.facing, rotRad);
        } else {
          const superPhase = ((tick >> 2) % 4) as 0 | 1 | 2 | 3;
          this.atlas.drawSuper(ctx, anim.sprite, anim.frame, sx, drawY, superPhase, player.facing, rotRad);
        }
      } else {
        const superPhase = ((tick >> 2) % 4) as 0 | 1 | 2 | 3;
        const drawn = this.atlas.drawSuper(ctx, anim.sprite, anim.frame, sx, drawY, superPhase, player.facing, rotRad);
        if (!drawn) {
          ctx.fillStyle = '#ffdb24';
          ctx.fillRect(sx - 10, sy - 16, 20, 32);
        }
      }
    } else {
      const drawn = this.atlas.draw(ctx, anim.sprite, anim.frame, sx, drawY, player.facing, rotRad);
      if (!drawn) {
        ctx.fillStyle = player.character === 'tails' ? '#ff9800' : player.character === 'knuckles' ? '#e01828' : '#1850e8';
        ctx.fillRect(sx - 10, sy - 16, 20, 32);
      }
    }

    if (player.dead) return;

    // Underwater drowning countdown bubble (5..4..3..2..1) floating right above Sonic!
    if (player.drownCountdown > 0 && player.underwater) {
      const frameIdx = Math.max(0, Math.min(4, 5 - player.drownCountdown));
      this.atlas.draw(ctx, 'spr_countdown_bubble', frameIdx, sx, sy - 30);
    }

    // Insta-Shield: attivo 14 fotogrammi, se ne vedono i primi 6 (SPG); il cerchio arriva al raggio 24
    const instaAge = PHYS.INSTA_SHIELD_FRAMES - player.instaShieldTimer;
    if (player.instaShieldTimer > 0 && instaAge < PHYS.INSTA_SHIELD_ANIM_FRAMES) {
      ctx.save();
      ctx.strokeStyle = blinkOn(player.instaShieldTimer + 1, 2, 1) ? '#90e8ff' : '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 19 + instaAge, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (player.shield === 'flame') {
      if (player.flameDashTimer > 0) {
        this.atlas.draw(ctx, 'spr_shield_fire_dash', Math.floor(tick / 2), sx, sy, player.facing);
      } else {
        this.atlas.draw(ctx, 'spr_shield_fire', Math.floor(tick / 3), sx, sy);
      }
    } else if (player.shield === 'bubble') {
      if (player.bubbleDropping) {
        this.atlas.draw(ctx, 'spr_shield_bubble_drop', Math.floor(tick / 2), sx, sy);
      } else if (player.bubbleBounceTimer > 0 && !player.grounded) {
        this.atlas.draw(ctx, 'spr_shield_bubble_bounce', Math.floor(tick / 3), sx, sy);
      } else {
        this.atlas.draw(ctx, 'spr_shield_bubble', Math.floor(tick / 4), sx, sy);
      }
    } else if (player.shield === 'lightning') {
      this.atlas.draw(ctx, 'spr_shield_lightning', Math.floor(tick / 3) % 18, sx, sy);
    }

    if (player.invincibilityTimer > 0) {
      for (let i = 0; i < 4; i++) {
        const a = tick * 0.24 + (i * Math.PI) / 2;
        const ox = sx + Math.cos(a) * 22;
        const oy = sy + Math.sin(a) * 22;
        this.atlas.draw(ctx, 'spr_shield_sparkle', Math.floor(tick / 3) + i, ox, oy);
      }
    }
  }

  /**
   * Deterministic, zero-allocation 16-bit atmospheric weather & ambient particles for each biome.
   */
  private renderBiomeWeather(
    ctx: CanvasRenderingContext2D,
    biome: BiomeId,
    theme: 'morning' | 'sunset',
    camX: number,
    camY: number,
    tick: number
  ): void {
    const wrap = (v: number, m: number) => ((Math.floor(v) % m) + m) % m;
    if (biome === 'ice') {
      // Frost Glacier: falling snowflakes (Act 2 sunset intensifies into brisk diagonal blizzard!)
      const count = theme === 'sunset' ? 36 : 22;
      const windX = theme === 'sunset' ? -2.2 : -0.7;
      const fallY = theme === 'sunset' ? 1.8 : 1.05;
      for (let i = 0; i < count; i++) {
        const seedX = (i * 97 + 13) % SCREEN_WIDTH;
        const seedY = (i * 53 + 29) % SCREEN_HEIGHT;
        const spd = 0.75 + (i % 3) * 0.35;
        const x = wrap(seedX - camX * 0.35 + tick * windX * spd + Math.sin(tick * 0.04 + i) * 4, SCREEN_WIDTH);
        const y = wrap(seedY - camY * 0.25 + tick * fallY * spd, SCREEN_HEIGHT);
        ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#b8f0ff';
        const sz = i % 4 === 0 ? 2 : 1;
        ctx.fillRect(x, y, sz, sz);
      }
    } else if (biome === 'foundry') {
      // Volcano Foundry: glowing embers rising from the magma depths!
      for (let i = 0; i < 22; i++) {
        const seedX = (i * 83 + 19) % SCREEN_WIDTH;
        const seedY = (i * 61 + 7) % SCREEN_HEIGHT;
        const spd = 0.65 + (i % 3) * 0.3;
        const x = wrap(seedX - camX * 0.3 + Math.sin(tick * 0.05 + i * 1.7) * 8, SCREEN_WIDTH);
        const y = wrap(seedY - camY * 0.2 - tick * spd, SCREEN_HEIGHT);
        ctx.fillStyle = !blinkOn(tick + i * 5 + 8, 12, 8) ? '#fff498' : i % 2 === 0 ? '#ff8818' : '#ff4010';
        ctx.fillRect(x, y, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
      }
    } else if (biome === 'neon') {
      // Neon Metropolis: sleek diagonal cyber-neon rain streaks!
      for (let i = 0; i < 24; i++) {
        const seedX = (i * 71 + 11) % SCREEN_WIDTH;
        const seedY = (i * 47 + 23) % SCREEN_HEIGHT;
        const x = wrap(seedX - camX * 0.4 - tick * 1.6, SCREEN_WIDTH);
        const y = wrap(seedY - camY * 0.2 + tick * 4.2, SCREEN_HEIGHT);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(60, 240, 255, 0.45)' : 'rgba(255, 74, 216, 0.42)';
        ctx.fillRect(x, y, 1, 5);
        ctx.fillRect(x - 1, y + 4, 1, 3);
      }
    } else if (biome === 'jungle') {
      // Verdant Jungle: bobbing golden-lime canopy fireflies & pollen motes!
      for (let i = 0; i < 16; i++) {
        const seedX = (i * 103 + 31) % SCREEN_WIDTH;
        const seedY = (i * 41 + 17) % SCREEN_HEIGHT;
        const x = wrap(seedX - camX * 0.3 + Math.sin(tick * 0.025 + i * 2.1) * 14, SCREEN_WIDTH);
        const y = wrap(seedY - camY * 0.25 + Math.cos(tick * 0.032 + i * 1.4) * 10, SCREEN_HEIGHT);
        const glow = Math.sin(tick * 0.1 + i * 1.3) > 0.1;
        ctx.fillStyle = glow ? '#e8ff68' : 'rgba(136, 232, 80, 0.5)';
        ctx.fillRect(x, y, glow ? 2 : 1, glow ? 2 : 1);
      }
    } else if (biome === 'desert') {
      // Mirage Desert: sweeping golden sand-gust streaks across the dunes!
      for (let i = 0; i < 14; i++) {
        const seedX = (i * 91 + 7) % SCREEN_WIDTH;
        const seedY = (i * 59 + 19) % SCREEN_HEIGHT;
        const x = wrap(seedX - camX * 0.45 - tick * (2.6 + (i % 3) * 0.8), SCREEN_WIDTH);
        const y = wrap(seedY - camY * 0.2 + Math.sin(tick * 0.04 + i) * 3, SCREEN_HEIGHT);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 144, 0.48)' : 'rgba(232, 176, 88, 0.36)';
        ctx.fillRect(x, y, 6 + (i % 4) * 3, 1);
      }
    } else if (biome === 'fortress') {
      // Orbital Fortress: drifting plasma motes + rare subtle orbital lightning pulse!
      for (let i = 0; i < 16; i++) {
        const seedX = (i * 89 + 5) % SCREEN_WIDTH;
        const seedY = (i * 67 + 13) % SCREEN_HEIGHT;
        const x = wrap(seedX - camX * 0.25 - tick * 0.5, SCREEN_WIDTH);
        const y = wrap(seedY - camY * 0.25 + Math.sin(tick * 0.04 + i) * 4, SCREEN_HEIGHT);
        ctx.fillStyle = i % 3 === 0 ? '#a8c8ff' : '#ff6870';
        ctx.fillRect(x, y, 1, 1);
      }
      if (tick % 300 >= 296 && !accessibility.reduceFlashes) {
        ctx.fillStyle = 'rgba(160, 210, 255, 0.09)';
        ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
      }
    } else if (biome === 'ruins') {
      // Hydro Ruins: mystic shimmering temple dust motes
      for (let i = 0; i < 12; i++) {
        const seedX = (i * 107 + 23) % SCREEN_WIDTH;
        const seedY = (i * 53 + 11) % SCREEN_HEIGHT;
        const x = wrap(seedX - camX * 0.25 + Math.sin(tick * 0.02 + i) * 6, SCREEN_WIDTH);
        const y = wrap(seedY - camY * 0.25 - tick * 0.25, SCREEN_HEIGHT);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(128, 240, 255, 0.55)' : 'rgba(255, 224, 112, 0.45)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  private renderParticles(
    ctx: CanvasRenderingContext2D,
    particles: Particle[],
    camX: number,
    camY: number
  ): void {
    for (const p of particles) {
      const sx = Math.floor(p.x - camX);
      const sy = Math.floor(p.y - camY);
      if (p.kind === 'card' && p.sprite) {
        this.atlas.draw(ctx, p.sprite, p.fixedFrame ?? 0, sx, sy);
      } else if (p.kind === 'sprite' && p.sprite) {
        const elapsed = (p.maxLife ?? p.life) - p.life;
        const frame = (p.startFrame ?? 0) + Math.floor(elapsed / (p.frameDelay ?? 4));
        this.atlas.draw(ctx, p.sprite, frame, sx, sy, p.facing ?? 1);
      } else if (p.kind === 'debris') {
        ctx.fillStyle = '#381404';
        ctx.fillRect(sx - p.size / 2 - 1, sy - p.size / 2 - 1, p.size + 2, p.size + 2);
        ctx.fillStyle = p.color;
        ctx.fillRect(sx - p.size / 2, sy - p.size / 2, p.size, p.size);
        ctx.fillStyle = '#f8c058';
        ctx.fillRect(sx - p.size / 2, sy - p.size / 2, p.size, 2);
      } else if (p.kind === 'score') {
        this.atlas.drawSmallText(ctx, p.text ?? '100', sx, sy - 4, '#fff068', 'center');
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(sx - p.size / 2, sy - p.size / 2, p.size, p.size);
      }
    }
  }

  private drawGenesisLargeText(
    ctx: CanvasRenderingContext2D,
    text: string,
    centerX: number,
    centerY: number,
    scale = 1
  ): void {
    const spr = this.atlas.get('spr_font_large');
    const upper = text.toUpperCase();
    if (!spr) {
      ctx.font = 'bold 16px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';
      ctx.fillText(upper, centerX + 2, centerY + 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(upper, centerX, centerY + 4);
      ctx.textAlign = 'left';
      return;
    }

    const step = Math.round(19.5 * scale);
    const totalW = upper.length * step;
    let x = Math.round(centerX - totalW / 2 + step / 2);

    ctx.save();
    for (let i = 0; i < upper.length; i++) {
      const code = upper.charCodeAt(i);
      if (code >= 65 && code <= 90) {
        const f = code - 65;
        const dw = Math.round(spr.width * scale);
        const dh = Math.round(spr.height * scale);
        ctx.drawImage(
          spr.img,
          f * spr.width,
          0,
          spr.width,
          spr.height,
          Math.round(x - dw / 2),
          Math.round(centerY - dh / 2),
          dw,
          dh
        );
      }
      x += step;
    }
    ctx.restore();
  }

  private drawGenesisDigits(ctx: CanvasRenderingContext2D, str: string, rightX: number, centerY: number): void {
    const spr = this.atlas.get('spr_font_digits');
    if (!spr) {
      ctx.font = 'bold 11px "Courier New", monospace';
      ctx.fillStyle = '#081020';
      ctx.fillText(str, rightX - str.length * 7 + 1, centerY + 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(str, rightX - str.length * 7, centerY + 4);
      return;
    }

    const charW = 8;
    let x = rightX - (str.length - 1) * charW;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      let frame = -1;
      if (ch >= '0' && ch <= '9') frame = ch.charCodeAt(0) - 48;
      else if (ch === ':') frame = 10;
      else if (ch === "'") frame = 11;
      else if (ch === '"') frame = 12;
      if (frame >= 0) {
        this.atlas.draw(ctx, 'spr_font_digits', frame, x, centerY);
      }
      x += charW;
    }
  }

  private renderHUD(
    ctx: CanvasRenderingContext2D,
    score: number,
    rings: number,
    lives: number,
    timeFrames: number,
    tick: number,
    player: Player,
    emeralds: number,
    oneUpTimer: number,
    objects: LevelObjects,
    bossRushInfo: BossRushHudInfo | null = null
  ): void {
    const totalSecs = Math.floor(timeFrames / 60);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    const cs = Math.floor(((timeFrames % 60) / 60) * 100);
    const timeStr = `${mins}:${secs.toString().padStart(2, '0')}:${cs.toString().padStart(2, '0')}`;

    this.atlas.draw(ctx, 'spr_gui_hud_score', 0, 16 + 19, 14);
    this.drawGenesisDigits(ctx, score.toString(), 114, 14);

    this.atlas.draw(ctx, 'spr_gui_hud_time', 0, 16 + 15, 30);
    this.drawGenesisDigits(ctx, timeStr, 114, 30);

    const ringsFlash = rings === 0 && Math.floor(tick / 12) % 2 === 0 ? 1 : 0;
    this.atlas.draw(ctx, 'spr_gui_hud_rings', ringsFlash, 16 + 19, 46);
    this.drawGenesisDigits(ctx, rings.toString(), 114, 46);

    const livesFrame = player.character === 'tails' ? 1 : player.character === 'knuckles' ? 2 : 0;
    this.atlas.draw(ctx, 'spr_gui_hud_lives', livesFrame, 16 + 24, SCREEN_HEIGHT - 16);
    this.drawGenesisDigits(ctx, lives.toString(), 62, SCREEN_HEIGHT - 12);

    if (oneUpTimer > 0 && blinkOn(tick, 8, 4)) {
      this.atlas.drawSmallText(ctx, '1UP!', 77, SCREEN_HEIGHT - 18, '#68ff78', 'left');
    }

    let badgeY = 10;
    const drawBadge = (label: string, col: string) => {
      this.atlas.drawSmallText(ctx, label, SCREEN_WIDTH - 10, badgeY, col, 'right');
      badgeY += 11;
    };
    if (player.isSuper) {
      drawBadge(
        player.superFlying ? 'SUPER FLIGHT!' : 'SUPER SONIC',
        blinkOn(tick, 12, 6) ? '#ffe848' : '#ffffff'
      );
      if (player.superFlying) {
        drawBadge('SALTA:DASH GIU+S:GIU', '#fff0a0');
      } else if (!player.grounded) {
        drawBadge('SALTA: VOLA!', '#fff0a0');
      }
    } else if (player.character === 'sonic' && emeralds >= 3 && rings >= 50) {
      drawBadge('SUPER: SALTA X2!', '#ffe848');
    }
    if (player.shield !== 'none') {
      const label =
        player.shield === 'flame'
          ? 'FLAME SHIELD'
          : player.shield === 'bubble'
            ? 'BUBBLE SHIELD'
            : 'LIGHTNING SHIELD';
      const col =
        player.shield === 'flame' ? '#ff8020' : player.shield === 'bubble' ? '#48d0ff' : '#fff058';
      drawBadge(label, col);
    }
    if (player.carriedByTails) {
      drawBadge('TAILS CARRY!', '#ffb830');
    }
    if (player.peelOutCharging) {
      drawBadge('SUPER PEEL-OUT!', '#50f0ff');
    }
    if (player.speedShoesTimer > 0) {
      drawBadge('SPEED SHOES', '#ff4848');
    }
    if (player.invincibilityTimer > 0) {
      drawBadge('INVINCIBLE', '#ffff78');
    }

    if (objects.boss && (objects.boss.state === 'intro' || objects.boss.state === 'active')) {
      const b = objects.boss;
      const barW = 132;
      const bx = Math.floor(SCREEN_WIDTH / 2 - barW / 2);
      ctx.fillStyle = 'rgba(6, 12, 32, 0.84)';
      ctx.fillRect(bx - 4, 6, barW + 8, 22);
      ctx.strokeStyle = b.enraged && blinkOn(tick, 12, 6) ? '#ff3848' : '#ffd820';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - 4, 6, barW + 8, 22);

      this.atlas.drawSmallText(
        ctx,
        b.enraged ? `${b.name} *` : b.name,
        SCREEN_WIDTH / 2,
        9,
        b.enraged ? '#ff7868' : '#ffd820',
        'center'
      );

      const segW = Math.floor((barW - 4) / b.maxHp);
      for (let i = 0; i < b.maxHp; i++) {
        ctx.fillStyle = i < b.hp ? (b.enraged || b.hp <= 2 ? '#ff3030' : '#40e840') : '#283048';
        ctx.fillRect(bx + 2 + i * segW, 19, segW - 2, 5);
      }
    }

    if (bossRushInfo) {
      const secs = Math.floor(bossRushInfo.frames / 60);
      const mm = Math.floor(secs / 60);
      const ss = (secs % 60).toString().padStart(2, '0');
      const by = objects.boss && (objects.boss.state === 'intro' || objects.boss.state === 'active') ? 31 : 8;
      this.atlas.drawSmallText(
        ctx,
        `BOSS RUSH ${bossRushInfo.index + 1}/${bossRushInfo.total} ${mm}:${ss}`,
        Math.floor(SCREEN_WIDTH / 2),
        by,
        '#ffe848',
        'center'
      );
    }
  }

  private renderPauseMenu(
    ctx: CanvasRenderingContext2D,
    selectedIndex: number,
    muted: boolean,
    tick: number
  ): void {
    ctx.fillStyle = 'rgba(4, 10, 28, 0.72)';
    ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

    const cx = Math.floor(SCREEN_WIDTH / 2);
    ctx.fillStyle = '#0c183c';
    ctx.fillRect(cx - 104, 44, 208, 152);
    ctx.strokeStyle = '#ffd820';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 104, 44, 208, 152);

    this.drawGenesisLargeText(ctx, 'PAUSED', cx, 63, 0.85);

    const items = PAUSE_MENU_ITEMS.map((it) => (it === 'music' ? `MUSIC: ${muted ? 'OFF' : 'ON'}` : PAUSE_MENU_LABELS[it]));
    const ringFrame = Math.floor(tick / 6) % 4;
    ctx.textAlign = 'center';
    items.forEach((label, i) => {
      const y = 88 + i * 17;
      const active = i === selectedIndex;
      if (active) {
        this.atlas.draw(ctx, 'spr_ring', ringFrame, cx - 80, y - 3);
        this.atlas.draw(ctx, 'spr_ring', ringFrame, cx + 80, y - 3);
      }
      this.atlas.drawSmallText(ctx, label, cx, y - 6, active ? '#ffd820' : '#c8d8f0', 'center');
    });
    ctx.textAlign = 'left';
  }

  private renderTitleCard(
    ctx: CanvasRenderingContext2D,
    timer: number,
    actNumber: 1 | 2,
    zoneName: string,
    character: CharacterId,
    seamless = false
  ): void {
    let slide = 1;
    if (timer > 105) {
      slide = (130 - timer) / 25;
    } else if (timer < 30) {
      slide = timer / 30;
    }

    if (!seamless && timer > 95) {
      this.renderFadeOverlay(ctx, ((timer - 95) / 35) * 0.9, 'black');
    }

    const bannerY = Math.round(-240 + slide * 240);
    const ribbonCol =
      character === 'tails'
        ? '#e88808'
        : character === 'knuckles'
          ? '#c81828'
          : actNumber === 2
            ? '#1850c8'
            : '#d81020';
    ctx.fillStyle = ribbonCol;
    ctx.fillRect(58, bannerY, 58, 178);
    ctx.fillStyle = '#ffd820';
    ctx.fillRect(58, bannerY + 174, 58, 4);
    this.atlas.drawSmallText(ctx, character.toUpperCase(), 87, bannerY + 148, '#ffffff', 'center');
    this.atlas.drawSmallText(ctx, 'SPG 16B', 87, bannerY + 160, '#ffe868', 'center');

    const textX = Math.round(SCREEN_WIDTH + 140 - slide * (SCREEN_WIDTH / 2 + 115));
    this.drawGenesisLargeText(ctx, zoneName, textX, 92, 0.92);
    this.drawGenesisLargeText(ctx, 'ZONE', textX + 24, 118, 0.9);
    this.atlas.draw(ctx, 'spr_gui_act', actNumber - 1, textX + 86, 122);
  }

  private renderActClear(
    ctx: CanvasRenderingContext2D,
    tally: ActClearTallyState,
    actNumber: 1 | 2,
    character: CharacterId,
    tick: number
  ): void {
    // Classic Mega Drive celebration pause (~1.6s) so signpost/capsule & victory pose shine before the overlay slides in!
    const ACT_CLEAR_INTRO_DELAY = 95;
    if (tally.timer < ACT_CLEAR_INTRO_DELAY) return;
    const overlayT = tally.timer - ACT_CLEAR_INTRO_DELAY;
    const slide = Math.min(1, overlayT / 26);
    const cx = Math.floor(SCREEN_WIDTH / 2);

    ctx.fillStyle = `rgba(0, 8, 28, ${(0.68 * slide).toFixed(2)})`;
    ctx.fillRect(0, 44, SCREEN_WIDTH, 152);
    ctx.fillStyle = actNumber === 2 ? '#1850c8' : '#d81020';
    ctx.fillRect(0, 44, SCREEN_WIDTH, 3);
    ctx.fillStyle = '#ffd820';
    ctx.fillRect(0, 194, SCREEN_WIDTH, 3);

    const heroName = character === 'tails' ? 'TAILS' : character === 'knuckles' ? 'KNUCKLES' : 'SONIC';
    const topX = Math.round(-120 + slide * (cx + 120));
    const subX = Math.round(SCREEN_WIDTH + 120 - slide * (SCREEN_WIDTH - cx + 106));
    this.drawGenesisLargeText(ctx, `${heroName} GOT`, topX, 68, character === 'knuckles' ? 0.8 : 0.95);
    this.drawGenesisLargeText(ctx, 'THROUGH  ACT', subX - 16, 92, 0.85);
    this.atlas.draw(ctx, 'spr_gui_act', actNumber - 1, subX + 94, 90);

    const leftBadgeX = 114;
    const rightValX = 310;

    ctx.save();
    ctx.globalAlpha = slide;
    this.atlas.draw(ctx, 'spr_gui_results_time', 0, leftBadgeX + 41, 122);
    this.drawGenesisDigits(ctx, tally.timeBonus.toString(), rightValX, 122);

    this.atlas.draw(ctx, 'spr_gui_results_rings', 0, leftBadgeX + 41, 142);
    this.drawGenesisDigits(ctx, tally.ringBonus.toString(), rightValX, 142);

    this.atlas.draw(ctx, 'spr_gui_results_score', 0, leftBadgeX + 21, 166);
    this.drawGenesisDigits(ctx, tally.totalAdded.toString(), rightValX, 166);
    ctx.restore();

    if (tally.done && Math.floor(tick / 24) % 2 === 0) {
      const prompt = actNumber === 1 ? 'PRESS ENTER TO CONTINUE!' : 'ZONE CLEAR! PRESS ENTER!';
      this.atlas.drawSmallText(ctx, prompt, cx, 181, '#ffd820', 'center');
    } else if (!tally.done && overlayT >= 26) {
      this.atlas.drawSmallText(ctx, 'JUMP / ENTER: FAST FINISH', cx, 181, '#88d8ff', 'center');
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
    this.renderParallaxBackground(ctx, tick * 1.8, 12, tick, isGoodEnding ? 'sunset' : 'morning', 'emerald');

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
    this.drawGenesisLargeText(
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

  private renderDebug(
    ctx: CanvasRenderingContext2D,
    terrain: TerrainMap,
    player: Player,
    anim: { sprite: SonicAnimName; frame: number },
    camX: number,
    camY: number
  ): void {
    for (const s of player.debugSensors) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(s.x1 - camX, s.y1 - camY);
      ctx.lineTo(s.x2 - camX, s.y2 - camY);
      ctx.stroke();
    }

    ctx.strokeStyle = '#ffff00';
    ctx.strokeRect(
      player.x - player.widthRadius - camX,
      player.y - player.heightRadius - camY,
      player.widthRadius * 2,
      player.heightRadius * 2
    );

    ctx.strokeStyle = '#ff00ff';
    for (const sw of terrain.switchers) {
      ctx.strokeRect(sw.x - camX, sw.y - camY, sw.w, sw.h);
    }

    const modeNames = ['FLOOR', 'R_WALL', 'CEIL', 'L_WALL'];
    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillRect(SCREEN_WIDTH - 168, 24, 162, 116);
    ctx.font = '9px monospace';
    ctx.fillStyle = '#78ff98';
    const lines = [
      `CHR: ${player.character.toUpperCase()} ${player.isSuper ? 'SUP' : ''} ${player.underwater ? 'H2O' : ''}`,
      `POS: ${player.x.toFixed(1)}, ${player.y.toFixed(1)}`,
      `GSP: ${player.gsp.toFixed(3)}`,
      `VEL: ${player.xsp.toFixed(2)}, ${player.ysp.toFixed(2)}`,
      `ANG: ${player.angle} (${Math.round((player.angle / 256) * 360)}°)`,
      `MOD: ${modeNames[player.mode]}  LYR: ${player.layer === 0 ? 'A' : 'B'}`,
      `ANM: ${anim.sprite.replace(/^spr_[a-z]+_/, '')}#${anim.frame}`,
      `DRP: ${player.dropDashCharge}  AIR: ${Math.ceil(player.airTimer / 60)}s`,
    ];
    lines.forEach((l, i) => ctx.fillText(l, SCREEN_WIDTH - 162, 35 + i * 12));
  }
}
