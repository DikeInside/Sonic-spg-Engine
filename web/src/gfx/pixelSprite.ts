/**
 * Sprite in pixel art scritti come righe di testo: ogni carattere è un pixel e la
 * tavolozza dice di che colore è ('.' = trasparente). Ogni combinazione di sprite e
 * tavolozza si disegna una volta su un canvas nascosto e poi si copia, così il costo
 * per frame è un solo drawImage.
 */

export type Palette = Readonly<Record<string, string>>;

/** Sprite: righe tutte della stessa lunghezza. */
export type SpriteRows = readonly string[];

const cache = new Map<string, HTMLCanvasElement>();

/** Problemi di uno sprite (righe di lunghezza diversa, caratteri senza colore). Vuoto se va bene. */
export function spriteProblems(rows: SpriteRows, palette: Palette): string[] {
  const out: string[] = [];
  const w = rows[0]?.length ?? 0;
  rows.forEach((row, y) => {
    if (row.length !== w) out.push(`riga ${y}: ${row.length} pixel invece di ${w}`);
    for (const ch of row) {
      if (ch !== '.' && !(ch in palette)) out.push(`riga ${y}: carattere "${ch}" senza colore`);
    }
  });
  return out;
}

function render(rows: SpriteRows, palette: Palette): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const w = rows[0]?.length ?? 0;
  const h = rows.length;
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  const g = c.getContext('2d');
  if (!g) return null;
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let run = 1;
      while (x + run < row.length && row[x + run] === ch) run++;
      const color = ch === '.' ? undefined : palette[ch];
      if (color) {
        g.fillStyle = color;
        g.fillRect(x, y, run, 1);
      }
      x += run;
    }
  }
  return c;
}

/**
 * Disegna lo sprite con il centro in (cx, cy). `flip` lo specchia in orizzontale
 * (gli sprite guardano a sinistra), `flipY` in verticale. `key` identifica sprite e
 * tavolozza nella cache.
 */
export function drawPixelSprite(
  ctx: CanvasRenderingContext2D,
  key: string,
  rows: SpriteRows,
  palette: Palette,
  cx: number,
  cy: number,
  flip = false,
  flipY = false,
): void {
  let img = cache.get(key);
  if (!img) {
    const made = render(rows, palette);
    if (!made) return;
    img = made;
    cache.set(key, img);
  }
  const w = img.width;
  const h = img.height;
  const x = Math.round(cx - w / 2);
  const y = Math.round(cy - h / 2);
  if (!flip && !flipY) {
    ctx.drawImage(img, x, y);
    return;
  }
  ctx.save();
  ctx.translate(flip ? x + w : x, flipY ? y + h : y);
  ctx.scale(flip ? -1 : 1, flipY ? -1 : 1);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}
