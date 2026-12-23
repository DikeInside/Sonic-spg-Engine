/**
 * Scenografie e nemici ridisegnati da un plugin di bioma (Milestone 9, punto 3.5). Il livello resta fatto degli
 * oggetti del gioco (una palma, un Moto Bug): il plugin dà le immagini con cui si vedono nel suo bioma, e chi apre il
 * livello senza il plugin vede quelle di serie. Lo usano il gioco, l'editor e le sue anteprime.
 */
import { type BiomeKey, baseBiome } from '../game/biome';
import type { BadnikKind, EnemyObj, ProjectileObj, SceneryKind } from '../game/objectTypes';
import type { BiomeBadnikLook, BiomeBumperLook, BiomePlugin, BiomeSceneryLook } from '../game/plugins';
import { pluginBiome, pluginImageName } from './biomeImages';
import { drawBiomeBumper } from './zoneObjectsArt';

/** Un'immagine già nell'atlante, come serve qui. */
export interface LookSprite {
  img: CanvasImageSource;
  width: number;
  height: number;
  frameCount: number;
}

export interface LookAtlas {
  get(name: string): LookSprite | undefined;
  draw(ctx: CanvasRenderingContext2D, name: string, frame: number, x: number, y: number, flipX?: 1 | -1): boolean;
}

/** Per quanti tick resta un fotogramma, se il plugin non lo dice. */
const FRAME_TICKS = 8;

const own = <T,>(table: Partial<Record<string, T>> | undefined, key: string): T | undefined =>
  table && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;

const asLook = <T extends object>(v: string | T | undefined): (T & { image: string }) | undefined =>
  (typeof v === 'string' ? { image: v } : v) as (T & { image: string }) | undefined;

/** L'aspetto che il plugin del bioma dà a una scenografia del gioco, se gliene dà uno. */
export function sceneryLook(biome: BiomeKey | undefined, kind: SceneryKind): BiomeSceneryLook | undefined {
  return asLook<BiomeSceneryLook>(own(pluginBiome(biome)?.scenery, kind));
}

/** L'aspetto che il plugin del bioma dà a un nemico del gioco, se gliene dà uno. */
export function badnikLook(biome: BiomeKey | undefined, kind: BadnikKind): BiomeBadnikLook | undefined {
  return asLook<BiomeBadnikLook>(own(pluginBiome(biome)?.badniks, kind));
}

/** L'aspetto che il plugin del bioma dà ai respingenti, se gliene dà uno. */
export function bumperLook(biome: BiomeKey | undefined): BiomeBumperLook | undefined {
  return asLook<BiomeBumperLook>(pluginBiome(biome)?.bumper);
}

/** Nome dato dal plugin a una scenografia, a un nemico o ai respingenti (`bumper`), per i pulsanti e l'Inspector dell'editor. */
export function ownObjectLabel(biome: BiomeKey | undefined, kind: string): string | undefined {
  if (kind === 'bumper') return bumperLook(biome)?.label;
  return (sceneryLook(biome, kind as SceneryKind) ?? badnikLook(biome, kind as BadnikKind))?.label;
}

/** L'immagine di una scenografia ridisegnata e il fotogramma da mostrare; `null` se è di serie o se il file non è arrivato. */
export function ownScenery(
  atlas: Pick<LookAtlas, 'get'>,
  biome: BiomeKey | undefined,
  kind: SceneryKind,
  tick: number
): { name: string; sprite: LookSprite; frame: number } | null {
  const look = sceneryLook(biome, kind);
  if (!look) return null;
  const name = pluginImageName(pluginBiome(biome)!, look.image);
  const sprite = atlas.get(name);
  return sprite ? { name, sprite, frame: Math.floor(tick / (look.frameTicks ?? FRAME_TICKS)) } : null;
}

/** Cascata e colata di lava: l'immagine è il getto, ripetuta in verticale fino in fondo. */
export function isFall(kind: SceneryKind): boolean {
  return kind === 'waterfall' || kind === 'lavafall';
}

/** Disegna il getto di una cascata o di una colata: l'immagine centrata su `sx`, ripetuta da `top` per `height` px. */
export function drawFall(ctx: CanvasRenderingContext2D, spr: LookSprite, frame: number, chunk: number, sx: number, top: number, height: number): void {
  const left = sx - Math.floor(spr.width / 2);
  const f = frame % spr.frameCount;
  for (let y = 0; y < height; y += chunk) {
    const h = Math.min(chunk, height - y);
    ctx.drawImage(spr.img, f * spr.width, 0, spr.width, h, left, top + y, spr.width, h);
  }
}

/** Anteprima di una scenografia ridisegnata sotto il cursore dell'editor. Falso se è di serie: la disegna lo strumento. */
export function drawSceneryGhost(ctx: CanvasRenderingContext2D, atlas: LookAtlas, biome: BiomeKey | undefined, kind: SceneryKind, sx: number, sy: number, tick: number): boolean {
  const look = ownScenery(atlas, biome, kind, tick);
  if (!look) return false;
  if (isFall(kind)) drawFall(ctx, look.sprite, look.frame, look.sprite.height, sx, sy + 6, 96);
  else atlas.draw(ctx, look.name, look.frame, sx, sy);
  return true;
}

/** Le quattro sfere di fuoco che girano intorno a Sol. */
export function drawSolOrbit(ctx: CanvasRenderingContext2D, atlas: LookAtlas, sprite: string, phase: number, sx: number, sy: number, tick: number): void {
  const flip: 1 | -1 = Math.floor(tick / 4) % 2 === 0 ? 1 : -1;
  for (let i = 0; i < 4; i++) {
    const ang = phase * 1.15 + i * (Math.PI / 2);
    atlas.draw(ctx, sprite, 0, Math.round(sx + Math.cos(ang) * 26), Math.round(sy + Math.sin(ang) * 26), flip);
  }
}

/** Verso di un nemico del gioco: 1 guarda a sinistra, come sono disegnati gli sprite; Chopper e Masher non si girano. */
function badnikFlip(e: Pick<EnemyObj, 'kind' | 'vx' | 'facing'>): 1 | -1 {
  if (e.kind === 'chopper' || e.kind === 'masher') return 1;
  const dir = e.kind === 'coconuts' || e.kind === 'newtron' || e.kind === 'sol' ? (e.facing ?? -1) : e.vx;
  return dir > 0 ? -1 : 1;
}

/** L'immagine di un nemico ridisegnato per quello che sta facendo, o `null` se manca. */
function ownBadnikImage(atlas: LookAtlas, plugin: BiomePlugin, look: BiomeBadnikLook, state: EnemyObj['aiState']): string | null {
  const name = pluginImageName(plugin, (state === 'fire' ? look.fire : state === 'hover' ? look.aim : undefined) ?? look.image);
  return atlas.get(name) ? name : null;
}

/**
 * Disegna un nemico del gioco con l'aspetto del plugin del bioma. `alpha` è il mimetismo di Newtron. Falso se il bioma
 * non lo ridisegna o se l'immagine non è ancora arrivata: allora si disegna quello di serie, mai un nemico invisibile.
 */
export function drawOwnBadnik(
  ctx: CanvasRenderingContext2D,
  atlas: LookAtlas,
  biome: BiomeKey | undefined,
  e: Pick<EnemyObj, 'kind' | 'vx' | 'facing' | 'aiState' | 'phase'>,
  sx: number,
  sy: number,
  tick: number,
  alpha = 1
): boolean {
  const look = badnikLook(biome, e.kind);
  if (!look) return false;
  const name = ownBadnikImage(atlas, pluginBiome(biome)!, look, e.aiState);
  if (!name) return false;
  if (alpha < 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
  }
  atlas.draw(ctx, name, Math.floor(tick / (look.frameTicks ?? FRAME_TICKS)), sx, sy, badnikFlip(e));
  if (alpha < 1) ctx.restore();
  if (e.kind === 'sol') drawSolOrbit(ctx, atlas, ownShotImage(atlas, biome, 'sol') ?? 'spr_sol_fireball', e.phase, sx, sy, tick);
  return true;
}

/** L'immagine che il plugin dà ai colpi di un nemico, se c'è ed è arrivata. */
function ownShotImage(atlas: Pick<LookAtlas, 'get'>, biome: BiomeKey | undefined, kind: BadnikKind): string | null {
  const shot = badnikLook(biome, kind)?.shot;
  if (shot === undefined) return null;
  const name = pluginImageName(pluginBiome(biome)!, shot);
  return atlas.get(name) ? name : null;
}

/** Quale nemico del gioco ha sparato un colpo senza un aspetto suo (la scintilla gialla è di Buzz Bomber). */
function shooterOf(pr: ProjectileObj): BadnikKind {
  return pr.coconut ? 'coconuts' : pr.plasmaBolt ? 'newtron' : pr.crabOrb ? 'crabmeat' : 'buzzbomber';
}

/** Disegna il colpo di un nemico con l'immagine del plugin del bioma; falso se è di serie. Non vale per i colpi dei boss. */
export function drawOwnShot(ctx: CanvasRenderingContext2D, atlas: LookAtlas, biome: BiomeKey | undefined, pr: ProjectileObj, sx: number, sy: number, tick: number): boolean {
  const name = ownShotImage(atlas, biome, shooterOf(pr));
  if (!name) return false;
  atlas.draw(ctx, name, Math.floor(tick / 4), sx, sy, pr.vx > 0 ? -1 : 1);
  return true;
}

/** Tick per cui un respingente resta colpito, e quelli di ogni fotogramma. */
const BUMPER_HIT_TICKS = 16;
const BUMPER_FRAME_TICKS = 4;

/**
 * Un respingente com'è nel bioma: l'immagine del plugin, il disegno del bioma di serie o quello classico. `hitTimer` va
 * da 16 a 0 dopo un colpo.
 */
export function drawBumper(ctx: CanvasRenderingContext2D, atlas: LookAtlas, biome: BiomeKey | undefined, sx: number, sy: number, hitTimer: number, tick: number): void {
  const hitFrame = Math.floor((BUMPER_HIT_TICKS - hitTimer) / BUMPER_FRAME_TICKS);
  const look = bumperLook(biome);
  if (look) {
    const own = (key: string | undefined) => {
      const name = key === undefined ? undefined : pluginImageName(pluginBiome(biome)!, key);
      return name !== undefined && atlas.get(name) ? name : null;
    };
    const hit = hitTimer > 0 ? own(look.hit) : null;
    const name = hit ?? own(look.image);
    if (name) {
      atlas.draw(ctx, name, hit ? hitFrame : Math.floor(tick / (look.frameTicks ?? FRAME_TICKS)), sx, sy);
      return;
    }
  }
  if (drawBiomeBumper(ctx, baseBiome(biome), sx, sy, hitTimer, tick)) return;
  atlas.draw(ctx, 'spr_bumper', hitTimer > 0 ? Math.min(3, 1 + hitFrame) : 0, sx, sy);
}
