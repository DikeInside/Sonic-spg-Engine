import type { HeroChoice } from '../gfx/menuRenderer';

/**
 * In che ordine arrivano le immagini e quanto si aspettano. Il gioco ne ha più di duecento: scaricate tutte insieme, su
 * una rete lenta l'emblema e il busto dell'eroe arrivavano per ultimi e la schermata d'apertura si vedeva a pezzi. Ora
 * si scaricano a gruppi (apertura, menu, tutto il resto) e ogni schermata aspetta il suo.
 */

/** Quello che serve alla scritta iniziale. */
export const SPLASH_SPRITES: readonly string[] = ['spr_font_large', 'spr_ring'];

const BUSTS: Record<HeroChoice, string> = {
  sonic_tails: 'spr_title_bust_sonic_tails',
  sonic: 'spr_title_bust_sonic',
  tails: 'spr_title_bust_tails',
  knuckles: 'spr_title_bust_knuckles',
};
export const bustSprite = (hero: HeroChoice): string => BUSTS[hero];

/** La schermata d'apertura intera, con il busto dell'eroe scelto l'ultima volta. */
export const titleSprites = (hero: HeroChoice): string[] => [
  ...SPLASH_SPRITES,
  'spr_title_emblem',
  bustSprite(hero),
  'spr_font_small',
  'spr_sparkle',
  ...Array.from({ length: 8 }, (_, i) => `spr_bg_ehz_${i + 1}`),
  'ehz_grass_128',
  'spr_palm_ehz',
  'spr_asset_ghz_1',
  'spr_asset_ghz_2',
];

/** Gli altri busti (si cambia eroe dal titolo) e i menu. */
export const MENU_SPRITES: readonly string[] = [
  ...Object.values(BUSTS),
  'spr_gui_emerald',
  'spr_gui_save_sonic',
  'spr_gui_save_tails',
  'spr_gui_save_knuckles',
  'spr_sonic_idle',
  'spr_tails_idle',
  'spr_tails_tail_idle',
  'spr_knuckles_idle',
];

/** I nomi dell'elenco delle immagini divisi in gruppi, ognuno una volta sola; l'ultimo gruppo è tutto il resto. */
export function loadGroups(names: readonly string[], first: ReadonlyArray<readonly string[]>): string[][] {
  const left = new Set(names);
  const groups = first.map((g) => g.filter((n) => left.delete(n)));
  return [...groups, [...left]].filter((g) => g.length > 0);
}

/** L'introduzione (fotogrammi): la scritta compare, il lampo bianco porta alla schermata d'apertura. */
export const INTRO_TEXT = 6;
export const INTRO_FLASH = 44;
export const INTRO_END = 52;
/** Dopo tanti fotogrammi d'attesa (10 secondi) si va avanti comunque: un'immagine persa non blocca il gioco. */
export const LOAD_WAIT_MAX = 600;

/**
 * Il fotogramma dopo dell'introduzione. Si ferma prima della scritta finché mancano le lettere, e prima del lampo finché
 * manca la schermata d'apertura.
 */
export function nextIntroFrame(frame: number, splashReady: boolean, titleReady: boolean, waited: number): number {
  if (waited < LOAD_WAIT_MAX) {
    if (frame === INTRO_TEXT - 1 && !splashReady) return frame;
    if (frame === INTRO_FLASH - 1 && !titleReady) return frame;
  }
  return frame + 1;
}
