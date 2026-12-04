// Authentic 16-bit Mega Drive Audio Manager
// - Sample-exact GAPLESS Web Audio looping for original 16-bit FM soundtrack
// - Dynamic 1.25x playback speed for Speed Shoes + Invincibility theme + 1UP fanfare
// - 100% authentic Mega Drive 1:1 SFX (including pitch-rising Spindash rev, Insta-Shield, Skid, Wall Crumble!)

export type MusicTrack =
  | 'title'
  | 'stage'
  | 'stage2'
  | 'ruins'
  | 'boss'
  | 'invincibility'
  | 'drowning'
  | 'act_clear'
  | 'none';

export class SoundManager {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private bgmBuffers = new Map<string, AudioBuffer>();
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
    extra_life: '/music/extra_life_fm.wav',
  };

  private readonly musicFiles: Record<Exclude<MusicTrack, 'none'>, string> = {
    title: '/music/title_fm.wav',
    stage: '/music/emerald_coast_fm.wav',
    stage2: '/music/emerald_coast_act2_fm.wav',
    ruins: '/music/marble_ruins_fm.wav',
    boss: '/music/boss_fm.wav',
    invincibility: '/music/invincibility_fm.wav',
    drowning: '/music/drowning_fm.wav',
    act_clear: '/music/act_clear_fm.wav',
  };

  unlock(desiredTrack?: MusicTrack): void {
    if (desiredTrack) this.pendingTrack = desiredTrack;
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') this.ctx.resume();
      if (this.pendingTrack !== 'none' && this.currentTrack !== this.pendingTrack) {
        this.playMusic(this.pendingTrack);
      }
      return;
    }
    this.initialized = true;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = this.muted ? 0 : 0.42;
    this.bgmGain.connect(this.ctx.destination);

    for (const [key, url] of Object.entries(this.sfxFiles)) {
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (decoded) this.buffers.set(key, decoded);
        })
        .catch(() => {});
    }

    for (const [track, url] of Object.entries(this.musicFiles)) {
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (decoded) {
            this.bgmBuffers.set(track, decoded);
            if (this.pendingTrack === track && this.currentTrack !== track) {
              this.startBufferMusic(track as MusicTrack);
            }
          }
        })
        .catch(() => {});
    }
  }

  getTrack(): MusicTrack {
    return this.currentTrack;
  }

  setSpeedShoesRate(fast: boolean): void {
    const desired = fast ? 1.24 : 1.0;
    if (this.playbackRate === desired) return;
    this.playbackRate = desired;
    if (this.bgmSource && this.ctx && (this.currentTrack === 'stage' || this.currentTrack === 'stage2' || this.currentTrack === 'ruins')) {
      this.bgmSource.playbackRate.setValueAtTime(desired, this.ctx.currentTime);
    }
  }

  playMusic(track: MusicTrack): void {
    this.pendingTrack = track;
    if (!this.ctx) return;
    if (track === 'none') {
      this.stopMusic();
      return;
    }
    if (this.currentTrack === track && this.bgmSource) return;
    if (this.bgmBuffers.has(track)) {
      this.startBufferMusic(track);
    }
  }

  private startBufferMusic(track: MusicTrack): void {
    if (!this.ctx || !this.bgmGain || track === 'none') return;
    const buf = this.bgmBuffers.get(track);
    if (!buf) return;

    this.stopMusic();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = track !== 'act_clear' && track !== 'drowning';
    if (track === 'stage' || track === 'stage2' || track === 'ruins') {
      src.playbackRate.value = this.playbackRate;
    }
    src.connect(this.bgmGain);
    src.start(0);
    this.bgmSource = src;
    this.currentTrack = track;
  }

  stopMusic(): void {
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
        this.bgmSource.disconnect();
      } catch {
        // ignore
      }
      this.bgmSource = null;
    }
    this.currentTrack = 'none';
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
    this.stopMusic();
    setTimeout(() => {
      if (!this.muted) {
        this.playMusic('act_clear');
      }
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
