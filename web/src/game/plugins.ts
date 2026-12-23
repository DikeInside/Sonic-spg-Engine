/**
 * Modular Plugin API for extending Sonic SPG Engine with custom Biomes, Badniks, and Gimmicks
 * in standalone files without modifying core engine modules.
 *
 * Badnik e gimmick registrati qui sono collegati a tutto il gioco: si aggiornano a ogni frame
 * (`LevelObjects.update`), si disegnano (`draw`, o un segnaposto se manca), compaiono nelle
 * schede NEMICI e GIMMICK dell'editor, si salvano nei livelli (`pluginBadniks` / `pluginGimmicks`)
 * e passano dalla validazione dei livelli condivisi. Un livello che usa un plugin non registrato
 * si carica lo stesso: quegli oggetti restano fermi e l'editor li mostra come segnaposto.
 */
import type { Player, TerrainMap } from '../engine';
import type { BiomeStyle } from '../gfx/biomeStyle';
import { type BiomeId, isBuiltinBiome } from './biome';
import { BADNIK_KINDS, type BadnikKind, SCENERY_KINDS, type SceneryKind } from './objectTypes';

/** Dove l'editor mette l'oggetto: 'ground' lo appoggia sul pavimento, 'air' resta dove si clicca. */
export type PluginPlacement = 'ground' | 'air';

/** Parametro numerico regolabile nell'Inspector dell'editor e salvato nel livello. */
export interface PluginConfigField {
  key: string;
  label: string;
  default: number;
  min: number;
  max: number;
  step?: number;
}

/** Aspetti dei colpi che un plugin può scegliere (`PluginProjectile.skin`). */
export const PLUGIN_PROJECTILE_SKINS = [
  'icicle',
  'snowball',
  'seed',
  'thorn',
  'sand',
  'scarab',
  'neon',
  'spark',
  'mine',
  'missile',
  'glyph',
  'laser',
  'shard',
] as const;
export type PluginProjectileSkin = (typeof PLUGIN_PROJECTILE_SKINS)[number];

/** Colpo sparato da un badnik plugin: si muove e ferisce come i proiettili dei nemici classici. */
export interface PluginProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity?: number;
  /** Durata in frame (default 120). */
  life?: number;
  /** Raggio di contatto (default 6). */
  radius?: number;
  /** Aspetto del colpo (default: scintilla gialla dei badnik). */
  skin?: PluginProjectileSkin;
  /** Se true, mentre scende si rompe sul pavimento invece di attraversarlo. */
  breakOnFloor?: boolean;
}

/** Disegno di un plugin: coordinate già sullo schermo, origine al centro dell'oggetto. */
/**
 * Disegna un nemico o un gimmick in (screenX, screenY). `biome` è il bioma del livello (uno di serie o l'id di un plugin
 * di bioma; il gioco e l'editor lo passano sempre), per chi vuole un aspetto diverso per bioma: la molla in 8 direzioni
 * prende quello delle molle.
 */
export type PluginDraw<T> = (ctx: CanvasRenderingContext2D, inst: T, screenX: number, screenY: number, tick: number, biome?: string) => void;

/**
 * Immagine di un plugin di bioma (Milestone 9, blocco 3): un file (PNG, relativo al sito o assoluto, anche `data:`) o
 * una tela disegnata dal plugin. Più fotogrammi stanno uno accanto all'altro, larghi uguali.
 */
export interface BiomeImage {
  url?: string;
  canvas?: HTMLCanvasElement;
  /** Punto d'appoggio dentro il fotogramma (di serie 0, 0). */
  xorigin?: number;
  yorigin?: number;
  /** Fotogrammi, uno accanto all'altro (di serie 1). */
  frames?: number;
}

/** Una fascia del cielo: un'immagine ripetuta in orizzontale, che scorre più piano del terreno. */
export interface BiomeSkyLayer {
  /** Nome di un'immagine del plugin (una chiave di `images`). */
  image: string;
  /** Riga dello schermo del bordo alto della fascia (0 = in cima). */
  y: number;
  /** Quanto scorre con la camera in orizzontale: 0 ferma, 1 come il terreno. */
  speed: number;
  /** Quanto sale e scende con la camera (di serie 0: ferma in verticale). */
  speedY?: number;
  /** Scorrimento da sola, in px per fotogramma, come le nuvole (di serie 0). */
  drift?: number;
}

/** Colori e fasce di un cielo. */
export interface BiomeSkyLook {
  /** Colori dall'alto in basso, in sfumatura (uno solo: tinta unita). */
  colors: string[];
  /** Fasce dalla più lontana alla più vicina. */
  layers?: BiomeSkyLayer[];
}

/** Il cielo di un bioma: quello del giorno (Act 1) e, se c'è, quello dell'Act 2 (`night`). */
export interface BiomeSky extends BiomeSkyLook {
  night?: BiomeSkyLook;
}

/**
 * Una fascia di particelle del meteo: fiocchi, gocce, braci, foglie, bolle. Ognuna va a un passo un po' diverso (fra tre
 * quarti e cinque quarti di quello scritto qui) e ricompare dal lato opposto quando esce dallo schermo.
 */
export interface BiomeWeatherLayer {
  /** Quante sullo schermo, da 1 a 120. */
  count: number;
  /** Colori, uno per particella a turno, anche trasparenti (di serie bianco). Non servono con `image`. */
  colors?: string[];
  /** Larghezza e altezza in px (di serie 1×1): `[1, 6]` è una goccia, `[8, 1]` una raffica di sabbia. */
  size?: [number, number];
  /** Nome di un'immagine del plugin, al posto del rettangolo di colore; i suoi fotogrammi scorrono. */
  image?: string;
  /** Per quanti tick resta ogni fotogramma di `image` (di serie 8). */
  frameTicks?: number;
  /** Px per tick verso il basso (negativo: salgono; di serie 0). */
  fall?: number;
  /** Px per tick verso destra (negativo: verso sinistra; di serie 0). */
  wind?: number;
  /** Quanto ondeggiano a destra e a sinistra, in px (di serie 0). */
  sway?: number;
  /** Quanto scorrono con la camera: 0 ferme sullo schermo, 1 come il terreno (di serie 0.35). */
  speed?: number;
  /** Dove si vedono nei livelli con l'acqua: sopra (`air`, di serie), sotto (`water`) o dappertutto. */
  where?: 'air' | 'water' | 'everywhere';
}

/** Particelle, velo di colore e lampi di un meteo. Tutto facoltativo: `{}` è il sereno. */
export interface BiomeWeatherLook {
  layers?: BiomeWeatherLayer[];
  /** Velo di colore su tutto il mondo, dall'alto in basso: colori trasparenti, per esempio `rgba(255, 80, 16, 0.06)`. */
  tint?: string[];
  /**
   * Un lampo su tutto lo schermo ogni `every` tick circa (almeno 120, due secondi), lungo `ticks` (di serie 4, al
   * massimo 12). Con «riduci lampi» non si vede.
   */
  flash?: { color: string; every: number; ticks?: number };
}

/** Il meteo di un bioma: quello del giorno (Act 1) e, se c'è, quello dell'Act 2 (`night`). */
export interface BiomeWeather extends BiomeWeatherLook {
  night?: BiomeWeatherLook;
}

/** Colori e cresta dell'acqua di un bioma. Cambia solo il disegno: nuoto, aria e correnti restano quelli del gioco. */
export interface BiomeWaterLook {
  /** Il velo d'acqua davanti al mondo: un colore trasparente, per esempio `rgba(60, 110, 20, 0.45)`. */
  color: string;
  /** Colore dei fasci di luce che scendono dalla superficie, molto trasparente; senza, niente fasci. */
  rays?: string;
  /** Tinta `#rrggbb` della schiuma: cresta, schizzi e scia di chi corre sull'acqua (di serie bianca). */
  foam?: string;
  /**
   * Cresta propria: nome di un'immagine del plugin, ripetuta in orizzontale sulla superficie, col punto d'appoggio
   * (`yorigin`) al pelo dell'acqua. `foam` non la tinge.
   */
  surface?: string;
  /** Per quanti tick resta ogni fotogramma della cresta (di serie 6). */
  surfaceTicks?: number;
}

/** L'acqua di un bioma: quella del giorno (Act 1) e, se c'è, quella dell'Act 2 (`night`). */
export interface BiomeWater extends BiomeWaterLook {
  night?: BiomeWaterLook;
}

/** Come si vede una scenografia del gioco in un bioma dei plugin. Al suo posto si può scrivere solo il nome dell'immagine. */
export interface BiomeSceneryLook {
  /** Nome di un'immagine del plugin; il punto d'appoggio è dove la scenografia tocca terra. */
  image: string;
  /** Per quanti tick resta ogni fotogramma (di serie 8). */
  frameTicks?: number;
  /** Nome nell'editor al posto di quello di serie («Palma», «Cactus»). */
  label?: string;
}

/**
 * Come si vede un nemico del gioco in un bioma dei plugin: immagini rivolte a sinistra, col punto d'appoggio al centro
 * del nemico. Movimento, colpi e contatto restano quelli del gioco. Un'immagine non ancora arrivata lascia quella di
 * serie: mai un nemico invisibile.
 */
export interface BiomeBadnikLook extends BiomeSceneryLook {
  /** Mentre si ferma e prende la mira (Crabmeat, Buzz Bomber, Coconuts, Newtron); senza, `image`. */
  aim?: string;
  /** Mentre spara; senza, `image`. */
  fire?: string;
  /** Il suo colpo, o le sfere che girano intorno a Sol; senza, quello di serie. */
  shot?: string;
}

/** Respingenti propri: l'immagine ha il punto d'appoggio al centro (di serie sono larghi circa 28 px). */
export interface BiomeBumperLook extends BiomeSceneryLook {
  /** Mentre respinge: 16 tick, 4 per fotogramma; senza, `image`. */
  hit?: string;
}

/** Molle proprie: per direzione e colore, il nome di un'immagine del plugin (vedi `BiomePlugin.springImages`). */
export type BiomeSpringImages = Partial<Record<'v' | 'd' | 'h', Partial<Record<'red' | 'yellow', string>>>>;

/**
 * Bioma nuovo (Milestone 8, punto 13). Il suo `style` (terreno, ponti, piattaforme, blocchi) si disegna davvero;
 * cielo, parallasse, meteo, scenografie e acqua li prende dal bioma di serie `base` se non li
 * porta da sé (`sky`, `weather`, `scenery`, `water`), e così l'aspetto dei nemici (`badniks`). Si sceglie nell'editor con il pulsante del bioma e si salva nel livello con il suo `id`:
 * un livello che lo usa si apre anche dove il plugin non c'è (con l'aspetto di Emerald), e lo conserva al salvataggio.
 */
export interface BiomePlugin {
  id: string;
  /** Nome sul pulsante del bioma nell'editor. */
  label: string;
  /** Terreno, ponti, piattaforme e blocchi: usati dal gioco e dalle anteprime dell'editor. */
  style: BiomeStyle;
  /** Bioma di serie da cui prende cielo, parallasse, meteo, scenografie e acqua (di serie `emerald`). */
  base?: BiomeId;
  /** Le molle: il disegno di un bioma di serie (di serie quello di `base`). */
  springs?: BiomeId;
  /**
   * Immagini proprie, per nome. Un nome di `style` (terreno, ponti, piattaforme, blocchi), del cielo o delle molle
   * che è una chiave di `images` usa quell'immagine; gli altri sono immagini del gioco.
   */
  images?: Record<string, BiomeImage>;
  /** Cielo proprio, con colori e fasce; senza, cielo e parallasse del bioma `base`. */
  sky?: BiomeSky;
  /**
   * Meteo: quello di un bioma di serie (per esempio `'ice'`) o uno proprio (`{}` è il sereno). Senza, quello del bioma
   * `base`. Con `weather` lo sfondo del `base` perde le sue particelle lontane, così i due meteo non si mescolano.
   */
  weather?: BiomeId | BiomeWeather;
  /** Acqua: quella di un bioma di serie (per esempio `'ruins'`) o una propria. Senza, quella del bioma `base`. */
  water?: BiomeId | BiomeWater;
  /**
   * Scenografie del gioco ridisegnate: per tipo (`palm`, `cactus`, `waterfall`…), un'immagine di `images`. Il livello
   * resta fatto di palme e cactus: senza il plugin si vedono quelli. Le altre restano di serie.
   */
  scenery?: Partial<Record<SceneryKind, string | BiomeSceneryLook>>;
  /** Nemici del gioco ridisegnati: per tipo (`motobug`, `crabmeat`…), un'immagine di `images` o più d'una. */
  badniks?: Partial<Record<BadnikKind, string | BiomeBadnikLook>>;
  /** Respingenti propri: un'immagine di `images`, o due. Senza, quelli del bioma `base`. */
  bumper?: string | BiomeBumperLook;
  /** Colori degli sbuffi quando l'eroe atterra o frena (foglie, neve, sabbia), a turno. Senza, quelli del bioma `base`. */
  dust?: readonly string[];
  /**
   * Molle proprie, per direzione (`v` in su, `d` in diagonale, `h` di lato) e colore: un'immagine di `images` con
   * i 10 fotogrammi e il punto d'appoggio delle molle classiche. Quelle che mancano prendono il disegno di `springs`.
   */
  springImages?: BiomeSpringImages;
  /** Nome della Zona che un livello prende passando a questo bioma nell'editor (di serie `label` in maiuscolo). */
  zoneName?: string;
  /**
   * Musica: una traccia di serie (per esempio `'neon'`) o l'id di una musica registrata con `registerMusicPlugin`.
   * Senza, quella del bioma `base`.
   */
  defaultMusic?: string;
}

/**
 * Musica aggiunta da un plugin: un file audio con, se serve, un'introduzione che suona una volta sola.
 * `loopStart` e `loopEnd` in secondi: finita l'introduzione la musica ripete il tratto da `loopStart` a `loopEnd`
 * (di serie tutto il file).
 */
export interface MusicPlugin {
  id: string;
  /** Indirizzo del file (relativo al sito o assoluto). */
  url: string;
  loopStart?: number;
  loopEnd?: number;
}

export interface BadnikPluginContext {
  player: Player;
  /** Chi il nemico può ferire: l'eroe e, se lo guida il secondo giocatore, Tails (fornito dal gioco; nei test può mancare). */
  players?: readonly Player[];
  terrain: TerrainMap;
  tick: number;
  /** Ferisce l'eroe, o chi è `target` fra i `players`. */
  damagePlayer: (sourceX: number, isSpike?: boolean, target?: Player) => void;
  awardScore: (points: number, x: number, y: number) => void;
  /** Spara un colpo nemico (fornito dal gioco; nei test può mancare). */
  spawnProjectile?: (p: PluginProjectile) => void;
  /** Suona uno degli effetti in `PLUGIN_SOUNDS`. */
  playSound?: (sound: PluginSound) => void;
  /** Stato di un canale dei collegamenti (vedi `GimmickPluginContext.signal`). */
  signal?: (channel: number) => boolean;
}

/** Livello di disegno di un plugin rispetto all'eroe: dietro (di serie) o davanti. */
export type PluginDrawLayer = 'behind' | 'front';

/** Quanti canali hanno i collegamenti fra oggetti: da 0 a 255. */
export const PLUGIN_SIGNAL_CHANNELS = 256;

/** Passato a `onRespawn` quando l'eroe rinasce a un segnapunti. */
export interface PluginRespawnContext {
  tick: number;
  /** Rimette un canale dei collegamenti (per esempio: richiude la porta che l'interruttore aveva aperto). */
  setSignal: (channel: number, on: boolean) => void;
}

/** Asse di una specchiatura: `'h'` scambia destra e sinistra, `'v'` sopra e sotto. */
export type MirrorAxis = 'h' | 'v';

/**
 * Come cambia un oggetto di un plugin quando l'editor specchia un blocco: i parametri nuovi (quelli che mancano restano
 * com'erano) e di quanto spostarlo, in px, dal punto specchiato (per chi non è centrato sul suo punto d'appoggio).
 */
export interface PluginMirror {
  config?: Record<string, number>;
  dx?: number;
  dy?: number;
}

/**
 * Riceve i parametri dell'oggetto, completi dei valori di serie. `null`: così girato non funziona, e il blocco si posa
 * senza. Se la funzione manca l'oggetto si sposta soltanto; sottosopra restano solo quelli `placement: 'air'`.
 */
export type PluginMirrorFn = (config: Readonly<Record<string, number>>, axis: MirrorAxis) => PluginMirror | null;

export interface BadnikInstance {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
  data: Record<string, unknown>;
  /** true = non tocca e non si fa toccare (sepolto, nascosto, in ricrescita). Lo decide `step`. */
  intangible?: boolean;
  /** true = ferisce anche l'eroe che arriva in attacco (punte fuori, metallo rovente); invincibilità e Super lo battono. */
  armored?: boolean;
}

export interface BadnikPlugin {
  kind: string;
  label: string;
  /**
   * Raggio di contatto: l'eroe che arriva in attacco (salto, rotolata, spindash) lo distrugge,
   * altrimenti viene ferito. Anche Tails in volo e la spalla in attacco lo abbattono.
   */
  hitboxRadius: number;
  create: (x: number, y: number, config?: Record<string, unknown>) => BadnikInstance;
  step: (inst: BadnikInstance, ctx: BadnikPluginContext) => void;
  /** Descrizione mostrata come suggerimento sul pulsante dell'editor. */
  description?: string;
  /** Bioma per cui è pensato (es. 'ice'): l'editor lo indica nel suggerimento. Si può usare ovunque. */
  biome?: string;
  /** Default 'ground': appoggiato al pavimento, centro a `hitboxRadius` sopra il suolo. */
  placement?: PluginPlacement;
  /** Parametri regolabili nell'Inspector, passati a `create` dentro `config`. */
  config?: PluginConfigField[];
  /** Come si specchia in un blocco dell'editor (vedi `PluginMirrorFn`). */
  mirror?: PluginMirrorFn;
  draw?: PluginDraw<BadnikInstance>;
  /** Chiamata quando l'eroe rinasce a un segnapunti (anche per i badnik già battuti: può rimetterli in vita). */
  onRespawn?: (inst: BadnikInstance, ctx: PluginRespawnContext) => void;
}

/**
 * Effetti sonori del gioco che un plugin può suonare. I primi sette passano come gli eventi degli oggetti del gioco
 * (`break_ledge` fa anche tremare lo schermo); gli altri sono solo suoni, senza effetti sul gioco.
 */
export const PLUGIN_SOUNDS = [
  'spring',
  'dash_pad',
  'bumper',
  'push',
  'break_ledge',
  'flame_jet',
  'projectile',
  'ring',
  'checkpoint',
  'wall_break',
  'explosion',
  'splash',
  'land',
  'grab',
  'jump',
  'roll',
  'skid',
  'menu_move',
  'menu_confirm',
  'warp_enter',
  'warp_exit',
  'bubble_bounce',
  'lightning_jump',
  'boss_hit',
  'tally_tick',
] as const;
export type PluginSound = (typeof PLUGIN_SOUNDS)[number];
/** I suoni che passano come eventi degli oggetti (gli stessi di prima dell'estensione dei suoni). */
export const PLUGIN_EVENT_SOUNDS: readonly PluginSound[] = ['spring', 'dash_pad', 'bumper', 'push', 'break_ledge', 'flame_jet', 'projectile'];

export interface GimmickPluginContext {
  player: Player;
  terrain: TerrainMap;
  tick: number;
  /** Tails, se c'è nel livello: lo guida il computer, o il secondo giocatore se `sidekick.secondPlayer`. */
  sidekick?: Player;
  /** Suona uno degli effetti in `PLUGIN_SOUNDS`. */
  playSound?: (sound: PluginSound) => void;
  /**
   * Collegamenti fra oggetti (interruttore → porta): stato di un canale da 0 a 255, com'era alla fine del fotogramma
   * precedente. Così l'ordine degli oggetti nel livello non conta.
   */
  signal?: (channel: number) => boolean;
  /** Accende o spegne un canale: resta così finché qualcuno non lo cambia; gli altri lo vedono dal fotogramma dopo. */
  setSignal?: (channel: number, on: boolean) => void;
}

/**
 * Solido a scatola: pieno su tutti i lati come un blocco da spingere. Ci si sta sopra (e si viene portati se si
 * sposta), si sbatte la testa sotto, ci si ferma contro i lati.
 */
export interface GimmickSolidBox {
  /** Mezza larghezza e mezza altezza, in px (al massimo 256). */
  halfW: number;
  halfH: number;
  /** Centro della scatola; di serie il punto dell'oggetto (`inst.x`, `inst.y`). */
  cx?: number;
  cy?: number;
  /** Spostamento della scatola in questo frame: chi ci sta sopra si muove con lei. */
  dx?: number;
  dy?: number;
}

/** Piano su cui si sta in piedi: il gioco ci appoggia eroe e Tails e li porta con sé. */
export interface GimmickSolidTop {
  /** Mezza larghezza del piano, in px. */
  halfW: number;
  /** y del piano (dove poggiano i piedi). */
  topY: number;
  /** Spostamento del piano in questo frame: chi ci sta sopra si muove con lui. */
  dx?: number;
  dy?: number;
}

export interface GimmickInstance {
  x: number;
  y: number;
  data: Record<string, unknown>;
  /** Se c'è, il gimmick è una piattaforma: impostarlo in `step` a ogni frame (null = non solida). */
  solid?: GimmickSolidTop | null;
  /** Se c'è, il gimmick è un solido a scatola, pieno su tutti i lati: impostarlo in `step` a ogni frame. */
  solidBox?: GimmickSolidBox | null;
  /** Lo scrive il gioco: quanti personaggi stavano sul piano nel frame precedente. */
  carrying?: number;
  /**
   * Se true, chi il gimmick tiene (`objectControl` preso nel suo `step`) non si fa male finché lo tiene: nemici, colpi e
   * pericoli non lo feriscono (un tubo di vetro). I colpi che lo toccano rimbalzano via; i nemici che tocca in palla si
   * abbattono come sempre.
   */
  shieldsHeld?: boolean;
  /**
   * Fascia in x del mondo che il disegno copre, per gli oggetti che si allontanano dal loro punto (un aquilone in volo):
   * il gioco non disegna il gimmick solo quando tutta la fascia è fuori schermo. Senza, conta il punto dell'oggetto.
   */
  drawSpan?: { minX: number; maxX: number } | null;
}

export interface GimmickPlugin {
  kind: string;
  label: string;
  create: (x: number, y: number, config?: Record<string, unknown>) => GimmickInstance;
  step: (inst: GimmickInstance, ctx: GimmickPluginContext) => void;
  description?: string;
  /** Bioma per cui è pensato (es. 'neon'): l'editor lo indica nel suggerimento. Si può usare ovunque. */
  biome?: string;
  /** Default 'ground': la base dell'oggetto poggia sul pavimento. */
  placement?: PluginPlacement;
  /** Mezza larghezza e mezza altezza del riquadro di selezione nell'editor (default 16). */
  size?: number;
  /**
   * Riquadro di selezione nell'editor rispetto al punto d'appoggio, per oggetti non quadrati
   * (larghi, alti o che cambiano misura coi parametri). Se manca si usa `size`.
   */
  editorBox?: (config: Record<string, number>) => PluginEditorBox;
  config?: PluginConfigField[];
  /** Come si specchia in un blocco dell'editor (vedi `PluginMirrorFn`). */
  mirror?: PluginMirrorFn;
  draw?: PluginDraw<GimmickInstance>;
  /** Livello di disegno: 'behind' (di serie, dietro l'eroe) o 'front' (davanti, come l'arco dei loop). */
  layer?: PluginDrawLayer;
  /**
   * Seconda parte del disegno, davanti all'eroe, per un gimmick che lo avvolge (il cavatappi: metà di ogni giro della
   * rotaia passa davanti). Si disegna dopo l'eroe, qualunque sia `layer`; stessi argomenti di `draw`.
   */
  drawFront?: PluginDraw<GimmickInstance>;
  /** Chiamata quando l'eroe rinasce a un segnapunti: per rimettere il gimmick com'era. */
  onRespawn?: (inst: GimmickInstance, ctx: PluginRespawnContext) => void;
}

/** Bordi del riquadro di selezione, in px rispetto al punto d'appoggio (left e top di solito negativi). */
export interface PluginEditorBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Limite dei bordi di `editorBox`: oltre, il riquadro viene ristretto. */
export const PLUGIN_EDITOR_BOX_MAX = 256;

/** Valori iniziali dei parametri di un plugin, poi sovrascritti da quelli salvati nel livello. */
export function pluginConfigDefaults(fields: PluginConfigField[] | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of fields ?? []) out[f.key] = f.default;
  return out;
}

/** Porta un valore nei limiti del campo (arrotondato al passo); null se non è un numero. */
export function clampPluginConfigValue(field: PluginConfigField, raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (!Number.isFinite(n)) return null;
  const step = field.step && field.step > 0 ? field.step : 0;
  const snapped = step ? Math.round((n - field.min) / step) * step + field.min : n;
  return Math.max(field.min, Math.min(field.max, Number(snapped.toFixed(6))));
}

const biomeRegistry = new Map<string, BiomePlugin>();
const musicRegistry = new Map<string, MusicPlugin>();
const badnikRegistry = new Map<string, BadnikPlugin>();
const gimmickRegistry = new Map<string, GimmickPlugin>();

function assertValidId(id: string, kind: string): void {
  if (!/^[a-z0-9_-]{2,40}$/.test(id) || id in Object.prototype) {
    throw new Error(`Invalid ${kind} plugin id "${id}": use 2-40 lowercase letters, digits, '-' or '_'.`);
  }
}

export function registerBiomePlugin(plugin: BiomePlugin): void {
  assertValidId(plugin.id, 'biome');
  checkBiome(plugin);
  biomeRegistry.set(plugin.id, plugin);
}

/** Numeri di una fascia del meteo: `[nome, minimo, massimo]`. */
const WEATHER_NUMBERS = [
  ['fall', -32, 32],
  ['wind', -32, 32],
  ['sway', -64, 64],
  ['speed', 0, 2],
] as const;

/** Immagini, cielo, meteo, acqua, scenografie, nemici, respingenti, sbuffi e molle di un bioma: ogni immagine ha un file o una tela, ogni nome usato c'è, i numeri tornano. */
function checkBiome(plugin: BiomePlugin): void {
  const fail = (what: string) => {
    throw new Error(`Biome plugin "${plugin.id}": ${what}.`);
  };
  const images = plugin.images ?? {};
  if (typeof images !== 'object' || images === null) fail('images must be an object');
  const has = (key: unknown) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(images, key);
  for (const [key, im] of Object.entries(images)) {
    const hasUrl = typeof im?.url === 'string' && im.url.length > 0;
    const hasCanvas = !!im?.canvas && typeof im.canvas === 'object';
    if (!hasUrl && !hasCanvas) fail(`image "${key}" needs a url or a canvas`);
    if (im.frames !== undefined && !(Number.isInteger(im.frames) && im.frames >= 1)) fail(`image "${key}" frames must be a whole number from 1`);
  }
  const looks = plugin.sky ? [plugin.sky, ...(plugin.sky.night ? [plugin.sky.night] : [])] : [];
  for (const look of looks) {
    if (!Array.isArray(look.colors) || look.colors.length === 0 || look.colors.some((c) => typeof c !== 'string')) {
      fail('sky colors must be a list of colours');
    }
    for (const layer of look.layers ?? []) {
      if (!has(layer.image)) fail(`sky layer image "${String(layer.image)}" is not in images`);
      if (![layer.y, layer.speed, layer.speedY ?? 0, layer.drift ?? 0].every(Number.isFinite)) fail('sky layer numbers must be finite');
    }
  }
  const isLook = (v: unknown) => typeof v === 'object' && v !== null && !Array.isArray(v);
  const colorList = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every((c) => typeof c === 'string');
  const within = (v: unknown, min: number, max: number) => typeof v === 'number' && v >= min && v <= max;
  if (typeof plugin.weather === 'string') {
    if (!isBuiltinBiome(plugin.weather)) fail(`weather "${plugin.weather}" is not a built-in biome`);
  } else if (plugin.weather !== undefined) {
    if (!isLook(plugin.weather)) fail('weather must be a built-in biome or an object');
    if (plugin.weather.night !== undefined && !isLook(plugin.weather.night)) fail('weather night must be an object');
    for (const look of [plugin.weather, plugin.weather.night ?? {}]) {
      if (look.layers !== undefined && !Array.isArray(look.layers)) fail('weather layers must be a list');
      if ((look.layers?.length ?? 0) > 8) fail('weather can have at most 8 layers');
      for (const layer of look.layers ?? []) {
        if (!Number.isInteger(layer.count) || !within(layer.count, 1, 120)) fail('weather count must be a whole number from 1 to 120');
        if (layer.image !== undefined && !has(layer.image)) fail(`weather image "${String(layer.image)}" is not in images`);
        if (layer.colors !== undefined && !colorList(layer.colors)) fail('weather colors must be a list of colours');
        if (layer.size !== undefined && !(Array.isArray(layer.size) && layer.size.length === 2 && layer.size.every((n) => Number.isInteger(n) && within(n, 1, 64)))) {
          fail('weather size must be two whole numbers from 1 to 64');
        }
        if (layer.frameTicks !== undefined && !within(layer.frameTicks, 1, 600)) fail('weather frameTicks must be from 1 to 600');
        for (const [key, min, max] of WEATHER_NUMBERS) {
          if (layer[key] !== undefined && !within(layer[key], min, max)) fail(`weather ${key} must be a number from ${min} to ${max}`);
        }
        if (layer.where !== undefined && !['air', 'water', 'everywhere'].includes(layer.where)) fail('weather where must be air, water or everywhere');
      }
      if (look.tint !== undefined && !colorList(look.tint)) fail('weather tint must be a list of colours');
      if (look.flash !== undefined) {
        const { color, every, ticks = 4 } = look.flash;
        if (typeof color !== 'string') fail('weather flash needs a color');
        if (!within(every, 120, 36000)) fail('weather flash every must be from 120 to 36000 ticks');
        if (!within(ticks, 1, 12)) fail('weather flash ticks must be from 1 to 12');
      }
    }
  }
  if (typeof plugin.water === 'string') {
    if (!isBuiltinBiome(plugin.water)) fail(`water "${plugin.water}" is not a built-in biome`);
  } else if (plugin.water !== undefined) {
    for (const look of [plugin.water, ...(plugin.water?.night === undefined ? [] : [plugin.water.night])]) {
      if (!isLook(look)) fail('water must be a built-in biome or an object');
      if (typeof look.color !== 'string' || look.color.length === 0) fail('water needs a color');
      if (look.rays !== undefined && typeof look.rays !== 'string') fail('water rays must be a colour');
      if (look.foam !== undefined && !(typeof look.foam === 'string' && /^#[0-9a-f]{6}$/i.test(look.foam))) fail('water foam must be a #rrggbb colour');
      if (look.surface !== undefined && !has(look.surface)) fail(`water surface "${String(look.surface)}" is not in images`);
      if (look.surfaceTicks !== undefined && !within(look.surfaceTicks, 1, 600)) fail('water surfaceTicks must be from 1 to 600');
    }
  }
  for (const [field, kinds] of [['scenery', SCENERY_KINDS], ['badniks', BADNIK_KINDS]] as const) {
    const table: unknown = plugin[field];
    if (table === undefined) continue;
    if (!isLook(table)) fail(`${field} must be an object`);
    for (const [kind, value] of Object.entries(table as object)) {
      if (!(kinds as readonly string[]).includes(kind)) fail(`${field} "${kind}" is not one of ${kinds.join(', ')}`);
      if (value === undefined) continue;
      const look = typeof value === 'string' ? { image: value } : value;
      if (!isLook(look)) fail(`${field} "${kind}" must be an image name or an object`);
      if (!has(look.image)) fail(`${field} "${kind}" image "${String(look.image)}" is not in images`);
      for (const key of field === 'badniks' ? ['aim', 'fire', 'shot'] : []) {
        if (look[key] !== undefined && !has(look[key])) fail(`${field} "${kind}" ${key} "${String(look[key])}" is not in images`);
      }
      if (look.frameTicks !== undefined && !within(look.frameTicks, 1, 600)) fail(`${field} "${kind}" frameTicks must be from 1 to 600`);
      if (look.label !== undefined && typeof look.label !== 'string') fail(`${field} "${kind}" label must be a text`);
    }
  }
  if (plugin.bumper !== undefined) {
    const look = typeof plugin.bumper === 'string' ? { image: plugin.bumper } : plugin.bumper;
    if (!isLook(look)) fail('bumper must be an image name or an object');
    if (!has(look.image)) fail(`bumper image "${String(look.image)}" is not in images`);
    if (look.hit !== undefined && !has(look.hit)) fail(`bumper hit "${String(look.hit)}" is not in images`);
    if (look.frameTicks !== undefined && !within(look.frameTicks, 1, 600)) fail('bumper frameTicks must be from 1 to 600');
    if (look.label !== undefined && typeof look.label !== 'string') fail('bumper label must be a text');
  }
  if (plugin.dust !== undefined && !colorList(plugin.dust)) fail('dust must be a list of colours');
  for (const byColor of Object.values(plugin.springImages ?? {})) {
    for (const key of Object.values(byColor ?? {})) if (!has(key)) fail(`spring image "${String(key)}" is not in images`);
  }
}

export function unregisterBiomePlugin(id: string): boolean {
  return biomeRegistry.delete(id);
}

export function getBiomePlugin(id: string): BiomePlugin | undefined {
  return biomeRegistry.get(id);
}

/** Biomi dei plugin, nell'ordine di registrazione (il pulsante del bioma dell'editor li propone dopo quelli di serie). */
export function listBiomePlugins(): BiomePlugin[] {
  return [...biomeRegistry.values()];
}

export function registerMusicPlugin(plugin: MusicPlugin): void {
  assertValidId(plugin.id, 'music');
  if (typeof plugin.url !== 'string' || plugin.url.length === 0) throw new Error(`Music plugin "${plugin.id}" needs a url.`);
  musicRegistry.set(plugin.id, plugin);
}

export function unregisterMusicPlugin(id: string): boolean {
  return musicRegistry.delete(id);
}

export function getMusicPlugin(id: string): MusicPlugin | undefined {
  return musicRegistry.get(id);
}

export function registerBadnikPlugin(plugin: BadnikPlugin): void {
  assertValidId(plugin.kind, 'badnik');
  badnikRegistry.set(plugin.kind, plugin);
}

export function unregisterBadnikPlugin(kind: string): boolean {
  return badnikRegistry.delete(kind);
}

export function getBadnikPlugin(kind: string): BadnikPlugin | undefined {
  return badnikRegistry.get(kind);
}

export function registerGimmickPlugin(plugin: GimmickPlugin): void {
  assertValidId(plugin.kind, 'gimmick');
  gimmickRegistry.set(plugin.kind, plugin);
}

export function unregisterGimmickPlugin(kind: string): boolean {
  return gimmickRegistry.delete(kind);
}

export function getGimmickPlugin(kind: string): GimmickPlugin | undefined {
  return gimmickRegistry.get(kind);
}

/** Badnik registrati, nell'ordine di registrazione (per la tavolozza dell'editor). */
export function listBadnikPlugins(): BadnikPlugin[] {
  return [...badnikRegistry.values()];
}

export function listGimmickPlugins(): GimmickPlugin[] {
  return [...gimmickRegistry.values()];
}

export function listPlugins(): { biomes: string[]; badniks: string[]; gimmicks: string[]; music: string[] } {
  return {
    biomes: [...biomeRegistry.keys()],
    music: [...musicRegistry.keys()],
    badniks: [...badnikRegistry.keys()],
    gimmicks: [...gimmickRegistry.keys()],
  };
}

export function clearCustomPlugins(): void {
  biomeRegistry.clear();
  musicRegistry.clear();
  badnikRegistry.clear();
  gimmickRegistry.clear();
}
