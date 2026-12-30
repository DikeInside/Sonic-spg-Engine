import { getMusicPlugin } from './plugins';

// Authentic 16-bit Mega Drive Audio Manager
// - Sample-exact GAPLESS Web Audio looping for original 16-bit FM soundtrack
// - Dynamic 1.25x playback speed for Speed Shoes + Invincibility theme + 1UP fanfare
// - 100% authentic Mega Drive 1:1 SFX (including pitch-rising Spindash rev, Insta-Shield, Skid, Wall Crumble!)

export type BuiltinMusicTrack =
  | 'title'
  | 'select'
  | 'stage'
  | 'stage2'
  | 'ruins'
  | 'ruins2'
  | 'foundry'
  | 'glacier'
  | 'glacier2'
  | 'jungle'
  | 'jungle2'
  | 'desert'
  | 'desert2'
  | 'neon'
  | 'neon2'
  | 'fortress'
  | 'fortress2'
  | 'boss'
  | 'special'
  | 'bonus'
  | 'super'
  | 'invincibility'
  | 'drowning'
  | 'act_clear'
  | 'game_over'
  | 'emerald'
  | 'none';

/** Musica registrata da un plugin con `registerMusicPlugin` (Milestone 8, punto 13): «plugin:<id>». */
export type PluginMusicTrack = `plugin:${string}`;
export type MusicTrack = BuiltinMusicTrack | PluginMusicTrack;

/**
 * Introduzione e loop di una musica, in secondi: si suona dall'inizio, poi si ripete il tratto da `start` a `end`
 * (di serie fino alla fine del file).
 */
export interface MusicLoop {
  start: number;
  end?: number;
}

/**
 * Tratto da ripetere di una musica lunga `duration` secondi, o null se si ripete tutto il file. Valori fuori dal file
 * o un tratto più corto di 50 ms valgono «tutto il file».
 */
export function loopRegion(loop: MusicLoop | undefined, duration: number): { start: number; end: number } | null {
  if (!loop || !(duration > 0)) return null;
  const start = Number.isFinite(loop.start) ? Math.max(0, loop.start) : 0;
  const end = loop.end !== undefined && Number.isFinite(loop.end) ? Math.min(duration, loop.end) : duration;
  if (start >= end - 0.05) return null;
  if (start === 0 && end === duration) return null;
  return { start, end };
}

/**
 * Introduzioni e loop delle musiche di serie, in secondi. I valori delle tracce in `orbinaut_audio/` sono quelli
 * del progetto da cui vengono (Orbinaut Framework, `scripts/scr_game_setup/scr_game_setup.gml`, `audio_bgm_set_loop`):
 * ognuna ha una breve introduzione, e il loop finisce dove finisce la musica, prima dei 100–160 ms di silenzio in
 * fondo al file (misurati decodificando i file: senza questi punti ogni ripetizione aveva una pausa e ripartiva
 * dall'introduzione). Le tracce in `music/` (generate dagli script in `tools/`) durano esattamente le loro
 * battute e si ripetono da capo: non stanno qui.
 */
export const MUSIC_LOOPS: Readonly<Partial<Record<BuiltinMusicTrack, MusicLoop>>> = {
  select: { start: 0.92, end: 60.65 },
  stage: { start: 3.47, end: 44.94 },
  stage2: { start: 14.8, end: 53.2 },
  ruins: { start: 7.296, end: 110.936 },
  desert: { start: 1.4, end: 27.37 },
  boss: { start: 19.4, end: 83.2 },
  special: { start: 1.71, end: 51.21 },
  bonus: { start: 10.85, end: 39.85 },
  super: { start: 0.307, end: 38.707 },
  invincibility: { start: 0, end: 10.3 },
};

/** Traccia da suonare per il nome dato da un plugin di bioma: una di serie, una musica di un plugin, o null. */
export function pluginMusicTrack(name: string | undefined): MusicTrack | null {
  if (!name || name === 'none') return null;
  if (Object.prototype.hasOwnProperty.call(MUSIC_FILES, name)) {
    // Le fanfare suonano una volta sola: non vanno bene come musica di un livello.
    return ONE_SHOT_TRACKS.has(name as BuiltinMusicTrack) ? null : (name as BuiltinMusicTrack);
  }
  return getMusicPlugin(name) ? `plugin:${name}` : null;
}

/** Indirizzo del file di una traccia (le musiche dei plugin col loro `url`). */
export function musicTrackUrl(track: Exclude<MusicTrack, 'none'>): string | null {
  if (track.startsWith('plugin:')) return getMusicPlugin(track.slice('plugin:'.length))?.url ?? null;
  return MUSIC_FILES[track as Exclude<BuiltinMusicTrack, 'none'>] ?? null;
}

/** Introduzione e loop di una traccia. */
export function musicTrackLoop(track: MusicTrack): MusicLoop | undefined {
  if (track.startsWith('plugin:')) {
    const p = getMusicPlugin(track.slice('plugin:'.length));
    return p && (p.loopStart !== undefined || p.loopEnd !== undefined) ? { start: p.loopStart ?? 0, end: p.loopEnd } : undefined;
  }
  return MUSIC_LOOPS[track as BuiltinMusicTrack];
}

/**
 * Quante musiche decodificate tenere in memoria. Una traccia lunga decodificata
 * occupa decine di MB: ne teniamo poche (la zona, il tema di invincibilità o del
 * boss, il fine atto) e scartiamo quella usata meno di recente.
 */
export const MAX_CACHED_TRACKS = 3;

/** Musiche che suonano una volta sola (fanfare): tutte le altre vanno in loop. */
export const ONE_SHOT_TRACKS: ReadonlySet<MusicTrack> = new Set<MusicTrack>(['act_clear', 'drowning', 'game_over', 'emerald']);

/**
 * Divide `bins` bande dell'analizzatore in `cols` colonne con scala circa
 * logaritmica. Restituisce `cols + 1` bordi crescenti: la colonna i copre le
 * bande [edges[i], edges[i+1]). Ogni colonna ha almeno una banda propria; la
 * banda 0 (componente continua) è esclusa.
 */
export function bandEdges(bins: number, cols: number): number[] {
  const edges: number[] = [];
  const lo = 1;
  const hi = Math.max(lo + cols, bins);
  for (let i = 0; i <= cols; i++) {
    const ideal = Math.round(lo * Math.pow(hi / lo, i / cols));
    const min = i === 0 ? lo : edges[i - 1] + 1;
    const max = hi - (cols - i);
    edges.push(Math.min(max, Math.max(min, ideal)));
  }
  return edges;
}

/**
 * Segna `track` come appena usata e, se la cache supera `max`, toglie le tracce
 * usate meno di recente, mai quelle in `keep`. La Map conserva l'ordine di
 * inserimento: la prima voce è la più vecchia.
 */
export function rememberTrack<T>(
  cache: Map<string, T>,
  track: string,
  value: T,
  max: number,
  keep: ReadonlyArray<string>,
): void {
  cache.delete(track);
  cache.set(track, value);
  for (const key of [...cache.keys()]) {
    if (cache.size <= max) break;
    if (key !== track && !keep.includes(key)) cache.delete(key);
  }
}

const MUSIC_FILES: Readonly<Record<Exclude<BuiltinMusicTrack, 'none'>, string>> = {
  title: '/music/title_theme.ogg',
  select: '/orbinaut_audio/snd_bgm_level_select.ogg',
  stage: '/orbinaut_audio/snd_bgm_ehz.ogg',
  stage2: '/orbinaut_audio/snd_bgm_ghz.ogg',
  ruins: '/orbinaut_audio/snd_bgm_tsz.ogg',
  ruins2: '/music/marble_ruins_fm.ogg',
  foundry: '/music/magma_foundry.ogg',
  glacier: '/music/sky_sanctuary.ogg',
  glacier2: '/music/hydro_cavern.ogg',
  jungle: '/music/green_coast.ogg',
  jungle2: '/music/marble_ruins.ogg',
  desert: '/orbinaut_audio/snd_bgm_high_speed.ogg',
  desert2: '/music/mania_title.ogg',
  neon: '/music/neon_metro.ogg',
  neon2: '/music/casino_carnival.ogg',
  fortress: '/music/industrial_light.ogg',
  fortress2: '/music/cyber_fortress.ogg',
  boss: '/orbinaut_audio/snd_bgm_boss.ogg',
  special: '/orbinaut_audio/snd_bgm_special_stage.ogg',
  bonus: '/orbinaut_audio/snd_bgm_bonus_stage.ogg',
  super: '/orbinaut_audio/snd_bgm_super_character.ogg',
  invincibility: '/orbinaut_audio/snd_bgm_invincibility.ogg',
  drowning: '/orbinaut_audio/snd_bgm_drowning.ogg',
  act_clear: '/orbinaut_audio/snd_bgm_act_clear.ogg',
  game_over: '/orbinaut_audio/snd_bgm_game_over.ogg',
  emerald: '/orbinaut_audio/snd_bgm_emerald.ogg',
};

function assetUrl(p: string): string {
  const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './').replace(/\/?$/, '/');
  return `${base}${p.replace(/^\/+/, '')}`;
}

export class SoundManager {
  private ctx: AudioContext | null = null;
  private suspendedForHiddenPage = false;
  private buffers = new Map<string, AudioBuffer>();
  private bgmBuffers = new Map<string, AudioBuffer>();
  private bgmLoading = new Set<string>();
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmGain: GainNode | null = null;
  /** Uscita comune di musica ed effetti, letta dall'analizzatore del Sound Check. */
  private master: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private levelBins: Uint8Array<ArrayBuffer> | null = null;
  private levelEdges: number[] = [];
  private currentTrack: MusicTrack = 'none';
  private pendingTrack: MusicTrack = 'none';
  private playbackRate = 1.0;
  private ringEar = false;
  muted = false;
  musicVolume = 0.42;
  sfxVolume = 0.55;
  private initialized = false;
  private actClearTimer: ReturnType<typeof setTimeout> | null = null;

  readonly sfxFiles: Readonly<Record<string, string>> = {
    jump: '/orbinaut_audio/snd_jump.ogg',
    roll: '/orbinaut_audio/snd_roll.ogg',
    skid: '/orbinaut_audio/snd_skid.ogg',
    ring_left: '/orbinaut_audio/snd_ring_left.ogg',
    ring_right: '/orbinaut_audio/snd_ring_right.ogg',
    ring_scatter: '/orbinaut_audio/snd_ring_loss.ogg',
    spring: '/orbinaut_audio/snd_spring.ogg',
    spindash_rev: '/orbinaut_audio/snd_spin_charge.ogg',
    spindash_release: '/orbinaut_audio/snd_spin_release.ogg',
    insta_shield: '/orbinaut_audio/snd_double_spin.ogg',
    hurt: '/orbinaut_audio/snd_hurt.ogg',
    hurt_spikes: '/orbinaut_audio/snd_hurt_spikes.ogg',
    death: '/orbinaut_audio/snd_hurt.ogg',
    explosion: '/orbinaut_audio/snd_destroy.ogg',
    boss_hit: '/orbinaut_audio/snd_boss_hit.ogg',
    boss_explode: '/orbinaut_audio/snd_explosion.ogg',
    wall_break: '/orbinaut_audio/snd_break_ledge.ogg',
    checkpoint: '/orbinaut_audio/snd_star_post.ogg',
    signpost: '/orbinaut_audio/snd_sign_post.ogg',
    projectile: '/orbinaut_audio/snd_projectile.ogg',
    flame_dash: '/orbinaut_audio/snd_shield_fire_2.ogg',
    flame_jet: '/orbinaut_audio/snd_shield_fire_2.ogg',
    bubble_bounce: '/orbinaut_audio/snd_shield_bubble_2.ogg',
    lightning_jump: '/orbinaut_audio/snd_shield_lightning_2.ogg',
    shield_flame: '/orbinaut_audio/snd_shield_fire.ogg',
    shield_bubble: '/orbinaut_audio/snd_shield_bubble.ogg',
    shield_lightning: '/orbinaut_audio/snd_shield_lightning.ogg',
    flight: '/orbinaut_audio/snd_flight.ogg',
    flight_tired: '/orbinaut_audio/snd_flight_2.ogg',
    grab: '/orbinaut_audio/snd_grab.ogg',
    slide: '/orbinaut_audio/snd_slide.ogg',
    land: '/orbinaut_audio/snd_land.ogg',
    drop_dash: '/orbinaut_audio/snd_drop_dash.ogg',
    dash_pad: '/orbinaut_audio/snd_dash_release.ogg',
    break_ledge: '/orbinaut_audio/snd_break_ledge.ogg',
    splash: '/orbinaut_audio/snd_splash.ogg',
    breathe: '/orbinaut_audio/snd_breathe.ogg',
    drown: '/orbinaut_audio/snd_drown.ogg',
    drown_alert: '/orbinaut_audio/snd_alert.ogg',
    giant_ring: '/orbinaut_audio/snd_ring_giant.ogg',
    transform: '/orbinaut_audio/snd_transform.ogg',
    warp_enter: '/orbinaut_audio/snd_warp_enter.ogg',
    warp_exit: '/orbinaut_audio/snd_warp_exit.ogg',
    menu_move: '/orbinaut_audio/snd_beep.ogg',
    menu_confirm: '/orbinaut_audio/snd_star_post.ogg',
    tally_tick: '/orbinaut_audio/snd_tally.ogg',
    tally_done: '/orbinaut_audio/snd_points.ogg',
    bumper: '/orbinaut_audio/snd_bumper.ogg',
    push: '/orbinaut_audio/snd_push.ogg',
    water_trail: '/orbinaut_audio/snd_water_trail.ogg',
    extra_life: '/music/extra_life_fm.ogg',
  };

  readonly musicFiles: Readonly<Record<Exclude<BuiltinMusicTrack, 'none'>, string>> = MUSIC_FILES;

  /** Se ci sono, la musica e gli effetti si scaricano dopo di loro: all'avvio la rete serve prima alle immagini. */
  downloadsAfter: { music: Promise<unknown>; sfx: Promise<unknown> } | null = null;

  private download(kind: 'music' | 'sfx', url: string): Promise<Response> {
    return this.downloadsAfter ? this.downloadsAfter[kind].then(() => fetch(url)) : fetch(url);
  }

  unlock(desiredTrack?: MusicTrack): void {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      if (desiredTrack && desiredTrack !== 'none' && this.currentTrack === 'none' && this.pendingTrack === 'none') {
        this.playMusic(desiredTrack);
      }
      return;
    }
    if (desiredTrack && this.pendingTrack === 'none') {
      this.pendingTrack = desiredTrack;
    }
    this.initialized = true;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.7;
    this.master.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = this.muted ? 0 : this.musicVolume;
    this.bgmGain.connect(this.master);

    // Lazy-load the pending BGM track immediately (and prefetch other tracks on demand to keep RAM lean!)
    if (this.pendingTrack !== 'none') {
      this.ensureTrackLoaded(this.pendingTrack);
    }

    // Alcuni effetti condividono lo stesso file: lo scarichiamo e decodifichiamo una volta sola.
    const keysByUrl = new Map<string, string[]>();
    for (const [key, url] of Object.entries(this.sfxFiles)) {
      keysByUrl.set(url, [...(keysByUrl.get(url) ?? []), key]);
    }
    for (const [url, keys] of keysByUrl) {
      this.download('sfx', assetUrl(url))
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (decoded) for (const key of keys) this.buffers.set(key, decoded);
        })
        .catch(() => {});
    }
  }

  private ensureTrackLoaded(track: Exclude<MusicTrack, 'none'>): void {
    if (!this.ctx || this.bgmBuffers.has(track) || this.bgmLoading.has(track)) return;
    const url = musicTrackUrl(track);
    if (!url) return;
    this.bgmLoading.add(track);
    // Indirizzi completi (https:, data:, //host…) così come sono; gli altri sono file del sito.
    this.download('music', /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(url) ? url : assetUrl(url))
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
      .then((decoded) => {
        this.bgmLoading.delete(track);
        if (decoded) {
          rememberTrack(this.bgmBuffers, track, decoded, MAX_CACHED_TRACKS, [this.currentTrack, this.pendingTrack]);
          if (this.pendingTrack === track && this.currentTrack !== track) {
            this.startBufferMusic(track);
          }
        }
      })
      .catch(() => {
        this.bgmLoading.delete(track);
      });
  }

  getTrack(): MusicTrack {
    return this.currentTrack;
  }

  /** Stato di una traccia per il Sound Check: in memoria, in caricamento o da scaricare. */
  trackStatus(track: MusicTrack): 'ready' | 'loading' | 'none' {
    if (track === 'none') return 'none';
    if (this.bgmBuffers.has(track)) return 'ready';
    return this.bgmLoading.has(track) ? 'loading' : 'none';
  }

  /** Durata in secondi di una traccia già decodificata, altrimenti null. */
  trackDuration(track: MusicTrack): number | null {
    return track === 'none' ? null : (this.bgmBuffers.get(track)?.duration ?? null);
  }

  /** Durata in secondi di un effetto caricato, altrimenti null. */
  sfxDuration(name: string): number | null {
    return this.buffers.get(name)?.duration ?? null;
  }

  /** Riempie `out` con lo spettro dell'uscita (0–255 per banda). false se l'audio non è attivo. */
  getLevels(out: Uint8Array): boolean {
    if (!this.analyser || !this.ctx || this.ctx.state !== 'running') {
      out.fill(0);
      return false;
    }
    const bins = this.analyser.frequencyBinCount;
    if (!this.levelBins || this.levelBins.length !== bins) this.levelBins = new Uint8Array(bins);
    const tmp = this.levelBins;
    this.analyser.getByteFrequencyData(tmp);
    // Raggruppa le bande in `out.length` colonne con scala circa logaritmica.
    if (this.levelEdges.length !== out.length + 1) this.levelEdges = bandEdges(bins, out.length);
    const edges = this.levelEdges;
    for (let i = 0; i < out.length; i++) {
      let peak = 0;
      for (let k = edges[i]; k < edges[i + 1] && k < bins; k++) peak = Math.max(peak, tmp[k]);
      out[i] = peak;
    }
    return true;
  }

  isSuspended(): boolean {
    return !this.muted && (!this.ctx || this.ctx.state !== 'running');
  }

  /** Scheda nascosta: sospende tutto l'audio e lo riprende solo se l'aveva sospeso lei. */
  setPageHidden(hidden: boolean): void {
    if (!this.ctx) return;
    if (hidden) {
      if (this.ctx.state === 'running') {
        this.suspendedForHiddenPage = true;
        void this.ctx.suspend();
      }
    } else if (this.suspendedForHiddenPage) {
      this.suspendedForHiddenPage = false;
      void this.ctx.resume();
    }
  }

  dispose(): void {
    this.stopMusic(true);
    if (this.ctx) {
      const c = this.ctx;
      this.ctx = null;
      this.bgmGain = null;
      this.master = null;
      this.analyser = null;
      this.initialized = false;
      try {
        void c.close();
      } catch {
        // ignore
      }
    }
  }

  private isStageTrack(track: MusicTrack): boolean {
    return (
      track.startsWith('plugin:') ||
      track === 'stage' ||
      track === 'stage2' ||
      track === 'ruins' ||
      track === 'ruins2' ||
      track === 'foundry' ||
      track === 'glacier' ||
      track === 'glacier2' ||
      track === 'jungle' ||
      track === 'jungle2' ||
      track === 'desert' ||
      track === 'desert2' ||
      track === 'neon' ||
      track === 'neon2' ||
      track === 'fortress' ||
      track === 'fortress2'
    );
  }

  setSpeedShoesRate(fast: boolean): void {
    const desired = fast ? 1.24 : 1.0;
    if (this.playbackRate === desired) return;
    this.playbackRate = desired;
    if (this.bgmSource && this.ctx && this.isStageTrack(this.currentTrack)) {
      this.bgmSource.playbackRate.setValueAtTime(desired, this.ctx.currentTime);
    }
  }

  playMusic(track: MusicTrack, restartIfSame = false): void {
    if (this.actClearTimer !== null) {
      clearTimeout(this.actClearTimer);
      this.actClearTimer = null;
    }
    this.pendingTrack = track;
    if (!this.ctx) return;
    if (track === 'none') {
      this.stopMusic(true);
      return;
    }
    if (!restartIfSame && this.currentTrack === track && this.bgmSource) return;
    if (this.bgmBuffers.has(track)) {
      this.startBufferMusic(track);
    } else {
      this.ensureTrackLoaded(track);
    }
  }

  private startBufferMusic(track: MusicTrack): void {
    if (!this.ctx || !this.bgmGain || track === 'none') return;
    const buf = this.bgmBuffers.get(track);
    if (!buf) return;
    // Traccia appena usata: va in fondo alla coda, l'ultima a essere scartata.
    rememberTrack(this.bgmBuffers, track, buf, MAX_CACHED_TRACKS, [this.pendingTrack]);

    this.stopMusic(false);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = !ONE_SHOT_TRACKS.has(track);
    // Un'introduzione suona una volta sola, poi si ripete il tratto del loop.
    const region = src.loop ? loopRegion(musicTrackLoop(track), buf.duration) : null;
    if (region) {
      src.loopStart = region.start;
      src.loopEnd = region.end;
    }
    if (this.isStageTrack(track)) {
      src.playbackRate.value = this.playbackRate;
    }
    if (!src.loop) {
      src.onended = () => {
        if (this.bgmSource === src) {
          this.bgmSource = null;
          this.currentTrack = 'none';
          if (this.pendingTrack === track) {
            this.pendingTrack = 'none';
          }
        }
      };
    }
    src.connect(this.bgmGain);
    src.start(0);
    this.bgmSource = src;
    this.currentTrack = track;
  }

  stopMusic(clearPending = true): void {
    if (this.actClearTimer !== null) {
      clearTimeout(this.actClearTimer);
      this.actClearTimer = null;
    }
    if (this.bgmSource) {
      try {
        this.bgmSource.onended = null;
        this.bgmSource.stop();
        this.bgmSource.disconnect();
      } catch {
        // ignore
      }
      this.bgmSource = null;
    }
    this.currentTrack = 'none';
    if (clearPending) {
      this.pendingTrack = 'none';
    }
  }

  setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setValueAtTime(this.muted ? 0 : this.musicVolume, this.ctx.currentTime);
    }
  }

  setSfxVolume(v: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, v));
  }

  toggleMute(): void {
    this.muted = !this.muted;
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setValueAtTime(this.muted ? 0 : this.musicVolume, this.ctx.currentTime);
    }
  }

  playActClear(): void {
    this.play('signpost');
    this.stopMusic(true);
    this.actClearTimer = setTimeout(() => {
      this.actClearTimer = null;
      this.playMusic('act_clear', true);
    }, 550);
  }

  play(name: string, pitchRate = 1.0): void {
    if (this.muted || !this.ctx) return;

    let key = name;
    if (name === 'ring') {
      this.ringEar = !this.ringEar;
      key = this.ringEar ? 'ring_left' : 'ring_right';
    }

    const buf = this.buffers.get(key);
    if (buf) {
      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      const base = name === 'ring' ? 0.65 : name === 'skid' ? 0.7 : 1.0;
      gain.gain.value = this.sfxVolume * base;
      src.buffer = buf;
      if (pitchRate !== 1.0) src.playbackRate.value = pitchRate;
      src.connect(gain);
      gain.connect(this.master ?? this.ctx.destination);
      src.start();
    }
  }
}
