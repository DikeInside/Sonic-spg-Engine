// Authentic 16-bit Mega Drive Audio Manager
// - Sample-exact GAPLESS Web Audio looping for original 16-bit FM soundtrack
// - Dynamic 1.25x playback speed for Speed Shoes + Invincibility theme + 1UP fanfare
// - 100% authentic Mega Drive 1:1 SFX (including pitch-rising Spindash rev, Insta-Shield, Skid, Wall Crumble!)

export type MusicTrack =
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
  private currentTrack: MusicTrack = 'none';
  private pendingTrack: MusicTrack = 'none';
  private playbackRate = 1.0;
  private ringEar = false;
  muted = false;
  musicVolume = 0.42;
  sfxVolume = 0.55;
  private initialized = false;
  private actClearTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly sfxFiles: Record<string, string> = {
    jump: '/orbinaut_audio/snd_jump.wav',
    roll: '/orbinaut_audio/snd_roll.wav',
    skid: '/orbinaut_audio/snd_skid.wav',
    ring_left: '/orbinaut_audio/snd_ring_left.wav',
    ring_right: '/orbinaut_audio/snd_ring_right.wav',
    ring_scatter: '/orbinaut_audio/snd_ring_loss.wav',
    spring: '/orbinaut_audio/snd_spring.wav',
    spindash_rev: '/orbinaut_audio/snd_spin_charge.wav',
    spindash_release: '/orbinaut_audio/snd_spin_release.wav',
    insta_shield: '/orbinaut_audio/snd_double_spin.wav',
    hurt: '/orbinaut_audio/snd_hurt.wav',
    hurt_spikes: '/orbinaut_audio/snd_hurt_spikes.wav',
    death: '/orbinaut_audio/snd_hurt.wav',
    explosion: '/orbinaut_audio/snd_destroy.wav',
    boss_hit: '/orbinaut_audio/snd_boss_hit.wav',
    boss_explode: '/orbinaut_audio/snd_explosion.wav',
    wall_break: '/orbinaut_audio/snd_break_ledge.wav',
    checkpoint: '/orbinaut_audio/snd_star_post.wav',
    signpost: '/orbinaut_audio/snd_sign_post.wav',
    projectile: '/orbinaut_audio/snd_projectile.wav',
    flame_dash: '/orbinaut_audio/snd_shield_fire_2.wav',
    flame_jet: '/orbinaut_audio/snd_shield_fire_2.wav',
    bubble_bounce: '/orbinaut_audio/snd_shield_bubble_2.wav',
    lightning_jump: '/orbinaut_audio/snd_shield_lightning_2.wav',
    shield_flame: '/orbinaut_audio/snd_shield_fire.wav',
    shield_bubble: '/orbinaut_audio/snd_shield_bubble.wav',
    shield_lightning: '/orbinaut_audio/snd_shield_lightning.wav',
    flight: '/orbinaut_audio/snd_flight.wav',
    flight_tired: '/orbinaut_audio/snd_flight_2.wav',
    grab: '/orbinaut_audio/snd_grab.wav',
    slide: '/orbinaut_audio/snd_slide.wav',
    land: '/orbinaut_audio/snd_land.wav',
    drop_dash: '/orbinaut_audio/snd_drop_dash.wav',
    dash_pad: '/orbinaut_audio/snd_dash_release.wav',
    break_ledge: '/orbinaut_audio/snd_break_ledge.wav',
    splash: '/orbinaut_audio/snd_splash.wav',
    breathe: '/orbinaut_audio/snd_breathe.wav',
    drown: '/orbinaut_audio/snd_drown.wav',
    drown_alert: '/orbinaut_audio/snd_alert.wav',
    giant_ring: '/orbinaut_audio/snd_ring_giant.wav',
    transform: '/orbinaut_audio/snd_transform.wav',
    warp_enter: '/orbinaut_audio/snd_warp_enter.wav',
    warp_exit: '/orbinaut_audio/snd_warp_exit.wav',
    menu_move: '/orbinaut_audio/snd_beep.wav',
    menu_confirm: '/orbinaut_audio/snd_star_post.wav',
    tally_tick: '/orbinaut_audio/snd_tally.wav',
    tally_done: '/orbinaut_audio/snd_points.wav',
    bumper: '/orbinaut_audio/snd_bumper.wav',
    push: '/orbinaut_audio/snd_push.wav',
    water_trail: '/orbinaut_audio/snd_water_trail.wav',
    extra_life: '/music/extra_life_fm.wav',
  };

  private readonly musicFiles: Record<Exclude<MusicTrack, 'none'>, string> = {
    title: '/music/title_theme.ogg',
    select: '/orbinaut_audio/snd_bgm_level_select.ogg',
    stage: '/orbinaut_audio/snd_bgm_ehz.ogg',
    stage2: '/orbinaut_audio/snd_bgm_ghz.ogg',
    ruins: '/orbinaut_audio/snd_bgm_tsz.ogg',
    ruins2: '/music/marble_ruins_fm.wav',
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
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = this.muted ? 0 : this.musicVolume;
    this.bgmGain.connect(this.ctx.destination);

    for (const [key, url] of Object.entries(this.sfxFiles)) {
      fetch(assetUrl(url))
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (decoded) this.buffers.set(key, decoded);
        })
        .catch(() => {});
    }

    // Lazy-load the pending BGM track immediately (and prefetch other tracks on demand to keep RAM lean!)
    if (this.pendingTrack !== 'none') {
      this.ensureTrackLoaded(this.pendingTrack);
    }
  }

  private ensureTrackLoaded(track: Exclude<MusicTrack, 'none'>): void {
    if (!this.ctx || this.bgmBuffers.has(track) || this.bgmLoading.has(track)) return;
    const url = this.musicFiles[track];
    if (!url) return;
    this.bgmLoading.add(track);
    fetch(assetUrl(url))
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
      .then((decoded) => {
        this.bgmLoading.delete(track);
        if (decoded) {
          this.bgmBuffers.set(track, decoded);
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

    this.stopMusic(false);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop =
      track !== 'act_clear' &&
      track !== 'drowning' &&
      track !== 'game_over' &&
      track !== 'emerald';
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
      gain.connect(this.ctx.destination);
      src.start();
    }
  }
}
