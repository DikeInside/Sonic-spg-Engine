/**
 * In quale file a parte finisce un modulo nel build (manualChunks in vite.config.ts).
 *
 * Il motore (fisica, terreno, camera) non importa niente dal resto del gioco e cambia di rado: sta in un file a
 * parte, che dopo un aggiornamento del gioco resta nella cache del browser. L'editor non serve qui: main.ts lo
 * carica con un import dinamico, quindi Vite lo mette da solo in un file a parte.
 */
export function chunkFor(id: string): string | undefined {
  if (/[\\/]src[\\/]engine[\\/]/.test(id)) return 'engine';
  if (/[\\/]src[\\/]game[\\/]levels[\\/]/.test(id)) return 'campaign';
  return undefined;
}
