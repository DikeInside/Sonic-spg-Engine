import { describe, expect, it, vi } from 'vitest';
import { MusicTrack, ONE_SHOT_TRACKS, SoundManager, bandEdges } from '../src/game/audio';
import { clientToScreen, containBox } from '../src/engine/screenCoords';
import {
  SOUND_CHECK_LAYOUT,
  SOUND_CHECK_UNLOCK_TRACK,
  SOUND_CHECK_VISIBLE,
  SoundCheckAudio,
  buildMusicEntries,
  buildSfxEntries,
  clipText,
  createSoundCheckState,
  exitSoundCheck,
  fitSoundCheckScroll,
  formatDuration,
  hitSoundCheck,
  moveSoundCheck,
  musicLabel,
  pageSoundCheck,
  playSoundCheckEntry,
  scrollThumb,
  switchSoundCheckTab,
  wrapTwoLines,
} from '../src/game/soundCheck';
import { OPTIONS_ROWS, OPTIONS_ROW_STEP, OPTIONS_VOLUME_BAR, optionsRowAt, optionsVolumeTap } from '../src/gfx/renderer';

const FONT_SAFE = /^[A-Z0-9 *.:!+-]+$/;
const audio = new SoundManager();
const music = buildMusicEntries(audio.musicFiles);
const sfx = buildSfxEntries(audio.sfxFiles);

describe('Sound Check: elenchi', () => {
  it('elenca ogni traccia e ogni effetto del gioco, una volta sola', () => {
    expect(music.map((m) => m.id)).toEqual(Object.keys(audio.musicFiles));
    expect(new Set(sfx.map((e) => e.id))).toEqual(new Set(Object.keys(audio.sfxFiles)));
    expect(music.length).toBeGreaterThan(20);
    expect(sfx.length).toBeGreaterThan(40);
  });

  it('usa solo caratteri che il font piccolo sa disegnare', () => {
    for (const e of [...music, ...sfx]) expect(e.label, e.id).toMatch(FONT_SAFE);
  });

  it('chiama le tracce di zona con il nome della zona e gli atti', () => {
    expect(musicLabel('stage')).toBe('EMERALD COAST 1');
    expect(musicLabel('foundry')).toBe('VOLCANO FOUNDRY 1-2');
    expect(musicLabel('neon2')).toBe('NEON METROPOLIS 2');
    expect(musicLabel('invincibility')).toBe('INVINCIBILITA');
    expect(musicLabel('qualcosa_di_nuovo')).toBe('QUALCOSA DI NUOVO');
  });

  it('ordina gli effetti per nome', () => {
    const labels = sfx.map((e) => e.label);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b)));
  });
});

describe('Sound Check: navigazione', () => {
  it('scorre con ritorno all inizio e tiene visibile la riga scelta', () => {
    const st = createSoundCheckState();
    moveSoundCheck(st, music.length, -1);
    expect(st.index.music).toBe(music.length - 1);
    expect(st.scroll.music).toBe(music.length - SOUND_CHECK_VISIBLE);
    moveSoundCheck(st, music.length, 1);
    expect(st.index.music).toBe(0);
    expect(st.scroll.music).toBe(0);
    for (let i = 0; i < SOUND_CHECK_VISIBLE; i++) moveSoundCheck(st, music.length, 1);
    expect(st.scroll.music).toBe(1);
  });

  it('ogni scheda ricorda la sua posizione', () => {
    const st = createSoundCheckState();
    moveSoundCheck(st, music.length, 1);
    switchSoundCheckTab(st);
    expect(st.tab).toBe('sfx');
    moveSoundCheck(st, sfx.length, 1);
    moveSoundCheck(st, sfx.length, 1);
    switchSoundCheckTab(st);
    expect(st.index).toEqual({ music: 1, sfx: 2 });
  });

  it('scorre di una pagina e tiene la riga scelta dentro la parte visibile', () => {
    const st = createSoundCheckState();
    pageSoundCheck(st, music.length, 1);
    expect(st.scroll.music).toBe(Math.min(SOUND_CHECK_VISIBLE, music.length - SOUND_CHECK_VISIBLE));
    expect(st.index.music).toBeGreaterThanOrEqual(st.scroll.music);
    expect(st.index.music).toBeLessThan(st.scroll.music + SOUND_CHECK_VISIBLE);
    for (let i = 0; i < 20; i++) pageSoundCheck(st, music.length, 1);
    expect(st.scroll.music).toBe(music.length - SOUND_CHECK_VISIBLE);
    expect(st.index.music).toBe(music.length - 1);
    for (let i = 0; i < 20; i++) pageSoundCheck(st, music.length, -1);
    expect(st.scroll.music).toBe(0);
    expect(st.index.music).toBe(0);
  });

  it('lo scorrimento non va mai oltre la fine', () => {
    expect(fitSoundCheckScroll(3, 0, 4)).toBe(0);
    expect(fitSoundCheckScroll(40, 0, 48)).toBe(40 - SOUND_CHECK_VISIBLE + 1);
    expect(fitSoundCheckScroll(47, 45, 48)).toBe(48 - SOUND_CHECK_VISIBLE);
  });
});

describe('Sound Check: tocco', () => {
  const L = SOUND_CHECK_LAYOUT;

  it('riconosce schede, righe e pulsante Indietro', () => {
    const st = createSoundCheckState();
    expect(hitSoundCheck(st, music.length, L.tabs[1].x + 5, L.tabs[1].y + 5)).toEqual({ kind: 'tab', tab: 'sfx' });
    expect(hitSoundCheck(st, music.length, L.back.x + 5, L.back.y + 5)).toEqual({ kind: 'back' });
    expect(hitSoundCheck(st, music.length, 60, L.firstRowY - 3)).toEqual({ kind: 'row', index: 0 });
    expect(hitSoundCheck(st, music.length, 60, L.firstRowY + 2 * L.rowStep - 3)).toEqual({ kind: 'row', index: 2 });
    expect(hitSoundCheck(st, music.length, 2, 100)).toBeNull();
  });

  it('la colonna di scorrimento sfoglia una pagina sopra o sotto il cursore', () => {
    const S = L.scrollbar;
    const st = createSoundCheckState();
    const cx = S.x + S.w / 2;
    expect(hitSoundCheck(st, music.length, cx, S.y + S.h - 2)).toEqual({ kind: 'page', dir: 1 });
    st.scroll.music = music.length - SOUND_CHECK_VISIBLE;
    expect(hitSoundCheck(st, music.length, cx, S.y + 2)).toEqual({ kind: 'page', dir: -1 });
    // Elenco corto: niente da sfogliare.
    expect(hitSoundCheck(st, 4, cx, S.y + 20)).toBeNull();
    // Le righe non arrivano sulla colonna.
    expect(hitSoundCheck(createSoundCheckState(), music.length, S.x + 1, L.firstRowY - 3)?.kind).toBe('page');
  });

  it('il cursore resta dentro la colonna e arriva in fondo con l ultima pagina', () => {
    const S = L.scrollbar;
    expect(scrollThumb(4, 0)).toBeNull();
    const top = scrollThumb(music.length, 0)!;
    const bottom = scrollThumb(music.length, music.length - SOUND_CHECK_VISIBLE)!;
    expect(top.y).toBe(S.y + 8);
    expect(bottom.y + bottom.h).toBe(S.y + S.h - 8);
  });

  it('una riga toccata tiene conto dello scorrimento e della fine elenco', () => {
    const st = createSoundCheckState();
    st.scroll.music = 10;
    expect(hitSoundCheck(st, music.length, 60, L.firstRowY - 3)).toEqual({ kind: 'row', index: 10 });
    expect(hitSoundCheck(st, 3, 60, L.firstRowY + 5 * L.rowStep - 3)).toBeNull();
  });
});

describe('Sound Check: collegamento con l audio', () => {
  function fakeAudio(): SoundCheckAudio & { calls: string[]; track: MusicTrack } {
    const a = {
      calls: [] as string[],
      track: 'select' as MusicTrack,
      getTrack: () => a.track,
      playMusic: (t: MusicTrack, restart?: boolean) => {
        a.calls.push(`music:${t}${restart ? ':restart' : ''}`);
        a.track = t;
      },
      stopMusic: () => {
        a.calls.push('stop');
        a.track = 'none';
      },
      play: (name: string) => {
        a.calls.push(`sfx:${name}`);
      },
    };
    return a;
  }

  it('la prima pressione fa partire la traccia da capo, la seconda la ferma', () => {
    const a = fakeAudio();
    const st = createSoundCheckState();
    st.index.music = music.findIndex((m) => m.id === 'boss');
    playSoundCheckEntry(st, music, sfx, a, 0);
    expect(a.calls).toEqual(['music:boss:restart']);
    playSoundCheckEntry(st, music, sfx, a, 1);
    expect(a.calls).toEqual(['music:boss:restart', 'stop']);
    expect(a.track).toBe('none');
  });

  it('un effetto suona e la sua riga si accende', () => {
    const a = fakeAudio();
    const st = createSoundCheckState();
    switchSoundCheckTab(st);
    st.index.sfx = sfx.findIndex((e) => e.id === 'jump');
    playSoundCheckEntry(st, music, sfx, a, 42);
    expect(a.calls).toEqual(['sfx:jump']);
    expect(st.lastSfx).toBe('jump');
    expect(st.lastSfxTick).toBe(42);
  });

  it('allo sblocco dell audio nel Sound Check non riparte nessuna musica', () => {
    const real = new SoundManager();
    // Audio già avviato e in silenzio dopo FERMA: è il caso in cui lo sblocco faceva ripartire i menu.
    (real as unknown as { initialized: boolean }).initialized = true;
    const spy = vi.spyOn(real, 'playMusic');
    real.unlock(SOUND_CHECK_UNLOCK_TRACK);
    expect(spy).not.toHaveBeenCalled();
    real.unlock('select');
    expect(spy).toHaveBeenCalledWith('select');
  });

  it('all uscita torna sempre la musica dei menu e la prova si ferma subito', () => {
    const a = fakeAudio();
    a.track = 'none';
    exitSoundCheck(a);
    expect(a.calls).toEqual(['stop', 'music:select']);
    a.calls.length = 0;
    a.track = 'boss';
    exitSoundCheck(a);
    expect(a.calls).toEqual(['stop', 'music:select']);
    a.calls.length = 0;
    exitSoundCheck(a);
    expect(a.calls).toEqual(['music:select']);
  });

  it('le fanfare suonano una volta, le altre musiche vanno in loop', () => {
    const real = new SoundManager();
    const sources: Array<{ loop: boolean }> = [];
    const internals = real as unknown as { ctx: unknown; bgmGain: unknown; bgmBuffers: Map<string, unknown> };
    internals.ctx = {
      createBufferSource: () => {
        const src = { buffer: null, loop: false, playbackRate: { value: 1 }, onended: null, connect() {}, start() {}, stop() {}, disconnect() {} };
        sources.push(src);
        return src;
      },
    };
    internals.bgmGain = {};
    for (const t of Object.keys(real.musicFiles)) {
      if (t === 'none') continue;
      internals.bgmBuffers.clear();
      internals.bgmBuffers.set(t, { duration: 10 });
      real.playMusic(t as MusicTrack, true);
      expect(sources.at(-1)?.loop, t).toBe(!ONE_SHOT_TRACKS.has(t as MusicTrack));
    }
    expect(ONE_SHOT_TRACKS.has('act_clear')).toBe(true);
    expect(ONE_SHOT_TRACKS.has('boss')).toBe(false);
  });
});

describe('Sound Check: spettro', () => {
  it('ogni colonna ha bande proprie, crescenti, senza la componente continua', () => {
    for (const [bins, cols] of [
      [512, 16],
      [64, 16],
      [16, 16],
      [1024, 24],
    ] as const) {
      const e = bandEdges(bins, cols);
      expect(e.length).toBe(cols + 1);
      expect(e[0]).toBe(1);
      for (let i = 0; i < cols; i++) expect(e[i + 1], `${bins}/${cols}:${i}`).toBeGreaterThan(e[i]);
      expect(e[cols]).toBeLessThanOrEqual(Math.max(bins, cols + 1));
    }
  });

  it('le colonne alte coprono più bande di quelle basse (scala logaritmica)', () => {
    const e = bandEdges(512, 16);
    expect(e[16] - e[15]).toBeGreaterThan(e[1] - e[0]);
  });
});

describe('Sound Check: testi e audio spento', () => {
  it('formatta durate e taglia i nomi lunghi', () => {
    expect(formatDuration(110.97)).toBe('1:51');
    expect(formatDuration(0.45)).toBe('0.5S');
    expect(formatDuration(null)).toBe('--');
    expect(clipText('SND BGM SUPER CHARACTER', 17)).toBe('SND BGM SUPER C..');
    expect(clipText('CORTO', 17)).toBe('CORTO');
  });

  it('manda a capo i nomi lunghi tra le parole, al massimo su due righe', () => {
    expect(wrapTwoLines('SCHERMATA DEL TITOLO', 17)).toEqual(['SCHERMATA DEL', 'TITOLO']);
    expect(wrapTwoLines('JUMP', 17)).toEqual(['JUMP', '']);
    expect(wrapTwoLines('SUPERCALIFRAGILISTICHESPIRALIDOSO', 17)).toEqual(['SUPERCALIFRAGILIS', 'TICHESPIRALIDOSO']);
    const [, second] = wrapTwoLines('UNA DUE TRE QUATTRO CINQUE SEI SETTE OTTO', 17);
    expect(second.length).toBeLessThanOrEqual(17);
  });

  it('senza audio attivo il gestore risponde senza errori', () => {
    const a = new SoundManager();
    expect(a.trackStatus('boss')).toBe('none');
    expect(a.trackDuration('boss')).toBeNull();
    expect(a.sfxDuration('jump')).toBeNull();
    const levels = new Uint8Array(16).fill(9);
    expect(a.getLevels(levels)).toBe(false);
    expect([...levels].every((v) => v === 0)).toBe(true);
  });
});

describe('Tocco sullo schermo con le bande del 4:3', () => {
  it('senza bande il punto si scala e basta', () => {
    const box = { left: 10, top: 20, width: 848, height: 480 };
    expect(clientToScreen(10 + 424, 20 + 240, box, 424, 240)).toEqual({ x: 212, y: 120 });
  });

  it('con la cornice 4:3 tiene conto delle bande sopra e sotto', () => {
    // Cornice 640x480: l'immagine 424x240 diventa 640x362, al centro, con una banda sopra e una sotto.
    const box = { left: 0, top: 0, width: 640, height: 480 };
    const c = containBox(box, 424, 240);
    expect(c.offsetX).toBe(0);
    expect(c.offsetY).toBeCloseTo((480 - 240 * (640 / 424)) / 2, 5);
    const top = clientToScreen(320, c.offsetY, box, 424, 240);
    expect(top.x).toBeCloseTo(212, 5);
    expect(top.y).toBeCloseTo(0, 5);
    const bottom = clientToScreen(640, 480 - c.offsetY, box, 424, 240);
    expect(bottom.x).toBeCloseTo(424, 5);
    expect(bottom.y).toBeCloseTo(240, 5);
  });

  it('con un elemento più largo tiene conto delle bande ai lati', () => {
    const box = { left: 0, top: 0, width: 1000, height: 240 };
    expect(clientToScreen(500, 120, box, 424, 240)).toEqual({ x: 212, y: 120 });
    expect(clientToScreen((1000 - 424) / 2, 0, box, 424, 240).x).toBeCloseTo(0, 5);
  });
});

describe('Opzioni', () => {
  it('Sound Check sta subito prima di Indietro', () => {
    expect(OPTIONS_ROWS.indexOf('soundCheck')).toBe(OPTIONS_ROWS.length - 2);
    expect(OPTIONS_ROWS[OPTIONS_ROWS.length - 1]).toBe('back');
  });

  it('un tocco su una riga sceglie quella riga', () => {
    OPTIONS_ROWS.forEach((_, i) => {
      const y = 54 + i * OPTIONS_ROW_STEP;
      expect(optionsRowAt(y - 3), String(i)).toBe(i);
    });
    expect(optionsRowAt(20)).toBe(-1);
    expect(optionsRowAt(235)).toBe(-1);
  });

  it('il volume si regola solo toccando la barra', () => {
    const { x, w } = OPTIONS_VOLUME_BAR;
    expect(optionsVolumeTap(x + 2)).toBe(-1);
    expect(optionsVolumeTap(x + w - 2)).toBe(1);
    expect(optionsVolumeTap(x + w / 2 - 1)).toBe(-1);
    expect(optionsVolumeTap(x + w / 2 + 1)).toBe(1);
    expect(optionsVolumeTap(100)).toBe(0);
    expect(optionsVolumeTap(x + w + 30)).toBe(0);
  });
});
