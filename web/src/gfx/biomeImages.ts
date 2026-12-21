/**
 * Immagini e cielo dei plugin di bioma (Milestone 9, blocco 3). Un plugin di bioma porta le sue immagini (`images`:
 * file o tele) e le usa per nome nello `style`, nel cielo e nelle molle; il gioco le carica nell'atlante la prima volta
 * che disegna il bioma, con un nome tutto suo (`biome:<id>/<nome>`), così non coprono mai quelle del gioco.
 */
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/constants';
import { isBuiltinBiome } from '../game/biome';
import { type BiomePlugin, type BiomeSkyLook, getBiomePlugin } from '../game/plugins';
import type { BiomeStyle } from './biomeStyle';

/** Dove vanno le immagini: l'atlante del gioco (o, nei test, uno finto). */
export interface BiomeImageSink {
  registerCanvas(name: string, canvas: HTMLCanvasElement, xorigin: number, yorigin: number, frameCount?: number): void;
  loadImage(name: string, url: string, xorigin?: number, yorigin?: number, frameCount?: number): void;
}

/** Un'immagine già nell'atlante, come la vede il disegno del cielo. */
export interface SkySprite {
  img: CanvasImageSource;
  width: number;
  height: number;
}

/** Il plugin di un bioma, se il bioma è di un plugin registrato (un plugin con l'id di un bioma di serie non conta). */
export function pluginBiome(biome: string | undefined): BiomePlugin | undefined {
  if (!biome || isBuiltinBiome(biome)) return undefined;
  return getBiomePlugin(biome);
}

/** Nome nell'atlante dell'immagine `key` del bioma `id`. */
export function biomeImageName(id: string, key: string): string {
  return `biome:${id}/${key}`;
}

/** Il nome nell'atlante per un nome usato dal plugin: la sua immagine, se ne ha una con quel nome, se no quello del gioco. */
export function pluginImageName(plugin: BiomePlugin, name: string): string {
  return plugin.images && Object.prototype.hasOwnProperty.call(plugin.images, name) ? biomeImageName(plugin.id, name) : name;
}

/** I campi dello stile che sono immagini. */
const STYLE_IMAGES = ['stoneTex', 'topTex', 'bridge', 'movingPlatform', 'swingChain', 'swingDeck', 'breakWall', 'pushBlock'] as const;

const resolvedStyles = new WeakMap<BiomePlugin, BiomeStyle>();

/** Lo stile del plugin con i nomi delle sue immagini tradotti in quelli dell'atlante (lo stesso oggetto se non ne ha). */
export function pluginStyle(plugin: BiomePlugin): BiomeStyle {
  if (!plugin.images) return plugin.style;
  let s = resolvedStyles.get(plugin);
  if (!s) {
    s = { ...plugin.style };
    for (const k of STYLE_IMAGES) s[k] = pluginImageName(plugin, s[k]);
    resolvedStyles.set(plugin, s);
  }
  return s;
}

/** Per ogni atlante, i plugin le cui immagini sono già state chieste. */
const loaded = new WeakMap<object, WeakSet<BiomePlugin>>();

/**
 * Mette nell'atlante le immagini del plugin del bioma, una volta sola per atlante e per plugin: le tele subito, i file
 * quando arrivano (fino ad allora il terreno usa i colori di riserva dello stile e il cielo salta la fascia).
 */
export function ensureBiomeImages(sink: BiomeImageSink, biome: string | undefined): void {
  const plugin = pluginBiome(biome);
  if (!plugin?.images) return;
  let done = loaded.get(sink);
  if (!done) {
    done = new WeakSet();
    loaded.set(sink, done);
  }
  if (done.has(plugin)) return;
  done.add(plugin);
  for (const [key, im] of Object.entries(plugin.images)) {
    const name = biomeImageName(plugin.id, key);
    const frames = im.frames ?? 1;
    if (im.canvas) sink.registerCanvas(name, im.canvas, im.xorigin ?? 0, im.yorigin ?? 0, frames);
    else if (im.url) sink.loadImage(name, im.url, im.xorigin ?? 0, im.yorigin ?? 0, frames);
  }
}

/** Colori e fasce del cielo del plugin per l'Act (`night` = Act 2, se il plugin ne ha uno). */
export function skyLook(plugin: BiomePlugin, night: boolean): BiomeSkyLook | null {
  if (!plugin.sky) return null;
  return night && plugin.sky.night ? plugin.sky.night : plugin.sky;
}

/**
 * Disegna il cielo di un plugin di bioma: la sfumatura dei colori su tutto lo schermo, poi le fasce, ognuna ripetuta in
 * orizzontale e spostata dalla camera secondo il suo `speed` (e `speedY`, `drift`).
 */
export function drawBiomeSky(
  ctx: CanvasRenderingContext2D,
  atlas: { get(name: string): SkySprite | undefined },
  plugin: BiomePlugin,
  night: boolean,
  camX: number,
  camY: number,
  tick: number
): void {
  const look = skyLook(plugin, night);
  if (!look) return;
  const colors = look.colors.length > 0 ? look.colors : ['#000000'];
  if (colors.length === 1) {
    ctx.fillStyle = colors[0];
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, SCREEN_HEIGHT);
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
    ctx.fillStyle = g;
  }
  ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
  for (const layer of look.layers ?? []) {
    const spr = atlas.get(pluginImageName(plugin, layer.image));
    if (!spr || spr.width <= 0) continue;
    const shift = Math.floor(camX * layer.speed + tick * (layer.drift ?? 0));
    const off = ((shift % spr.width) + spr.width) % spr.width;
    const y = Math.round(layer.y - camY * (layer.speedY ?? 0));
    for (let x = -off; x < SCREEN_WIDTH; x += spr.width) ctx.drawImage(spr.img, 0, 0, spr.width, spr.height, x, y, spr.width, spr.height);
  }
}
