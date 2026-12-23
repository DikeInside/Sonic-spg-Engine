/**
 * Meteo dei plugin di bioma (Milestone 9, blocco 3): particelle, velo di colore e lampi, descritti con dei numeri
 * (`BiomePlugin.weather`) e disegnati qui. Niente numeri casuali: posto e passo di ogni particella vengono dal suo
 * numero e dal tick, così lo stesso fotogramma è sempre uguale. Il meteo dei biomi di serie sta nel renderer.
 */
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/constants';
import { accessibility } from '../game/accessibility';
import { type BiomeId, type BiomeKey, baseBiome } from '../game/biome';
import type { BiomePlugin, BiomeWeather, BiomeWeatherLayer, BiomeWeatherLook } from '../game/plugins';
import { pluginBiome, pluginImageName } from './biomeImages';

/** Quello che serve dell'atlante per disegnare le immagini del plugin. */
export interface AtmosphereAtlas {
  get(name: string): { width: number; height: number } | undefined;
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
