/**
 * Dal punto toccato sulla pagina alle coordinate dello schermo di gioco.
 *
 * Il canvas è disegnato con `object-fit: contain`: quando la cornice non ha le
 * stesse proporzioni dello schermo (modalità 4:3) l'immagine resta intera e ai
 * lati, o sopra e sotto, compaiono delle bande. La posizione va quindi
 * calcolata sull'immagine vera e non sull'intero rettangolo dell'elemento.
 */

export interface ClientBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ContentBox {
  /** Distanza dell'immagine dal bordo sinistro/superiore dell'elemento, in pixel CSS. */
  offsetX: number;
  offsetY: number;
  /** Pixel CSS per pixel di gioco. */
  scale: number;
}

/** Dove sta l'immagine di gioco dentro l'elemento, con `object-fit: contain`. */
export function containBox(box: ClientBox, screenW: number, screenH: number): ContentBox {
  const w = Math.max(1, box.width);
  const h = Math.max(1, box.height);
  const scale = Math.min(w / screenW, h / screenH);
  return {
    offsetX: (w - screenW * scale) / 2,
    offsetY: (h - screenH * scale) / 2,
    scale,
  };
}

/** Punto sulla pagina → pixel dello schermo di gioco (può uscire dai bordi, sulle bande). */
export function clientToScreen(
  clientX: number,
  clientY: number,
  box: ClientBox,
  screenW: number,
  screenH: number,
): { x: number; y: number } {
  const c = containBox(box, screenW, screenH);
  return {
    x: (clientX - box.left - c.offsetX) / c.scale,
    y: (clientY - box.top - c.offsetY) / c.scale,
  };
}
