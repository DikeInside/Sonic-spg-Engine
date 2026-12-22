/**
 * File della cartella `assets/` che il gioco non carica mai.
 *
 * Restano nel repository (sono i sorgenti degli strumenti Python in `tools/`
 * e materiale di lavoro), ma il build li toglie da `web/dist`, così il sito
 * pubblicato pesa circa 30 MB in meno. Le cartelle finiscono con `/`.
 *
 * Il test `tests/assetPublishing.test.ts` controlla che nessuna voce sia
 * nominata nel codice del gioco: se un giorno uno di questi file serve,
 * toglilo da qui.
 */
export const UNPUBLISHED_ASSETS: readonly string[] = [
  // Immagini sorgente e fogli usati solo dagli strumenti in tools/.
  'raw/',
  'backgrounds/',
  'sprites/',
  'tiles/',
  // Effetti sonori generati da tools/generate_audio.py: il gioco usa orbinaut_audio/.
  'sfx/',
  // Versioni FM non collegate a nessuna traccia (il gioco usa le .ogg).
  'music/act_clear_fm.wav',
  'music/boss_fm.wav',
  'music/drowning_fm.wav',
  'music/emerald_coast_fm.wav',
  'music/emerald_coast_act2_fm.wav',
  'music/invincibility_fm.wav',
  'music/title_fm.wav',
  'music/stage_theme.ogg',
  'music/act_clear.ogg',
  'orbinaut_audio/snd_break_block.wav',
];

/** true se il percorso (relativo ad assets/, con `/`) non va pubblicato. */
export function isUnpublishedAsset(relPath: string): boolean {
  const p = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  return UNPUBLISHED_ASSETS.some((entry) => (entry.endsWith('/') ? p.startsWith(entry) : p === entry));
}
