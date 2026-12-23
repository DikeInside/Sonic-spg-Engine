/**
 * Meteo e acqua dei biomi (Milestone 9, blocco 3). Il meteo di un plugin (`BiomePlugin.weather`) sono particelle, velo
 * di colore e lampi descritti con dei numeri e disegnati qui, senza numeri casuali: posto e passo di ogni particella
 * vengono dal suo numero e dal tick, così lo stesso fotogramma è sempre uguale. Il meteo dei biomi di serie sta nel
 * renderer. L'acqua si disegna qui per tutti: quella di serie e quella di un plugin sono gli stessi colori scritti in
 * una tabella o nel plugin.
 */
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/constants';
import { accessibility } from '../game/accessibility';
import { type BiomeId, type BiomeKey, baseBiome } from '../game/biome';
import type { BiomePlugin, BiomeWeather, BiomeWaterLook, BiomeWeatherLayer, BiomeWeatherLook } from '../game/plugins';
import { pluginBiome, pluginImageName } from './biomeImages';

/** Un'immagine dell'atlante. */
export interface AtmosphereSprite {
  img: CanvasImageSource;
  width: number;
  height: number;
  xorigin: number;
  yorigin: number;
  frameCount: number;
}

/** Quello che serve dell'atlante per disegnare le immagini del plugin e tingere la schiuma. */
export interface AtmosphereAtlas {
  get(name: string): AtmosphereSprite | undefined;
  registerCanvas(name: string, canvas: HTMLCanvasElement, xorigin: number, yorigin: number, frameCount?: number): void;
  draw(ctx: CanvasRenderingContext2D, name: string, frame: number, x: number, y: number): boolean;
}

/** Il meteo di un bioma: il nome di un bioma di serie (il suo, il `base` o quello scelto dal plugin), o quello del plugin. */
export function weatherOf(biome: BiomeKey): BiomeId | BiomeWeather {
  return pluginBiome(biome)?.weather ?? baseBiome(biome);
}

/** Le particelle dentro lo sfondo di serie (neve lontana, braci, lucciole) ci sono solo se il plugin non sceglie il meteo. */
export function backdropHasWeather(biome: BiomeKey): boolean {
  return pluginBiome(biome)?.weather === undefined;
}

/** Aspetto dell'Act: quello di notte nell'Act 2, se c'è. */
function actLook<T extends object>(look: T & { night?: T }, night: boolean): T {
  return night && look.night ? look.night : look;
}

/** Un numero fra 0 e 1 sempre uguale per la particella `i` della fascia `layer`. */
function seed(i: number, layer: number): number {
  let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(layer + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const wrap = (v: number, m: number) => ((v % m) + m) % m;

function drawLayer(
  ctx: CanvasRenderingContext2D,
  atlas: AtmosphereAtlas,
  plugin: BiomePlugin,
  layer: BiomeWeatherLayer,
  index: number,
  camX: number,
  camY: number,
  tick: number,
  waterY: number
): void {
  const image = layer.image === undefined ? null : pluginImageName(plugin, layer.image);
  const spr = image === null ? null : atlas.get(image);
  if (image !== null && !spr) return; // il file non è ancora arrivato
  const w = spr ? spr.width : (layer.size?.[0] ?? 1);
  const h = spr ? spr.height : (layer.size?.[1] ?? 1);
  const where = layer.where ?? 'air';
  // Il giro è più largo dello schermo quanto la particella: entra ed esce dai bordi senza saltare.
  const spanX = SCREEN_WIDTH + w;
  const spanY = SCREEN_HEIGHT + h;
  const speed = layer.speed ?? 0.35;
  const colors = layer.colors ?? ['#ffffff'];
  const groups = image === null ? Math.min(colors.length, layer.count) : 1;
  for (let c = 0; c < groups; c++) {
    if (image === null) ctx.fillStyle = colors[c];
    for (let i = c; i < layer.count; i += groups) {
      const a = seed(i, index);
      const pace = 0.75 + seed(i, index + 64) * 0.5;
      const sway = layer.sway ? Math.sin(tick * 0.04 + a * 6.283) * layer.sway : 0;
      // Il rapporto aureo sparge le particelle in larghezza senza mucchi né file.
      const x = Math.floor(wrap(((i + 1) * 0.618034 + index * 0.37) * spanX - camX * speed + tick * (layer.wind ?? 0) * pace + sway, spanX)) - w;
      const y = Math.floor(wrap(a * spanY - camY * speed + tick * (layer.fall ?? 0) * pace, spanY)) - h;
      const under = y + h / 2 >= waterY;
      if (where !== 'everywhere' && under !== (where === 'water')) continue;
      if (image === null) ctx.fillRect(x, y, w, h);
      else atlas.draw(ctx, image, Math.floor(tick / (layer.frameTicks ?? 8)) + i, x, y);
    }
  }
}

/** Vero nei fotogrammi del lampo: uno per periodo, in un momento diverso della sua prima metà. */
function flashOn(flash: NonNullable<BiomeWeatherLook['flash']>, tick: number): boolean {
  if (accessibility.reduceFlashes) return false;
  const n = Math.floor(tick / flash.every);
  const at = Math.floor((seed(n, 200) * flash.every) / 2);
  const t = tick - n * flash.every;
  return t >= at && t < at + (flash.ticks ?? 4);
}

/**
 * Disegna il meteo proprio di un plugin: le fasce di particelle, poi il velo di colore, poi il lampo. `waterY` è la
 * riga dello schermo dell'acqua (`Infinity` se il livello non ne ha): la pioggia si ferma lì, le bolle ci restano sotto.
 */
export function drawBiomeWeather(
  ctx: CanvasRenderingContext2D,
  atlas: AtmosphereAtlas,
  plugin: BiomePlugin,
  weather: BiomeWeather,
  night: boolean,
  camX: number,
  camY: number,
  tick: number,
  waterY = Infinity
): void {
  const look: BiomeWeatherLook = actLook<BiomeWeatherLook>(weather, night);
  (look.layers ?? []).forEach((layer, i) => drawLayer(ctx, atlas, plugin, layer, i, camX, camY, tick, waterY));
  if (look.tint && look.tint.length > 0) {
    ctx.fillStyle = verticalFill(ctx, look.tint);
    ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
  }
  if (look.flash && flashOn(look.flash, tick)) {
    ctx.fillStyle = look.flash.color;
    ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
  }
}

/** Colori dall'alto in basso dello schermo: tinta unita o sfumatura. */
function verticalFill(ctx: CanvasRenderingContext2D, colors: string[]): string | CanvasGradient {
  if (colors.length === 1) return colors[0];
  const g = ctx.createLinearGradient(0, 0, 0, SCREEN_HEIGHT);
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
  return g;
}

/** L'acqua dei biomi di serie: azzurra, più scura al tramonto, verde acqua nelle rovine. */
function stockWater(biome: BiomeId, night: boolean): BiomeWaterLook {
  if (biome === 'ruins') return { color: 'rgba(22, 138, 176, 0.40)', rays: 'rgba(130, 244, 255, 0.10)' };
  return { color: night ? 'rgba(20, 108, 176, 0.38)' : 'rgba(16, 136, 224, 0.34)', rays: 'rgba(160, 240, 255, 0.08)' };
}

/** L'acqua propria di un plugin per l'Act, o `null` se il bioma usa quella di un bioma di serie. */
export function ownWater(biome: BiomeKey | undefined, night: boolean): BiomeWaterLook | null {
  const water = pluginBiome(biome)?.water;
  return water && typeof water === 'object' ? actLook<BiomeWaterLook>(water, night) : null;
}

/** L'acqua di un bioma per l'Act: la sua, quella del bioma di serie scelto dal plugin, o quella del `base`. */
export function waterLookOf(biome: BiomeKey, night: boolean): BiomeWaterLook {
  const own = ownWater(biome, night);
  if (own) return own;
  const chosen = pluginBiome(biome)?.water;
  return stockWater(typeof chosen === 'string' ? chosen : baseBiome(biome), night);
}

/**
 * Nome nell'atlante di un'immagine dell'acqua (cresta, schizzi, scia, cascata) tinta di `foam`: il bianco diventa quel
 * colore, i grigi e gli azzurri le sue ombre, secondo quanto sono chiari. Si prepara la prima volta; senza tinta, o finché l'immagine non c'è, resta com'è.
 */
export function foamSprite(atlas: AtmosphereAtlas, name: string, foam: string | undefined): string {
  if (!foam) return name;
  const tinted = `foam:${foam.toLowerCase()}/${name}`;
  if (atlas.get(tinted)) return tinted;
  const src = atlas.get(name);
  if (!src) return name;
  const rgb = [1, 3, 5].map((i) => parseInt(foam.slice(i, i + 2), 16) / 255);
  const canvas = document.createElement('canvas');
  canvas.width = src.width * src.frameCount;
  canvas.height = src.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(src.img, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    const light = Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
    for (let k = 0; k < 3; k++) d[i + k] = Math.round(light * rgb[k]);
  }
  ctx.putImageData(pixels, 0, 0);
  atlas.registerCanvas(tinted, canvas, src.xorigin, src.yorigin, src.frameCount);
  return tinted;
}

/** Una tinta `#rrggbb` più scura: `amount` è quanto ne resta, da 0 a 1. */
export function shadeOf(color: string, amount: number): string {
  return `#${[1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * amount).toString(16).padStart(2, '0')).join('')}`;
}

/** Disegna l'acqua davanti al mondo: il velo, i fasci di luce e la cresta animata sulla superficie (riga `waterLevelY` del livello). */
export function drawBiomeWater(
  ctx: CanvasRenderingContext2D,
  atlas: AtmosphereAtlas,
  biome: BiomeKey,
  night: boolean,
  waterLevelY: number,
  camX: number,
  camY: number,
  tick: number
): void {
  const look = waterLookOf(biome, night);
  const plugin = pluginBiome(biome);
  const crestName = look.surface && plugin ? pluginImageName(plugin, look.surface) : foamSprite(atlas, 'spr_water', look.foam);
  const crest = atlas.get(crestName);
  const sy = Math.floor(waterLevelY - camY);
  if (sy >= SCREEN_HEIGHT + (crest?.yorigin ?? 0)) return;

  const topY = Math.max(0, sy);
  ctx.save();
  ctx.fillStyle = look.color;
  ctx.fillRect(0, topY, SCREEN_WIDTH, SCREEN_HEIGHT - topY);

  // Fasci di luce in diagonale che ondeggiano piano
  if (look.rays && SCREEN_HEIGHT - topY > 12) {
    ctx.fillStyle = look.rays;
    const shift = ((Math.floor(camX * 0.45) % 56) + 56) % 56;
    for (let i = -1; i < 10; i++) {
      const bx = i * 56 - shift + Math.round(Math.sin(tick * 0.045 + i * 1.1) * 8);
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

  if (crest && crest.width > 0 && sy + crest.height - crest.yorigin > 0) {
    const frame = Math.floor(tick / (look.surfaceTicks ?? 6));
    for (let x = -wrap(camX, crest.width); x < SCREEN_WIDTH + crest.width; x += crest.width) atlas.draw(ctx, crestName, frame, x, sy);
  }
  ctx.restore();
}
