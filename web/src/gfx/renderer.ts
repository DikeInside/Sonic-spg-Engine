import { SonicAnimName } from '../engine/animator';
import { PHYS, SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../engine/constants';
import { Camera } from '../engine/camera';
import { CharacterId, Player } from '../engine/player';
import { TerrainMap } from '../engine/terrain';
import { TILE, TileDef } from '../engine/tiles';
import { drawPlank, drawPlankRopes, stretchSlices } from './ledgeArt';
import { BiomeId, BiomeKey, baseBiome } from '../game/biome';
import {
  CAPSULE_BASE_HEIGHT,
  CAPSULE_BREAK_FRAME,
  CAPSULE_SHARDS,
  capsuleBroken,
  capsuleShake,
  capsuleShardPose,
} from '../game/capsuleBreak';
import { GhostSample } from '../game/ghost';
import { LevelData } from '../game/levelEmeraldCoast';
import {
  BackWallObj,
  BONUS_PORTAL_RISE,
  BossObj,
  CollapsingLedgeObj,
  PLANK_WIDTH,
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
  newtronAlpha,
  type EnemyObj,
  QUICKSAND_PIT_DEPTH,
} from '../game/objects';
import { isZoneBossKind } from '../game/zoneBosses';
import { BiomeStyle, biomeStyle } from './biomeStyle';
import { drawPluginBadniks, drawPluginGimmicks } from './pluginArt';
import { springSpriteName } from './springArt';
import { type RollHero, type RollView, heroRoll, heroTilt, rollScale, rollSprite, rollView } from './heroRollArt';
import { backdropHasWeather, drawBiomeWater, drawBiomeWeather, foamSprite, shadeOf, waterLookOf, weatherOf } from './biomeAtmosphere';
import { drawBiomeSky, ensureBiomeImages, pluginBiome } from './biomeImages';
import { drawBumper, drawFall, drawOwnBadnik, drawOwnShot, drawSolOrbit, isFall, ownScenery } from './biomeLooks';
import { drawZoneBoss } from './zoneBossArt';
import {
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
import { drawZoneBackdrop } from './zoneBackdrop';

const isZoneBiome = (b: BiomeId | undefined): b is ZoneBiome => (ZONE_BIOMES as readonly string[]).includes(b ?? '');
import { SpriteAtlas } from './pixelAtlas';
import { accessibility, blinkOn, hitFlashOn, strobeOn } from '../game/accessibility';
import { PAUSE_LAYOUT, PAUSE_MENU_ITEMS, PauseMenuItem } from '../game/menuPages';
import { MenuRenderer } from './menuRenderer';
// Tipi e misure dei menu: stanno in menuRenderer.ts, qui si riesportano per chi li importava dal renderer.
export * from './menuRenderer';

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

const PAUSE_MENU_LABELS: Record<PauseMenuItem, string> = {
  resume: 'RIPRENDI',
  restart: "RICOMINCIA L'ACT",
  music: 'SUONO',
  editor: "APRI NELL'EDITOR",
  levels: 'SCEGLI LIVELLO',
  menu: 'TORNA AL MENU',
};

export interface BossRushHudInfo {
  index: number;
  total: number;
  frames: number;
}

/**
 * Sopra quest'opacità il Newtron si disegna con il corpo intero; sotto, con il contorno a puntini (fotogramma 0 di
 * `spr_newtron_fire_*`), mentre compare o sparisce.
 */
export const NEWTRON_SOLID_ALPHA = 0.6;

/**
 * Fotogramma e opacità del Newtron. Fotogrammi dello sprite: 0 contorno a puntini, 1–2 corpo fermo, 3–5 sparo, 6
 * di nuovo a puntini (non si usa: finito il colpo resta intero). Nell'editor (`still`) è sempre intero e pieno.
 */
export function newtronPose(e: Pick<EnemyObj, 'aiState' | 'aiTimer' | 'cloakAlpha'>, still = false): { frame: number; alpha: number } {
  if (still) return { frame: 1, alpha: 1 };
  const alpha = newtronAlpha(e);
  if (alpha < NEWTRON_SOLID_ALPHA) return { frame: 0, alpha };
  if (e.aiState === 'fire') {
    const elapsed = 32 - (e.aiTimer ?? 0);
    return { frame: elapsed < 12 ? 3 : elapsed < 20 ? 4 : 5, alpha };
  }
  if (e.aiState === 'hover') return { frame: 24 - (e.aiTimer ?? 0) < 12 ? 1 : 2, alpha };
  return { frame: 1, alpha };
}

/**
 * Native 424x240 16-bit Mega Drive Pixel Art Renderer
 */
export class PixelRenderer {
  /** Cache per oggetto TileDef (WeakMap): due livelli con tile custom diverse allo stesso id non si sovrappongono mai. */
  private tileCache = new WeakMap<TileDef, Map<string, HTMLCanvasElement>>();
  /** Raw RGBA pixels of each biome's 128x128 ground texture, read once per image (`img`) when it is ready. */
  private texPixels = new Map<string, { img: CanvasImageSource; data: Uint8ClampedArray }>();
  /** Un numero per ogni stile disegnato: un plugin di bioma ricaricato con lo stesso id ha uno stile nuovo. */
  private styleIds = new WeakMap<BiomeStyle, number>();
  private nextStyleId = 0;

  /** Schermate dei menu, disegnate a parte (vedi `MenuRenderer`). */
  readonly menus: MenuRenderer;

  constructor(private atlas: SpriteAtlas) {
    this.menus = new MenuRenderer(atlas, this);
  }

  private ensureTexPixels(spriteName: string): Uint8ClampedArray | null {
    const cached = this.texPixels.get(spriteName);
    const spr = this.atlas.get(spriteName);
    // Un'immagine cambiata sotto lo stesso nome (un plugin di bioma ricaricato) si rilegge
    if (cached && (!spr || spr.img === cached.img)) return cached.data;
    if (!spr) return null;
    const tmp = document.createElement('canvas');
    tmp.width = 128;
    tmp.height = 128;
    const tctx = tmp.getContext('2d')!;
    tctx.drawImage(spr.img, 0, 0);
    const data = tctx.getImageData(0, 0, 128, 128).data;
    this.texPixels.set(spriteName, { img: spr.img, data });
    this.tileCache = new WeakMap();
    return data;
  }

  private getTileCanvas(
    def: TileDef,
    tx: number,
    ty: number,
    dim = false,
    biome: BiomeKey = 'emerald'
  ): HTMLCanvasElement {
    const style = biomeStyle(biome);
    const src = this.ensureTexPixels(style.stoneTex);
    const hasTex = src !== null;
    const ox = tx & 7;
    const oy = ty & 7;
    let styleId = this.styleIds.get(style);
    if (styleId === undefined) this.styleIds.set(style, (styleId = this.nextStyleId++));
    const key = `${styleId}_${ox}_${oy}_${dim ? 1 : 0}_${hasTex ? 1 : 0}`;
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
    this.renderSky(ctx, cx, cy, tick, theme, biome);
    this.renderBackWalls(ctx, level.objects, cx, cy, biome, level.terrain);
    this.renderScenery(ctx, level.objects, cx, cy, tick, biome, level.terrain, level.waterLevelY, waterLookOf(biome, theme === 'sunset').foam);
    if (level.objects.lavaLevelY !== null) {
      this.renderLava(ctx, level.objects.lavaLevelY, cx, cy, tick);
    }
    this.renderTerrain(ctx, level.terrain, cx, cy, 0, false, biome);
    this.renderObjects(ctx, level.objects, cx, cy, tick, character, biome, level.terrain, true);
    drawPluginGimmicks(ctx, level.objects, cx, cy, tick, 'front', biome);
    if (level.waterLevelY !== undefined) {
      drawBiomeWater(ctx, this.atlas, biome, theme === 'sunset', level.waterLevelY, cx, cy, tick);
    }
  }

  /**
   * Il mondo di una schermata senza cielo né eroe: pareti di fondo, scenario, lava, terreno, oggetti e acqua, con la
   * camera in (camX, camY). Lo usano la vista rimpicciolita dell'editor e la mappa intera dell'Act (`actMap.ts`).
   */
  renderWorldLayers(ctx: CanvasRenderingContext2D, level: LevelData, camX: number, camY: number, tick: number, character: CharacterId): void {
    const biome = level.biome ?? 'emerald';
    const theme = level.theme ?? (level.actNumber === 2 ? 'sunset' : 'morning');
    ctx.imageSmoothingEnabled = false;
    ensureBiomeImages(this.atlas, biome);
    this.renderBackWalls(ctx, level.objects, camX, camY, biome, level.terrain);
    this.renderScenery(ctx, level.objects, camX, camY, tick, biome, level.terrain, level.waterLevelY, waterLookOf(biome, theme === 'sunset').foam);
    if (level.objects.lavaLevelY !== null) this.renderLava(ctx, level.objects.lavaLevelY, camX, camY, tick);
    this.renderTerrain(ctx, level.terrain, camX, camY, 0, false, biome);
    this.renderObjects(ctx, level.objects, camX, camY, tick, character, biome, level.terrain, true);
    drawPluginGimmicks(ctx, level.objects, camX, camY, tick, 'front', biome);
    if (level.waterLevelY !== undefined) drawBiomeWater(ctx, this.atlas, biome, theme === 'sunset', level.waterLevelY, camX, camY, tick);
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
    this.renderSky(ctx, cx, cy, tick, theme, biome);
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
        this.renderWorldLayers(zc, level, px, py, tick, character);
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
    biome: BiomeKey,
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
    // Il bioma di un plugin ha il suo terreno e i suoi oggetti; il resto è suo se lo porta, altrimenti del suo «base».
    const weather = weatherOf(biome);
    const foam = waterLookOf(biome, theme === 'sunset').foam;
    ctx.imageSmoothingEnabled = false;
    const camX = Math.floor(camera.x + camera.shakeX);
    const camY = Math.floor(camera.y + camera.shakeY);

    // 1. Cielo e parallasse: quelli del plugin di bioma, se ne porta uno, altrimenti quelli del bioma di serie
    this.renderSky(ctx, camX, camY, tick, theme, biome);

    // 1b. Pareti di fondo: roccia scura dietro tutto il resto del livello
    this.renderBackWalls(ctx, objects, camX, camY, biome, terrain);

    // 2. Palms, Temple Pillars, Waterfalls, Flowers & Scenery behind terrain edge
    this.renderScenery(ctx, objects, camX, camY, tick, biome, terrain, waterLevelY, foam);

    // 2b. Volcano Foundry molten lava fills the pits (terrain stays in front of it)
    if (objects.lavaLevelY !== null) {
      this.renderLava(ctx, objects.lavaLevelY, camX, camY, tick);
    }

    // 3. Terrain
    this.renderTerrain(ctx, terrain, camX, camY, player.layer, false, biome);

    // 4. World Objects (Bridges, Collapsing Ledges, Swinging Platforms, Dash Pads, Boss, etc.)
    this.renderObjects(ctx, objects, camX, camY, tick, player.character, biome, terrain);

    // 4b. Translucent Cyan Time Attack Ghost Replay!
    if (ghostSample) this.renderTimeGhost(ctx, ghostSample, camX, camY, tick);

    // 4c. Sonic & Tails AI Sidekick rendered right behind Sonic!
    if (sidekick && !player.dead) {
      this.renderPlayer(ctx, sidekick.player, sidekick.anim, camX, camY, tick, foam);
      if (sidekick.player.secondPlayer && !sidekick.player.returning && !sidekick.player.dead) this.renderPartnerMarker(ctx, sidekick.player, camX, camY);
    }

    // 5. Living Player
    if (!player.dead) {
      this.renderPlayer(ctx, player, anim, camX, camY, tick, foam);
    }

    // 5b. Quicksand in front of the hero: a sinking hero disappears into the sand
    if (objects.quicksands.length > 0) this.renderQuicksands(ctx, objects, camX, camY, tick);

    // 5c. Gimmick dei plugin disegnati davanti all'eroe (`layer: 'front'`)
    drawPluginGimmicks(ctx, objects, camX, camY, tick, 'front', biome);

    // 6. Foreground loop arch overlay
    this.renderTerrain(ctx, terrain, camX, camY, player.layer, true, biome);

    // 6a. Underwater Surface Wave & Translucent Water Volume!
    if (waterLevelY !== undefined) {
      drawBiomeWater(ctx, this.atlas, biome, theme === 'sunset', waterLevelY, camX, camY, tick);
    }

    // 6a2. Volcano Foundry Act 2: lava risen above its resting level floods over the terrain
    this.renderRisenLava(ctx, objects, camX, camY, tick);

    // 6b. Dead Player always renders ON TOP of everything
    if (player.dead) {
      this.renderPlayer(ctx, player, anim, camX, camY, tick, foam);
    }

    // 7. Particles & Sprite VFX
    this.renderParticles(ctx, objects.particles, camX, camY, foam);

    // Subtle warm sunset atmosphere wash on Sunset Emerald stages (skip for cool twilight Ruins!)
    if (theme === 'sunset' && weather === 'emerald') {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 110, 30, 0.08)';
      ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
      ctx.restore();
    }
    // Volcano Foundry: pulsing furnace heat glow from below
    if (weather === 'foundry') {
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
    if (typeof weather === 'string') this.renderBiomeWeather(ctx, weather, theme, camX, camY, tick);
    else {
      const waterY = waterLevelY === undefined ? Infinity : Math.floor(waterLevelY - camY);
      drawBiomeWeather(ctx, this.atlas, pluginBiome(biome)!, weather, theme === 'sunset', camX, camY, tick, waterY);
    }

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

  /**
   * Cielo e parallasse del bioma del livello: quelli di un plugin di bioma che porta un cielo (`sky`), altrimenti quelli
   * del bioma di serie (il `base` di un plugin). Mette anche nell'atlante le immagini del plugin, la prima volta.
   */
  private renderSky(ctx: CanvasRenderingContext2D, camX: number, camY: number, tick: number, theme: 'morning' | 'sunset', biome: BiomeKey): void {
    ensureBiomeImages(this.atlas, biome);
    const plugin = pluginBiome(biome);
    if (plugin?.sky) drawBiomeSky(ctx, this.atlas, plugin, theme === 'sunset', camX, camY, tick);
    else this.renderParallaxBackground(ctx, camX, camY, tick, theme, baseBiome(biome), backdropHasWeather(biome));
  }

  renderParallaxBackground(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    tick: number,
    theme: 'morning' | 'sunset' = 'morning',
    biome: BiomeId = 'emerald',
    /** Le particelle lontane dello sfondo (neve, braci, lucciole): un plugin di bioma col suo meteo le toglie. */
    ambient = true
  ): void {
    // Zones 4-8: procedural biomes (day sky in Act 1, night / interior variant in Act 2)
    if (isZoneBiome(biome)) {
      drawZoneBackdrop(ctx, this.atlas, biome, theme === 'sunset', camX, camY, tick, ambient);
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
      for (let i = 0; ambient && i < 16; i++) {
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
      for (let i = 0; ambient && i < 8; i++) {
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
    lavaLevelY: number | null,
    /** Il getto del plugin del bioma: al posto della lava, senza il suo bagliore né gli schizzi. */
    own: ReturnType<typeof ownScenery> = null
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
    if (own) {
      drawFall(ctx, own.sprite, own.frame, own.sprite.height, sx, topY + 6, botY - topY - 6);
      return;
    }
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

  /**
   * Pareti di fondo (Milestone 7): la trama di roccia della Zona scurita come lo strato non attivo, allineata a quella
   * del terreno, con il bordo scuro sui lati che restano scoperti. Solo le tile che si vedono.
   */
  private renderBackWalls(
    ctx: CanvasRenderingContext2D,
    objects: LevelObjects,
    camX: number,
    camY: number,
    biome: BiomeKey,
    terrain: TerrainMap
  ): void {
    if (objects.backWalls.length === 0) return;
    const style = biomeStyle(biome);
    const rock = terrain.registry.get(TILE.DIRT_FULL);
    // Le tile visibili coperte da almeno una parete: ognuna si disegna una volta sola, anche dove le pareti si sovrappongono
    const vx0 = Math.floor(camX / TILE_SIZE);
    const vy0 = Math.floor(camY / TILE_SIZE);
    const vw = Math.ceil(SCREEN_WIDTH / TILE_SIZE) + 2;
    const vh = Math.ceil(SCREEN_HEIGHT / TILE_SIZE) + 2;
    if (!this.backWallCover || this.backWallCover.length < vw * vh) this.backWallCover = new Uint8Array(vw * vh);
    const cover = this.backWallCover;
    cover.fill(0, 0, vw * vh);
    const visible: BackWallObj[] = [];
    for (const w of objects.backWalls) {
      const tx0 = Math.max(Math.floor(w.x / TILE_SIZE), vx0);
      const tx1 = Math.min(Math.ceil((w.x + w.w) / TILE_SIZE), vx0 + vw);
      const ty0 = Math.max(Math.floor(w.y / TILE_SIZE), vy0);
      const ty1 = Math.min(Math.ceil((w.y + w.h) / TILE_SIZE), vy0 + vh);
      if (tx0 >= tx1 || ty0 >= ty1) continue;
      visible.push(w);
      for (let ty = ty0; ty < ty1; ty++) cover.fill(1, (ty - vy0) * vw + (tx0 - vx0), (ty - vy0) * vw + (tx1 - vx0));
    }
    for (let j = 0; j < vh; j++) {
      for (let i = 0; i < vw; i++) {
        if (!cover[j * vw + i]) continue;
        const tx = vx0 + i;
        const ty = vy0 + j;
        // Dietro il terreno pieno non si vede niente
        if (terrain.inBounds(tx, ty) && terrain.solid[ty * terrain.width + tx] === TILE.DIRT_FULL) continue;
        ctx.drawImage(this.getTileCanvas(rock, tx, ty, true, biome), tx * TILE_SIZE - camX, ty * TILE_SIZE - camY);
      }
    }
    for (const w of visible) {
      const left = w.x - camX;
      const top = w.y - camY;
      const right = left + w.w;
      const bottom = top + w.h;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.fillRect(right - 3, top, 2, w.h);
      ctx.fillRect(left, bottom - 3, w.w, 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fillRect(left + 1, top + 1, 2, w.h - 2);
      ctx.fillRect(left + 1, top + 1, w.w - 2, 2);
      ctx.fillStyle = style.edgeDark;
      ctx.fillRect(left, top, 1, w.h);
      ctx.fillRect(right - 1, top, 1, w.h);
      ctx.fillRect(left, top, w.w, 1);
      ctx.fillRect(left, bottom - 1, w.w, 1);
    }
  }

  /** Tile visibili coperte dalle pareti di fondo, riusate a ogni fotogramma. */
  private backWallCover: Uint8Array | null = null;

  private renderScenery(
    ctx: CanvasRenderingContext2D,
    objects: LevelObjects,
    camX: number,
    camY: number,
    tick: number,
    biome: BiomeKey = 'emerald',
    terrain?: TerrainMap,
    waterLevelY?: number,
    /** Tinta della schiuma dell'acqua del bioma: vale anche per le cascate. */
    foam?: string
  ): void {
    const style = biomeStyle(biome);
    for (const prop of objects.scenery) {
      const sx = Math.floor(prop.x - camX);
      const sy = Math.floor(prop.y - camY);
      // La scenografia ridisegnata dal plugin del bioma, se ce n'è una
      const own = ownScenery(this.atlas, biome, prop.kind, tick);
      const reach = Math.max(80, own?.sprite.width ?? 0);
      if (sx < -reach || sx > SCREEN_WIDTH + reach) continue;
      const reachY = Math.max(180, own?.sprite.height ?? 0);
      if (!isFall(prop.kind) && (sy < -reachY || sy > SCREEN_HEIGHT + reachY)) continue;
      if (own && !isFall(prop.kind)) {
        this.atlas.draw(ctx, own.name, own.frame, sx, sy);
        continue;
      }
      if (isZoneScenery(prop.kind)) {
        drawZoneScenery(ctx, prop.kind, sx, sy, tick);
        continue;
      }
      if (prop.kind === 'lavafall') {
        this.renderLavafall(ctx, prop.x, prop.y, camX, camY, tick, terrain, objects.lavaLevelY, own);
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
        const wf = own?.sprite ?? this.atlas.get(foamSprite(this.atlas, 'spr_waterfall', foam));
        const dirt = this.atlas.get(style.stoneTex);
        const grass = this.atlas.get(style.topTex);
        if (wf) {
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
          drawFall(ctx, wf, own ? own.frame : Math.floor(tick / 5), own ? wf.height : 176, sx, topY + 6, fallH);
          const half = Math.floor(wf.width / 2);
          const [white, light, pale] = foam ? [foam, shadeOf(foam, 0.88), shadeOf(foam, 0.8)] : ['#ffffff', '#a8e8ff', '#90e0ff'];

          // Stone cliff spout framing the waterfall outlet so it NEVER floats out of thin air!
          if (dirt) {
            ctx.drawImage(dirt.img, 0, 0, 14, 20, sx - half - 10, topY - 4, 14, 20);
            ctx.drawImage(dirt.img, 16, 0, 14, 20, sx + half - 4, topY - 4, 14, 20);
            ctx.fillStyle = style.edgeDark;
            ctx.fillRect(sx - half - 10, topY + 16, 14, 2);
            ctx.fillRect(sx + half - 4, topY + 16, 14, 2);
          }
          if (grass) {
            ctx.drawImage(grass.img, 0, 0, 16, 14, sx - half - 12, topY - 9, 16, 14);
            ctx.drawImage(grass.img, 16, 0, 16, 14, sx + half - 4, topY - 9, 16, 14);
          }
          // Animated frothy white crest bubbling over the waterfall lip!
          const crestPulse = Math.floor(tick / 4) % 2; // non è un lampo: le bolle si spostano di 2 px
          ctx.fillStyle = white;
          ctx.fillRect(sx - half + 2, topY + 4, half * 2 - 4, 4);
          ctx.fillStyle = light;
          ctx.fillRect(sx - half, topY + 8, half * 2, 3);
          for (let b = 0; b < Math.round(half / 6.4); b++) {
            const bx = sx - half + 6 + b * 12 + (crestPulse ? 2 : 0);
            ctx.fillStyle = white;
            ctx.fillRect(bx, topY + 2 + (b % 2), 6, 4);
          }
          // Animated splashing mist foam resting right on the water/ground surface!
          const botY = topY + 6 + fallH;
          for (let b = 0; b < Math.round(half / 5.4); b++) {
            const bx = sx - half + b * 11 + (crestPulse ? 3 : 0);
            ctx.fillStyle = b % 2 === crestPulse ? white : pale;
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
    biome: BiomeKey = 'emerald'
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
          const aboveId = ty > 0 ? terrain.solid[idx - terrain.width] : TILE.EMPTY;
          const above = aboveId === TILE.EMPTY ? null : terrain.registry.get(aboveId);
          for (let px = 0; px < TILE_SIZE; px++) {
            const h = grassDef.heightFromBottom[px];
            if (h === 0) continue;
            // Colonna piena sotto altra roccia: il terreno passa più in alto, l'erba la disegna la tile di sopra
            if (h === TILE_SIZE && above?.heightFromBottom[px]) continue;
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
    biome: BiomeKey = 'emerald',
    terrain?: TerrainMap,
    /** Oggetti fermi (editor, mappa dell'Act): i nemici mimetici si disegnano pieni, per vederli dove sono. */
    still = false
  ): void {
    const style = biomeStyle(biome);
    // 0a. Physical Sagging Log Bridges
    this.renderBridges(ctx, objects, camX, camY, style);

    // 0b. Moving Floating Island / Temple Platforms
    this.renderMovingPlatforms(ctx, objects, camX, camY, style);

    // 0c. Collapsing Ledges (shake dramatically right before crumbling!)
    this.renderCollapsingLedges(ctx, objects, camX, camY, tick, biome, terrain);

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
    this.renderSprings(ctx, objects, camX, camY, biome);

    // 3. Spikes
    this.renderSpikes(ctx, objects, camX, camY);

    // 4. Monitors
    this.renderMonitors(ctx, objects, camX, camY, tick);

    // 5. Starpost Checkpoints
    this.renderCheckpoints(ctx, objects, camX, camY, tick);

    // 5b. Gimmick dei plugin
    drawPluginGimmicks(ctx, objects, camX, camY, tick, 'behind', biome);

    // 6. Badniks (Moto Bug, Crabmeat, Buzz Bomber, Chopper, Coconuts, Newtron, Sol, Masher!)
    this.renderBadniks(ctx, objects, camX, camY, tick, biome, still);

    // 6a. Badnik dei plugin
    drawPluginBadniks(ctx, objects, camX, camY, tick, biome);

    // 6b. Enemy & Boss Projectiles
    this.renderProjectiles(ctx, objects, camX, camY, tick, biome);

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
  private renderCollapsingLedges(
    ctx: CanvasRenderingContext2D,
    objects: LevelObjects,
    camX: number,
    camY: number,
    tick: number,
    biome: BiomeKey,
    terrain: TerrainMap | undefined
  ): void {
    for (const cl of objects.collapsingLedges) {
      const left = Math.floor(cl.x - cl.width / 2 - camX);
      const sy = Math.floor(cl.y - camY);
      if (cl.style === 'planks') {
        if (left > SCREEN_WIDTH || left + cl.width < 0) continue;
        // Le funi restano anche dove le assi sono cadute; l'asse che trema sobbalza di un pixel. Solo il pezzo
        // nello schermo.
        const ropeL = Math.max(left, -1);
        drawPlankRopes(ctx, ropeL, sy, Math.min(left + cl.width, SCREEN_WIDTH + 1) - ropeL);
        const i0 = Math.max(0, Math.floor(-left / PLANK_WIDTH) - 1);
        const i1 = Math.min(cl.planks.length - 1, Math.floor((SCREEN_WIDTH - left) / PLANK_WIDTH));
        for (let i = i0; i <= i1; i++) {
          const pk = cl.planks[i];
          if (pk.state === 'collapsed') continue;
          drawPlank(ctx, left + i * PLANK_WIDTH, sy + (pk.state === 'shaking' ? (tick + i) % 2 : 0), i);
        }
        continue;
      }
      if (cl.state === 'collapsed') continue;
      const shake = cl.state === 'shaking' ? (tick % 2 === 0 ? 1 : -1) : 0;
      if (cl.style === 'cliff' && terrain) {
        if (left > SCREEN_WIDTH + 2 || left + cl.width < -2) continue;
        this.drawCliffLedge(ctx, cl, left + shake, sy, biome, terrain);
        continue;
      }
      if (left > SCREEN_WIDTH + 8 || left + cl.width < -8) continue;
      const floor = this.atlas.get('spr_collapsing_floor');
      if (!floor) continue;
      for (const s of stretchSlices(cl.width, floor.width, 16)) {
        ctx.drawImage(floor.img, s.sx, 0, s.w, floor.height, left + shake + s.dx, sy - floor.yorigin, s.w, floor.height);
      }
    }
  }

  /**
   * Mensola della scogliera: una fila d'erba e una di roccia della Zona, larghe quanto la mensola, con la base
   * frastagliata e due crepe che dicono che cederà.
   */
  private drawCliffLedge(
    ctx: CanvasRenderingContext2D,
    cl: CollapsingLedgeObj,
    left: number,
    top: number,
    biome: BiomeKey,
    terrain: TerrainMap
  ): void {
    const grass = terrain.registry.get(TILE.GRASS_FLAT);
    const rock = terrain.registry.get(TILE.DIRT_FULL);
    const cols = Math.max(1, Math.round(cl.width / TILE_SIZE));
    const tx0 = Math.floor((cl.x - cl.width / 2) / TILE_SIZE);
    const ty0 = Math.floor(cl.y / TILE_SIZE);
    // Solo le colonne nello schermo
    const c0 = Math.max(0, Math.floor(-left / TILE_SIZE) - 1);
    const c1 = Math.min(cols - 1, Math.floor((SCREEN_WIDTH - left) / TILE_SIZE));
    for (let i = c0; i <= c1; i++) {
      ctx.drawImage(this.getTileCanvas(grass, tx0 + i, ty0, false, biome), left + i * TILE_SIZE, top);
      ctx.drawImage(this.getTileCanvas(rock, tx0 + i, ty0 + 1, false, biome), left + i * TILE_SIZE, top + TILE_SIZE);
    }
    const w = cols * TILE_SIZE;
    const style = biomeStyle(biome);
    // l'erba in cima, come sul terreno
    const grassSpr = this.atlas.get(style.topTex);
    if (grassSpr) {
      for (let i = c0; i <= c1; i++) {
        const gx = ((tx0 + i) * TILE_SIZE) & 127;
        ctx.drawImage(grassSpr.img, gx, 0, TILE_SIZE, grassSpr.height, left + i * TILE_SIZE, top - style.topOffset, TILE_SIZE, grassSpr.height);
      }
    }
    ctx.fillStyle = style.edgeDark;
    // contorno ai lati e base frastagliata: denti di 2 px ogni 6 px
    ctx.fillRect(left, top, 1, 2 * TILE_SIZE);
    ctx.fillRect(left + w - 1, top, 1, 2 * TILE_SIZE);
    ctx.fillRect(left, top + 2 * TILE_SIZE - 1, w, 1);
    for (let x = Math.max(3, 3 + Math.floor(-left / 6) * 6); x < w - 2 && left + x <= SCREEN_WIDTH; x += 6) {
      ctx.fillRect(left + x, top + 2 * TILE_SIZE, 2, 2);
    }
    // due crepe a zig-zag, a un terzo e a due terzi
    for (const at of [Math.floor(w / 3), Math.floor((2 * w) / 3)]) {
      for (let y = 6; y < 2 * TILE_SIZE - 2; y += 2) {
        const dx = ((y >> 1) % 3) - 1;
        ctx.fillRect(left + at + dx, top + y, 1, 2);
      }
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
  private renderBumpers(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number, biome: BiomeKey): void {
    for (const bp of objects.bumpers) {
      const sx = Math.floor(bp.x - camX);
      const sy = Math.floor(bp.y - camY);
      if (sx < -36 || sx > SCREEN_WIDTH + 36) continue;
      drawBumper(ctx, this.atlas, biome, sx, sy, bp.hitTimer, tick);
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

  /** 2. Springs, con il disegno del bioma (springArt.ts) */
  private renderSprings(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, biome: BiomeKey): void {
    for (const s of objects.springs) {
      const sx = Math.floor(s.x - camX);
      const sy = Math.floor(s.y - camY);
      if (sx < -48 || sx > SCREEN_WIDTH + 48) continue;
      const frame = s.animTimer > 0 ? Math.min(9, Math.floor((20 - s.animTimer) / 2) + 1) : 0;
      if (s.dir === 'up') {
        this.atlas.draw(ctx, springSpriteName(biome, 'v', s.color), frame, sx, sy - 8);
      } else if (s.dir === 'up_right' || s.dir === 'up_left') {
        this.atlas.draw(ctx, springSpriteName(biome, 'd', s.color), frame, sx, sy - 14, s.dir === 'up_left' ? -1 : 1);
      } else {
        this.atlas.draw(ctx, springSpriteName(biome, 'h', s.color), frame, sx, sy - 16, s.dir === 'left' ? -1 : 1);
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

        // Il portale del bonus: un cerchio di stelle in cima al salto, sopra il segnapunti
        if (cp.bonusPortalTimer && cp.bonusPortalTimer > 0) {
          const portalY = sy - BONUS_PORTAL_RISE;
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
  private renderBadniks(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number, biome: BiomeKey, still = false): void {
    const look = baseBiome(biome);
    for (const e of objects.enemies) {
      if (!e.alive) continue;
      const sx = Math.floor(e.x - camX);
      const sy = Math.floor(e.y - camY);
      if (sx < -60 || sx > SCREEN_WIDTH + 60) continue;
      if (drawOwnBadnik(ctx, this.atlas, biome, e, sx, sy, tick, e.kind === 'newtron' ? newtronPose(e, still).alpha : 1)) continue;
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
        const pose = newtronPose(e, still);
        // Use sleek Blue Newtron sprites in cool/tech biomes (ice, ruins, neon, fortress) & Green in organic zones!
        const useBlue = look === 'ice' || look === 'ruins' || look === 'neon' || look === 'fortress';
        const newtronSpr = useBlue ? 'spr_newtron_fire_blue' : 'spr_newtron_fire_green';
        ctx.save();
        // Il mimetismo: intero e pieno mentre l'eroe gli è vicino, a puntini e quasi trasparente lontano
        ctx.globalAlpha = pose.alpha;
        this.atlas.draw(ctx, newtronSpr, pose.frame, sx, sy, nFlip);
        ctx.restore();
      } else if (e.kind === 'sol') {
        const sFlip: 1 | -1 = (e.facing ?? -1) > 0 ? -1 : 1;
        this.atlas.draw(ctx, 'spr_sol', 0, sx, sy, sFlip);
        drawSolOrbit(ctx, this.atlas, 'spr_sol_fireball', e.phase, sx, sy, tick);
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
  private renderProjectiles(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number, tick: number, biome: BiomeKey): void {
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
      } else if (drawOwnShot(ctx, this.atlas, biome, pr, sx, sy, tick)) {
        // il colpo ridisegnato dal plugin del bioma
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

  /** 6e. La capsula degli animali: intera, poi trema, poi si rompe (capsuleBreak.ts) */
  private renderCapsule(ctx: CanvasRenderingContext2D, objects: LevelObjects, camX: number, camY: number): void {
    if (objects.capsule) {
      const cap = objects.capsule;
      const sx = Math.floor(cap.x - camX);
      const sy = Math.floor(cap.y - camY);
      if (sx > -160 && sx < SCREEN_WIDTH + 160) {
        const t = cap.opened ? cap.openTimer : 0;
        if (!capsuleBroken(t)) {
          const jx = sx + capsuleShake(t);
          this.atlas.draw(ctx, 'spr_capsule_button', 0, jx, sy - 66 + (cap.opened ? 8 : 0));
          this.atlas.draw(ctx, 'spr_capsule', 0, jx, sy - 33);
          this.atlas.draw(ctx, 'spr_capsule_gate', 0, jx, sy - 38);
          return;
        }
        // Resta la base; i pezzi volano via
        const H = CAPSULE_BASE_HEIGHT;
        this.atlas.drawRegion(ctx, 'spr_capsule', 0, 0, 64 - H, 64, H, sx, sy - H / 2);
        for (const s of CAPSULE_SHARDS) {
          const pose = capsuleShardPose(s, t - CAPSULE_BREAK_FRAME);
          if (!pose) continue;
          this.atlas.drawRegion(ctx, s.sprite, 0, s.src[0], s.src[1], s.src[2], s.src[3], sx + pose.x, sy + pose.y, pose.quarterTurns);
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
    tick: number,
    /** Tinta della schiuma dell'acqua del livello (la scia di chi corre sull'acqua). */
    foam?: string
  ): void {
    // «Riduci lampi»: l'eroe invulnerabile resta semitrasparente invece di lampeggiare.
    if (accessibility.reduceFlashes && !player.dead && player.invulnTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      this.renderPlayerSprite(ctx, player, anim, camX, camY, tick, foam);
      ctx.restore();
    } else {
      this.renderPlayerSprite(ctx, player, anim, camX, camY, tick, foam);
    }
  }

  /** Il fantasma della prova a tempo: la corsa registrata, con le sue pendenze e i suoi giri di cavatappi. */
  private renderTimeGhost(ctx: CanvasRenderingContext2D, g: GhostSample, camX: number, camY: number, tick: number): void {
    const gx = Math.floor(g.x - camX);
    const gy = Math.floor(g.y - camY);
    if (gx <= -48 || gx >= SCREEN_WIDTH + 48) return;
    const hero = (/^spr_(sonic|tails|knuckles)_/.exec(g.sprite)?.[1] ?? 'sonic') as RollHero;
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.filter = 'hue-rotate(150deg) saturate(1.8) brightness(1.4)';
    const view = this.rollViewOf(g.roll, g.sprite, g.frame);
    if (view) {
      this.atlas.draw(ctx, rollSprite(this.atlas, g.sprite.endsWith('_super') ? 'sonic_super' : hero, view.step), view.leg, gx, gy, g.facing);
    } else {
      this.pushRollScale(ctx, gy, rollScale(g.roll));
      // Come in `drawHeroProfile`: Tails in volo, in palla e ferito sta un pixel più giù, e le code sono uno sprite a parte
      const y = /^spr_tails_(fly|spin$|hurt|death)/.test(g.sprite) ? gy : gy - 1;
      const still = /_(idle|wait|duck|look_up|balance|act_clear)$/.test(g.sprite);
      if (/^spr_tails_fly/.test(g.sprite)) this.atlas.draw(ctx, 'spr_tails_tail_fly', Math.floor(tick / (g.sprite.endsWith('_tired') ? 4 : 2)) % 2, gx, y, g.facing);
      else if (hero === 'tails' && !/_(hurt|death)$/.test(g.sprite)) {
        this.atlas.draw(ctx, still ? 'spr_tails_tail_idle' : 'spr_tails_tail', still ? Math.floor(tick / 6) % 5 : Math.floor(tick / 3) % 4, gx, y, g.facing, g.angle);
      }
      this.atlas.draw(ctx, g.sprite, g.frame, gx, y, g.facing, g.angle);
      if (rollScale(g.roll) < 0.999) ctx.restore();
    }
    ctx.restore();
    this.atlas.drawSmallText(ctx, 'GHOST', gx, gy - 28, '#40f0ff', 'center');
  }

  /** Il disegno di chi gira sul cavatappi, o null (non gira, o non è una posa di corsa). */
  private rollViewOf(rollAngle: number, sprite: string, frame: number): RollView | null {
    return rollView(rollAngle, sprite, frame, this.atlas.get(sprite)?.frameCount ?? 1);
  }

  /** L'eroe che corre visto da sopra o da sotto: Super Sonic con i suoi ori, come gli altri sprite. */
  private drawRolled(ctx: CanvasRenderingContext2D, player: Player, view: RollView, facing: 1 | -1, x: number, y: number, phase: 0 | 1 | 2 | 3): void {
    const golden = player.isSuper && player.character === 'sonic';
    const name = rollSprite(this.atlas, golden ? 'sonic_super' : player.character, view.step);
    if (golden) this.atlas.drawSuper(ctx, name, view.leg, x, y, phase, facing);
    else this.atlas.draw(ctx, name, view.leg, x, y, facing);
  }

  /** Schiaccia e capovolge in verticale attorno a `y`; true se serve un `ctx.restore()` dopo il disegno. */
  private pushRollScale(ctx: CanvasRenderingContext2D, y: number, scale: number): boolean {
    if (scale >= 0.999) return false;
    ctx.save();
    ctx.translate(0, y);
    ctx.scale(1, Math.sign(scale || 1) * Math.max(0.25, Math.abs(scale)));
    ctx.translate(0, -y);
    return true;
  }

  /** L'eroe di profilo con il suo sprite, e le code di Tails. */
  private drawHeroProfile(
    ctx: CanvasRenderingContext2D,
    player: Player,
    anim: { sprite: SonicAnimName; frame: number },
    sx: number,
    sy: number,
    rotRad: number,
    tick: number
  ): void {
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
  }

  private renderPlayerSprite(
    ctx: CanvasRenderingContext2D,
    player: Player,
    anim: { sprite: SonicAnimName; frame: number },
    camX: number,
    camY: number,
    tick: number,
    foam?: string
  ): void {
    // Speed Shoes / Flame Dash / Super Sonic translucent afterimages (CRAM palette-swapped, zero sepia blur!)
    if (!player.dead && player.afterimages.length > 0) {
      ctx.save();
      const ghostPhase = (((tick >> 2) + 2) % 4) as 0 | 1 | 2 | 3;
      for (let i = 0; i < player.afterimages.length; i++) {
        const g = player.afterimages[i];
        ctx.globalAlpha = 0.14 + (i / player.afterimages.length) * 0.28;
        const gx = Math.floor(g.x - camX);
        const gy = Math.floor(g.y - camY);
        const view = this.rollViewOf(g.roll ?? 0, g.sprite, g.frame);
        if (view) {
          this.drawRolled(ctx, player, view, g.facing, gx, gy, ghostPhase);
          continue;
        }
        const flipped = this.pushRollScale(ctx, gy, rollScale(g.roll ?? 0));
        if (player.isSuper && player.character === 'sonic') {
          this.atlas.drawSuper(ctx, g.sprite, g.frame, gx, gy - 1, ghostPhase, g.facing, g.angle);
        } else {
          this.atlas.draw(ctx, g.sprite, g.frame, gx, gy - 1, g.facing, g.angle);
        }
        if (flipped) ctx.restore();
      }
      ctx.restore();
    }

    if (!player.dead && player.invulnTimer > 0 && !accessibility.reduceFlashes && Math.floor(tick / 2) % 2 === 0) {
      return;
    }

    const sx = Math.floor(player.x - camX);
    const sy = Math.floor(player.y - camY);

    const rotRad = heroTilt(player);

    if (!player.dead && player.skimmingWater) {
      this.atlas.draw(
        ctx,
        foamSprite(this.atlas, 'spr_water_trail', foam),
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

    // Crisp pixel-snapped golden aura sparks during Super Flight / Super Dash!
    if (player.isSuper && !player.dead && player.character === 'sonic' && (player.superFlying || player.superDashTimer > 0)) {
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

    // Sul cavatappi l'eroe gira attorno all'asse orizzontale: chi corre si vede da sopra salendo e da sotto scendendo;
    // le altre pose si schiacciano in verticale e si capovolgono oltre mezzo giro (la palla no: da ogni lato è la stessa)
    const roll = heroRoll(player);
    const view = this.rollViewOf(roll, anim.sprite, anim.frame);
    if (view) {
      this.drawRolled(ctx, player, view, player.facing, sx, sy, ((tick >> 2) % 4) as 0 | 1 | 2 | 3);
    } else {
      const flipped = this.pushRollScale(ctx, sy, rollScale(roll));
      this.drawHeroProfile(ctx, player, anim, sx, sy, rotRad, tick);
      if (flipped) ctx.restore();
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
    camY: number,
    /** Tinta della schiuma dell'acqua del livello (gli schizzi). */
    foam?: string
  ): void {
    for (const p of particles) {
      const sx = Math.floor(p.x - camX);
      const sy = Math.floor(p.y - camY);
      if (p.kind === 'card' && p.sprite) {
        this.atlas.draw(ctx, p.sprite, p.fixedFrame ?? 0, sx, sy);
      } else if (p.kind === 'sprite' && p.sprite) {
        const elapsed = (p.maxLife ?? p.life) - p.life;
        const frame = (p.startFrame ?? 0) + Math.floor(elapsed / (p.frameDelay ?? 4));
        const sprite = p.sprite === 'spr_water_splash' ? foamSprite(this.atlas, p.sprite, foam) : p.sprite;
        this.atlas.draw(ctx, sprite, frame, sx, sy, p.facing ?? 1);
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

  drawGenesisLargeText(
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

  /** Il secondo giocatore è fuori dall'inquadratura: «2P» e una freccia al bordo dalla sua parte. */
  private renderPartnerMarker(ctx: CanvasRenderingContext2D, p: Player, camX: number, camY: number): void {
    const x = Math.floor(p.x - camX);
    const y = Math.floor(p.y - camY);
    const left = x < -8;
    const right = x > SCREEN_WIDTH + 8;
    if (!left && !right && y >= -8 && y <= SCREEN_HEIGHT + 8) return;
    const mx = Math.max(20, Math.min(SCREEN_WIDTH - 20, x));
    const my = Math.max(68, Math.min(SCREEN_HEIGHT - 44, y));
    // Targhetta scura con il bordo arancione: si legge su ogni sfondo
    ctx.fillStyle = '#ffb030';
    ctx.fillRect(mx - 11, my - 8, 22, 15);
    ctx.fillStyle = '#101838';
    ctx.fillRect(mx - 10, my - 7, 20, 13);
    this.atlas.drawSmallText(ctx, '2P', mx, my - 4, '#ffffff', 'center');
    // Freccia a righe di pixel interi, dalla parte di Tails
    ctx.fillStyle = '#ffb030';
    for (let i = 0; i < 5; i++) {
      const half = 4 - i;
      if (left || right) ctx.fillRect(right ? mx + 11 + i : mx - 12 - i, my - 1 - half, 1, half * 2 + 1);
      else ctx.fillRect(mx - half, y > 0 ? my + 7 + i : my - 9 - i, half * 2 + 1, 1);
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

    this.drawGenesisLargeText(ctx, 'PAUSA', cx, 61, 0.85);

    const items = PAUSE_MENU_ITEMS.map((it) => (it === 'music' ? `SUONO: ${muted ? 'NO' : 'SI'}` : PAUSE_MENU_LABELS[it]));
    const ringFrame = Math.floor(tick / 6) % 4;
    ctx.textAlign = 'center';
    items.forEach((label, i) => {
      const y = PAUSE_LAYOUT.y + 12 + i * PAUSE_LAYOUT.step;
      const active = i === selectedIndex;
      if (active) {
        ctx.fillStyle = 'rgba(40, 100, 230, 0.4)';
        ctx.fillRect(PAUSE_LAYOUT.x + 6, y - 12, PAUSE_LAYOUT.w - 12, PAUSE_LAYOUT.step - 1);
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
      const prompt = actNumber === 1 ? 'SALTO O INVIO PER CONTINUARE!' : 'ZONA FINITA! SALTO O INVIO';
      this.atlas.drawSmallText(ctx, prompt, cx, 181, '#ffd820', 'center');
    } else if (!tally.done && overlayT >= 26) {
      this.atlas.drawSmallText(ctx, 'SALTO O INVIO: CONTA SUBITO', cx, 181, '#88d8ff', 'center');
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
