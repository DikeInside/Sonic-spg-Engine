#!/usr/bin/env python3
"""
Procedural Retro Audio Generator for Sonic Clone (C99 / Raylib).
Synthesizes 16-bit PCM Sega Genesis / Mega Drive (YM2612 chiptune) sounds:
- SFX: jump.wav, ring.wav, spindash_rev.wav, spindash_release.wav
- BGM: title_theme.ogg, stage_theme.ogg (seamless loops)

Uses Python standard libraries (wave, struct, math, os, subprocess) and ffmpeg for OGG encoding.
"""

import math
import os
import random
import struct
import subprocess
import tempfile
import wave

SAMPLE_RATE = 44100

def ensure_dirs():
    os.makedirs("assets/music", exist_ok=True)
    os.makedirs("assets/sfx", exist_ok=True)

def note_to_freq(note_name):
    """Convert note name like 'C4', 'F#4', 'Bb3' to frequency in Hz."""
    notes = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3,
             'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8,
             'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}
    letter = note_name[0]
    idx = 1
    accidental = ""
    if len(note_name) > 1 and note_name[1] in ('#', 'b'):
        accidental = note_name[1]
        idx = 2
    octave = int(note_name[idx:])
    key = letter + accidental
    semitone = notes[key] + (octave + 1) * 12
    # A4 (note 69) = 440 Hz
    return 440.0 * (2.0 ** ((semitone - 69) / 12.0))

def clamp(val, low, high):
    return max(low, min(high, val))

def save_wav(filename, samples, sample_rate=SAMPLE_RATE):
    """Save normalized/clamped float samples (-1.0 to 1.0) as 16-bit PCM WAV."""
    int_samples = []
    for s in samples:
        s_clamped = clamp(s, -0.999, 0.999)
        int_samples.append(int(s_clamped * 32767.0))
    raw_data = struct.pack(f"<{len(int_samples)}h", *int_samples)
    with wave.open(filename, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(raw_data)
    print(f"  [WAV] Saved {filename} ({len(samples)} samples, {len(samples)/sample_rate:.2f}s)")

def convert_to_ogg(wav_path, ogg_path):
    """Convert WAV file to OGG Vorbis using ffmpeg."""
    cmd = [
        "ffmpeg", "-y", "-i", wav_path,
        "-c:a", "libvorbis", "-q:a", "5",
        ogg_path
    ]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg conversion failed: {res.stderr.decode('utf-8', errors='ignore')}")
    print(f"  [OGG] Generated {ogg_path} ({os.path.getsize(ogg_path)} bytes)")

# =============================================================================
# SFX GENERATORS
# =============================================================================

def generate_jump_sfx():
    """Jump SFX: classic rising chirpy boing (300 Hz -> 850 Hz)."""
    duration = 0.20
    num_samples = int(SAMPLE_RATE * duration)
    samples = [0.0] * num_samples
    phase = 0.0
    f_start = 300.0
    f_end = 850.0

    for i in range(num_samples):
        t = i / SAMPLE_RATE
        progress = t / duration
        # Frequency sweep with exponential rise
        freq = f_start * ((f_end / f_start) ** progress)
        phase += 2.0 * math.pi * freq / SAMPLE_RATE

        # YM2612 style tone: fundamental sine + soft square component + 2nd harmonic
        s1 = math.sin(phase)
        s_sq = 1.0 if s1 >= 0 else -1.0
        val = 0.70 * s1 + 0.20 * s_sq + 0.10 * math.sin(phase * 2.0)

        # Amplitude Envelope: fast attack (5ms), gentle decay
        if t < 0.005:
            env = t / 0.005
        else:
            env = (1.0 - (progress ** 1.2)) * 0.85
        samples[i] = val * env

    save_wav("assets/sfx/jump.wav", samples)

def generate_ring_sfx():
    """Ring SFX: double crystalline bell chimes (B5 987 Hz -> E6 1318 Hz)."""
    t_chime1 = 0.08
    duration = 0.38
    num_samples = int(SAMPLE_RATE * duration)
    samples = [0.0] * num_samples

    f1 = 987.77   # B5
    f2 = 1318.51  # E6

    phase1_c = 0.0
    phase1_m = 0.0
    phase2_c = 0.0
    phase2_m = 0.0

    for i in range(num_samples):
        t = i / SAMPLE_RATE
        val = 0.0

        # Chime 1: B5 starting at t=0
        if t < duration:
            t1 = t
            env1 = math.exp(-t1 * 22.0) if t1 < t_chime1 else math.exp(-t1 * 14.0) * 0.4
            phase1_c += 2.0 * math.pi * f1 / SAMPLE_RATE
            phase1_m += 2.0 * math.pi * (f1 * 3.5) / SAMPLE_RATE
            # FM bell formula: sin(wc*t + I*sin(wm*t))
            mod1 = 1.5 * math.exp(-t1 * 30.0) * math.sin(phase1_m)
            s_bell1 = math.sin(phase1_c + mod1) + 0.25 * math.sin(phase1_c * 2.0)
            val += s_bell1 * env1 * 0.75

        # Chime 2: E6 starting at t=t_chime1
        if t >= t_chime1:
            t2 = t - t_chime1
            env2 = math.exp(-t2 * 11.0)
            phase2_c += 2.0 * math.pi * f2 / SAMPLE_RATE
            phase2_m += 2.0 * math.pi * (f2 * 4.0) / SAMPLE_RATE
            mod2 = 2.0 * math.exp(-t2 * 25.0) * math.sin(phase2_m)
            s_bell2 = math.sin(phase2_c + mod2) + 0.3 * math.sin(phase2_c * 2.0) + 0.15 * math.sin(phase2_c * 3.0)
            val += s_bell2 * env2 * 0.85

        samples[i] = clamp(val, -0.95, 0.95)

    save_wav("assets/sfx/ring.wav", samples)

def generate_spindash_rev_sfx():
    """Spin Dash Rev SFX: rapid ascending chirp with FM metallic texture."""
    duration = 0.28
    num_samples = int(SAMPLE_RATE * duration)
    samples = [0.0] * num_samples

    phase_c = 0.0
    phase_m = 0.0
    f_start = 220.0
    f_end = 780.0

    for i in range(num_samples):
        t = i / SAMPLE_RATE
        progress = t / duration
        # Fast exponential upward frequency sweep
        freq = f_start * ((f_end / f_start) ** (progress ** 0.85))

        phase_c += 2.0 * math.pi * freq / SAMPLE_RATE
        phase_m += 2.0 * math.pi * (freq * 2.0) / SAMPLE_RATE

        # Modulator with vibrant FM rasp
        fm_idx = 2.5 * (1.0 - progress * 0.4)
        val = math.sin(phase_c + fm_idx * math.sin(phase_m))

        # Pulse overtone for Genesis bite
        val += 0.3 * (1.0 if math.sin(phase_c * 2.0) > 0 else -1.0)

        # Envelope
        if t < 0.01:
            env = t / 0.01
        else:
            env = (1.0 - (progress ** 1.5)) * 0.8
        samples[i] = val * env * 0.75

    save_wav("assets/sfx/spindash_rev.wav", samples)

def generate_spindash_release_sfx():
    """Spin Dash Release SFX: energetic whoosh and low-end rumble."""
    duration = 0.45
    num_samples = int(SAMPLE_RATE * duration)
    samples = [0.0] * num_samples

    rng = random.Random(42)
    # Low-pass filter state
    lp_state = 0.0
    phase_sub = 0.0

    for i in range(num_samples):
        t = i / SAMPLE_RATE
        progress = t / duration

        # 1. Whoosh Noise (shaped with dynamic low-pass)
        raw_noise = (rng.random() * 2.0 - 1.0)
        # Filter cutoff sweeps up then down
        cutoff_norm = 0.45 * math.sin(progress * math.pi) + 0.05
        lp_state += cutoff_norm * (raw_noise - lp_state)
        noise_env = math.sin(progress * math.pi) ** 1.3

        # 2. Sub-bass rumble: 150 Hz sweeping down to 40 Hz
        sub_freq = 150.0 * (0.28 ** progress)
        phase_sub += 2.0 * math.pi * sub_freq / SAMPLE_RATE
        sub_val = math.sin(phase_sub) + 0.4 * math.sin(phase_sub * 2.0)
        sub_env = math.exp(-progress * 4.0)

        val = (lp_state * 0.65 * noise_env) + (sub_val * 0.55 * sub_env)
        samples[i] = clamp(val, -0.95, 0.95)

    save_wav("assets/sfx/spindash_release.wav", samples)

def generate_explosion_sfx():
    """Retro Badnik Explosion SFX: filtered white noise with rapid decay and low-end rumble."""
    duration = 0.38
    num_samples = int(SAMPLE_RATE * duration)
    samples = [0.0] * num_samples
    rng = random.Random(777)
    lp_state = 0.0
    phase_sub = 0.0

    for i in range(num_samples):
        t = i / SAMPLE_RATE
        progress = t / duration

        # White noise with progressive low-pass filter decay
        raw_noise = (rng.random() * 2.0 - 1.0)
        cutoff = max(0.02, 0.45 * (1.0 - progress * 0.8))
        lp_state += cutoff * (raw_noise - lp_state)

        noise_env = math.exp(-progress * 9.0)

        # Low-frequency rumble sweep (130 Hz -> 35 Hz)
        sub_freq = 130.0 * (0.27 ** progress)
        phase_sub += 2.0 * math.pi * sub_freq / SAMPLE_RATE
        sub_val = math.sin(phase_sub) + 0.3 * math.sin(phase_sub * 2.0)
        sub_env = math.exp(-progress * 6.5)

        # Crackle distortion
        val = (lp_state * 0.75 * noise_env) + (sub_val * 0.60 * sub_env)
        # Soft clipping
        val = clamp(val * 1.3, -0.98, 0.98)
        samples[i] = val

    save_wav("assets/sfx/explosion.wav", samples)

def generate_hurt_sfx():
    """Hurt SFX: metallic descending hit and ring scatter crunch."""
    duration = 0.35
    num_samples = int(SAMPLE_RATE * duration)
    samples = [0.0] * num_samples
    rng = random.Random(999)
    phase_c = 0.0
    phase_m = 0.0

    for i in range(num_samples):
        t = i / SAMPLE_RATE
        progress = t / duration

        # Rapid descending carrier: 550 Hz down to 90 Hz
        freq = 550.0 * (0.16 ** (progress ** 0.8))
        phase_c += 2.0 * math.pi * freq / SAMPLE_RATE
        phase_m += 2.0 * math.pi * (freq * 2.5) / SAMPLE_RATE

        # FM dissonance
        fm_mod = 3.0 * math.exp(-progress * 8.0) * math.sin(phase_m)
        tone = math.sin(phase_c + fm_mod)

        # Noise punch on impact
        noise = (rng.random() * 2.0 - 1.0) * math.exp(-progress * 25.0)

        env = math.exp(-progress * 7.0)
        val = (tone * 0.70 + noise * 0.60) * env
        samples[i] = clamp(val, -0.95, 0.95)

    save_wav("assets/sfx/hurt.wav", samples)

def generate_bumper_sfx():
    """Bumper SFX: sharp bouncy spring sound with high harmonic boing."""
    duration = 0.22
    num_samples = int(SAMPLE_RATE * duration)
    samples = [0.0] * num_samples
    phase_c = 0.0
    phase_m = 0.0

    # Rapid pitch bend upward then slight downward settle (240 -> 980 -> 720)
    for i in range(num_samples):
        t = i / SAMPLE_RATE
        progress = t / duration

        if progress < 0.25:
            # Ascending chirp
            p = progress / 0.25
            freq = 240.0 + (980.0 - 240.0) * (p ** 0.5)
        else:
            # Settle & wobble
            p = (progress - 0.25) / 0.75
            wobble = 1.0 + 0.06 * math.sin(2.0 * math.pi * 32.0 * t)
            freq = (980.0 - 260.0 * p) * wobble

        phase_c += 2.0 * math.pi * freq / SAMPLE_RATE
        phase_m += 2.0 * math.pi * (freq * 3.0) / SAMPLE_RATE

        # Bell-like FM bounce
        fm_mod = 1.8 * math.exp(-progress * 9.0) * math.sin(phase_m)
        tone = math.sin(phase_c + fm_mod) + 0.25 * math.sin(phase_c * 2.0)

        env = (1.0 - (progress ** 1.3)) * math.exp(-progress * 3.0)
        val = tone * env * 0.85
        samples[i] = clamp(val, -0.95, 0.95)

    save_wav("assets/sfx/bumper.wav", samples)

# =============================================================================
# CHIPTUNE BGM SYNTHESIS HELPERS
# =============================================================================

class ChiptuneSynth:
    def __init__(self, num_samples):
        self.num_samples = num_samples
        self.buffer = [0.0] * num_samples
        self.rng = random.Random(1337)

    def render_kick(self, start_sample, duration_sec=0.12, amp=0.85):
        samples_len = int(duration_sec * SAMPLE_RATE)
        phase = 0.0
        for i in range(samples_len):
            idx = start_sample + i
            if idx >= self.num_samples:
                break
            t = i / SAMPLE_RATE
            freq = 160.0 * (0.25 ** (t / duration_sec))
            phase += 2.0 * math.pi * freq / SAMPLE_RATE
            env = (1.0 - t / duration_sec) ** 2.0
            # Distorted kick punch
            sample = math.sin(phase) * 1.3
            sample = clamp(sample, -1.0, 1.0) * env * amp
            self.buffer[idx] += sample

    def render_snare(self, start_sample, duration_sec=0.18, amp=0.65):
        samples_len = int(duration_sec * SAMPLE_RATE)
        phase_body = 0.0
        lp = 0.0
        for i in range(samples_len):
            idx = start_sample + i
            if idx >= self.num_samples:
                break
            t = i / SAMPLE_RATE
            progress = t / duration_sec
            # Tonal drum body (200 Hz -> 100 Hz)
            freq = 200.0 * (0.5 ** progress)
            phase_body += 2.0 * math.pi * freq / SAMPLE_RATE
            body_env = math.exp(-progress * 12.0)
            body = math.sin(phase_body) * body_env * 0.4

            # Snare noise snap
            noise = (self.rng.random() * 2.0 - 1.0)
            lp += 0.6 * (noise - lp)
            noise_env = math.exp(-progress * 10.0)
            sample = (body + lp * 0.7 * noise_env) * amp
            self.buffer[idx] += sample

    def render_hihat(self, start_sample, duration_sec=0.04, amp=0.35, open_hat=False):
        if open_hat:
            duration_sec = 0.16
        samples_len = int(duration_sec * SAMPLE_RATE)
        hp_prev = 0.0
        for i in range(samples_len):
            idx = start_sample + i
            if idx >= self.num_samples:
                break
            t = i / SAMPLE_RATE
            progress = t / duration_sec
            noise = (self.rng.random() * 2.0 - 1.0)
            # High-pass filter
            hp = noise - hp_prev
            hp_prev = noise * 0.85
            env = math.exp(-progress * (8.0 if open_hat else 25.0))
            self.buffer[idx] += hp * env * amp

    def render_fm_bass(self, start_sample, duration_samples, freq, amp=0.55):
        """Classic YM2612 LatelyBass / Solid Bass sound."""
        phase_c = 0.0
        phase_m = 0.0
        for i in range(duration_samples):
            idx = start_sample + i
            if idx >= self.num_samples:
                break
            t = i / SAMPLE_RATE
            # Modulator sweeps index down rapidly for characteristic FM slap
            m_env = math.exp(-t * 22.0)
            mod_idx = 3.0 * m_env + 0.3
            phase_m += 2.0 * math.pi * freq / SAMPLE_RATE
            phase_c += 2.0 * math.pi * freq / SAMPLE_RATE
            # Carrier + Modulator
            sample = math.sin(phase_c + mod_idx * math.sin(phase_m))
            # Note amplitude envelope
            amp_env = (1.0 - (i / duration_samples) ** 1.8) * amp
            self.buffer[idx] += sample * amp_env

    def render_synth_lead(self, start_sample, duration_samples, freq, amp=0.40):
        """Brite chiptune square/saw synth lead with subtle vibrato."""
        phase = 0.0
        vibrato_phase = 0.0
        for i in range(duration_samples):
            idx = start_sample + i
            if idx >= self.num_samples:
                break
            t = i / SAMPLE_RATE
            # 6 Hz vibrato after 50ms
            vib_depth = 0.02 * min(1.0, max(0.0, (t - 0.05) * 8.0))
            vibrato = 1.0 + vib_depth * math.sin(vibrato_phase)
            vibrato_phase += 2.0 * math.pi * 6.0 / SAMPLE_RATE

            f_cur = freq * vibrato
            phase += 2.0 * math.pi * f_cur / SAMPLE_RATE

            # Blend of 50% duty square + 25% duty pulse for classic chiptune sound
            s_sq1 = 1.0 if (phase % (2.0 * math.pi)) < math.pi else -1.0
            s_sq2 = 1.0 if (phase % (2.0 * math.pi)) < (0.5 * math.pi) else -1.0
            s_saw = (phase % (2.0 * math.pi)) / math.pi - 1.0
            val = 0.5 * s_sq1 + 0.3 * s_sq2 + 0.2 * s_saw

            # Attack / Release envelope
            if t < 0.008:
                env = t / 0.008
            else:
                env = max(0.0, 1.0 - (i / duration_samples) ** 2.2)
            self.buffer[idx] += val * env * amp

    def render_synth_arp(self, start_sample, duration_samples, freq, amp=0.30):
        """Short staccato arpeggio pluck."""
        phase = 0.0
        for i in range(duration_samples):
            idx = start_sample + i
            if idx >= self.num_samples:
                break
            phase += 2.0 * math.pi * freq / SAMPLE_RATE
            # Sine + FM overtone
            val = math.sin(phase) + 0.4 * math.sin(phase * 2.0) + 0.2 * math.sin(phase * 3.0)
            env = math.exp(-(i / duration_samples) * 4.5)
            self.buffer[idx] += val * env * amp

    def apply_seamless_loop(self, crossfade_samples=256):
        """Micro cross-fade buffer head and tail to guarantee 0 clicks on repeat."""
        for i in range(crossfade_samples):
            alpha = i / crossfade_samples
            tail_idx = self.num_samples - crossfade_samples + i
            # Blend tail into head
            self.buffer[i] = self.buffer[i] * alpha + self.buffer[tail_idx] * (1.0 - alpha)
            self.buffer[tail_idx] = self.buffer[i]

    def get_samples(self):
        # Soft-limit master normalization
        max_val = max(max(abs(s) for s in self.buffer), 0.001)
        target = 0.90
        gain = target / max_val if max_val > target else 1.0
        return [clamp(s * gain, -0.98, 0.98) for s in self.buffer]

# =============================================================================
# BGM 1: TITLE THEME (assets/music/title_theme.ogg)
# =============================================================================

def generate_title_theme():
    """
    Title Screen Theme:
    Tempo: 135 BPM, 8 bars seamless loop (~14.22s).
    Bright, catchy retro chiptune melody with pumping FM bass and drum beat.
    """
    bpm = 135.0
    beats_per_bar = 4
    total_bars = 8
    total_beats = total_bars * beats_per_bar
    samples_per_beat = int((60.0 / bpm) * SAMPLE_RATE)
    samples_per_16th = samples_per_beat // 4
    total_samples = total_beats * samples_per_beat

    synth = ChiptuneSynth(total_samples)

    # 1. Drums (Kick on 1 & 3, Snare on 2 & 4, continuous 16th Hi-hats)
    for beat in range(total_beats):
        beat_sample = beat * samples_per_beat
        bar_beat = beat % 4

        if bar_beat in (0, 2):
            synth.render_kick(beat_sample, duration_sec=0.14, amp=0.80)
            # Occasional syncopated kick
            if bar_beat == 2 and (beat // 4) % 2 == 1:
                synth.render_kick(beat_sample + int(samples_per_beat * 0.75), duration_sec=0.10, amp=0.60)
        if bar_beat in (1, 3):
            synth.render_snare(beat_sample, duration_sec=0.16, amp=0.65)

        # Hi-hats on each 16th note
        for s16 in range(4):
            open_h = (s16 == 2 and bar_beat == 3)
            synth.render_hihat(beat_sample + s16 * samples_per_16th, duration_sec=0.035, amp=0.25, open_hat=open_h)

    # 2. Bassline (Pumping 8th notes, C major / A minor upbeat progression)
    # 8 Bars progression: C - G - Am - F - C - G - F - G
    chord_roots = ['C3', 'G2', 'A2', 'F2', 'C3', 'G2', 'F2', 'G2']
    for bar in range(total_bars):
        root = chord_roots[bar]
        r_freq = note_to_freq(root)
        oct_freq = r_freq * 2.0
        bar_sample = bar * 4 * samples_per_beat

        # Pumping 8-note octave pattern
        pattern = [r_freq, r_freq, oct_freq, r_freq, r_freq, oct_freq, r_freq, oct_freq]
        for step in range(8):
            start = bar_sample + step * (samples_per_beat // 2)
            synth.render_fm_bass(start, int(samples_per_beat * 0.42), pattern[step], amp=0.60)

    # 3. Lead Melody (Catchy, cheerful chiptune hook)
    # Melody defined in (bar_idx, step_in_16ths, note, length_in_16ths)
    melody_notes = [
        # Bar 1 (C major)
        (0, 0, 'E4', 3), (0, 3, 'G4', 3), (0, 6, 'C5', 4), (0, 10, 'B4', 2), (0, 12, 'A4', 2), (0, 14, 'G4', 2),
        # Bar 2 (G major)
        (1, 0, 'D4', 4), (1, 4, 'B4', 4), (1, 8, 'A4', 3), (1, 11, 'G4', 3), (1, 14, 'F#4', 2),
        # Bar 3 (A minor)
        (2, 0, 'E4', 3), (2, 3, 'A4', 3), (2, 6, 'C5', 4), (2, 10, 'D5', 2), (2, 12, 'E5', 4),
        # Bar 4 (F major)
        (3, 0, 'D5', 3), (3, 3, 'C5', 3), (3, 6, 'A4', 4), (3, 10, 'G4', 2), (3, 12, 'A4', 4),
        # Bar 5 (C major variation)
        (4, 0, 'E5', 3), (4, 3, 'D5', 3), (4, 6, 'C5', 4), (4, 10, 'G4', 2), (4, 12, 'C5', 4),
        # Bar 6 (G major)
        (5, 0, 'D5', 4), (5, 4, 'E5', 2), (5, 6, 'D5', 2), (5, 8, 'B4', 4), (5, 12, 'G4', 4),
        # Bar 7 (F major)
        (6, 0, 'A4', 3), (6, 3, 'C5', 3), (6, 6, 'E5', 4), (6, 10, 'D5', 2), (6, 12, 'C5', 4),
        # Bar 8 (G major turnaround back to C)
        (7, 0, 'D5', 3), (7, 3, 'E5', 3), (7, 6, 'F5', 3), (7, 9, 'G5', 4), (7, 13, 'B4', 3),
    ]

    for bar, step, note, dur_16ths in melody_notes:
        start_samp = bar * 4 * samples_per_beat + step * samples_per_16th
        dur_samp = dur_16ths * samples_per_16th
        synth.render_synth_lead(start_samp, dur_samp, note_to_freq(note), amp=0.38)

    # 4. Seamless loop crossfade
    synth.apply_seamless_loop(crossfade_samples=512)

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp_wav:
        wav_path = tmp_wav.name
    save_wav(wav_path, synth.get_samples())
    convert_to_ogg(wav_path, "assets/music/title_theme.ogg")
    os.remove(wav_path)

# =============================================================================
# BGM 2: STAGE THEME (assets/music/stage_theme.ogg)
# =============================================================================

def generate_stage_theme():
    """
    Stage Theme (Green Coast):
    Tempo: 150 BPM, 12 bars seamless loop (19.20s).
    Fast, energetic chiptune track with walking bassline, 16th-note synth arpeggios,
    and driving chiptune drums.
    """
    bpm = 150.0
    beats_per_bar = 4
    total_bars = 12
    total_beats = total_bars * beats_per_bar
    samples_per_beat = int((60.0 / bpm) * SAMPLE_RATE)
    samples_per_16th = samples_per_beat // 4
    total_samples = total_beats * samples_per_beat

    synth = ChiptuneSynth(total_samples)

    # 1. Driving drums (Upbeat 150 BPM rhythm with syncopations)
    for beat in range(total_beats):
        beat_sample = beat * samples_per_beat
        bar_beat = beat % 4
        bar = beat // 4

        # Dynamic Kick: on 1 and & of 2 and 3
        if bar_beat == 0:
            synth.render_kick(beat_sample, duration_sec=0.13, amp=0.85)
        elif bar_beat == 1:
            # Syncopated kick on &
            synth.render_kick(beat_sample + 2 * samples_per_16th, duration_sec=0.11, amp=0.75)
        elif bar_beat == 2:
            synth.render_kick(beat_sample, duration_sec=0.13, amp=0.80)

        # Snare on 2 and 4, plus fill on bar 12
        if bar_beat in (1, 3):
            synth.render_snare(beat_sample, duration_sec=0.15, amp=0.70)
        if bar == 11 and bar_beat == 3:
            # Drum fill in last beat
            synth.render_snare(beat_sample + 2 * samples_per_16th, duration_sec=0.10, amp=0.65)
            synth.render_snare(beat_sample + 3 * samples_per_16th, duration_sec=0.10, amp=0.75)

        # 16th Hi-hats with accent
        for s16 in range(4):
            open_h = (s16 == 2 and bar_beat % 2 == 1)
            amp_h = 0.35 if s16 == 0 else 0.20
            synth.render_hihat(beat_sample + s16 * samples_per_16th, duration_sec=0.035, amp=amp_h, open_hat=open_h)

    # 2. Walking Bassline (Masato Nakamura YM2612 style walking groove)
    # Harmony: G - G - C - D - G - G - C - D - Em - C - Am - D
    chord_bass_lines = [
        # Bar 0: G Major
        ['G2', 'B2', 'D3', 'E3', 'G3', 'E3', 'D3', 'B2'],
        # Bar 1: G Major
        ['G2', 'B2', 'D3', 'F#3', 'G3', 'D3', 'B2', 'A2'],
        # Bar 2: C Major
        ['C3', 'E3', 'G3', 'A3', 'C4', 'A3', 'G3', 'E3'],
        # Bar 3: D Major
        ['D3', 'F#3', 'A3', 'C4', 'D4', 'C4', 'A3', 'F#3'],
        # Bar 4: G Major
        ['G2', 'B2', 'D3', 'E3', 'G3', 'D3', 'B2', 'D3'],
        # Bar 5: G Major
        ['G2', 'B2', 'D3', 'F#3', 'G3', 'F#3', 'D3', 'B2'],
        # Bar 6: C Major
        ['C3', 'E3', 'G3', 'B3', 'C4', 'G3', 'E3', 'C3'],
        # Bar 7: D Major
        ['D3', 'F#3', 'A3', 'D4', 'C4', 'A3', 'F#3', 'D3'],
        # Bar 8: Em
        ['E3', 'G3', 'B3', 'E4', 'D4', 'B3', 'G3', 'E3'],
        # Bar 9: C Major
        ['C3', 'E3', 'G3', 'C4', 'B3', 'G3', 'E3', 'C3'],
        # Bar 10: Am
        ['A2', 'C3', 'E3', 'A3', 'G3', 'E3', 'C3', 'A2'],
        # Bar 11: D Major (turnaround)
        ['D3', 'F#3', 'A3', 'D4', 'E4', 'F#4', 'A4', 'D3'],
    ]

    for bar, notes in enumerate(chord_bass_lines):
        bar_sample = bar * 4 * samples_per_beat
        for step, note in enumerate(notes):
            start = bar_sample + step * (samples_per_beat // 2)
            synth.render_fm_bass(start, int(samples_per_beat * 0.44), note_to_freq(note), amp=0.60)

    # 3. Arpeggiated Synth (16th notes fast arpeggios on higher register)
    chord_arps = [
        # G major
        ['G4', 'B4', 'D5', 'G5'],
        # G major
        ['G4', 'B4', 'D5', 'F#5'],
        # C major
        ['C4', 'E4', 'G4', 'C5'],
        # D major
        ['D4', 'F#4', 'A4', 'D5'],
        # G major
        ['G4', 'B4', 'D5', 'G5'],
        # G major
        ['G4', 'B4', 'D5', 'G5'],
        # C major
        ['C4', 'E4', 'G4', 'C5'],
        # D major
        ['D4', 'F#4', 'A4', 'D5'],
        # Em
        ['E4', 'G4', 'B4', 'E5'],
        # C major
        ['C4', 'E4', 'G4', 'C5'],
        # Am
        ['A3', 'C4', 'E4', 'A4'],
        # D major
        ['D4', 'F#4', 'A4', 'D5'],
    ]

    for bar, arp_chord in enumerate(chord_arps):
        bar_sample = bar * 4 * samples_per_beat
        for s16 in range(16):
            # Arpeggiate up and down
            arp_note = arp_chord[s16 % 4]
            start = bar_sample + s16 * samples_per_16th
            synth.render_synth_arp(start, samples_per_16th, note_to_freq(arp_note), amp=0.22)

    # 4. Heroic High-Energy Synth Lead (Sonic Rush / Nakamura inspired)
    stage_melody = [
        # Bar 0-1
        (0, 0, 'D5', 2), (0, 2, 'G5', 4), (0, 6, 'A5', 2), (0, 8, 'B5', 4), (0, 12, 'A5', 2), (0, 14, 'G5', 2),
        (1, 0, 'E5', 4), (1, 4, 'D5', 4), (1, 8, 'G5', 6), (1, 14, 'A5', 2),
        # Bar 2-3
        (2, 0, 'B5', 3), (2, 3, 'C6', 3), (2, 6, 'B5', 2), (2, 8, 'A5', 4), (2, 12, 'G5', 4),
        (3, 0, 'A5', 6), (3, 6, 'B5', 2), (3, 8, 'A5', 4), (3, 12, 'F#5', 4),
        # Bar 4-5
        (4, 0, 'G5', 4), (4, 4, 'B5', 4), (4, 8, 'D6', 4), (4, 12, 'C6', 2), (4, 14, 'B5', 2),
        (5, 0, 'A5', 4), (5, 4, 'G5', 4), (5, 8, 'E5', 6), (5, 14, 'G5', 2),
        # Bar 6-7
        (6, 0, 'C6', 4), (6, 4, 'B5', 2), (6, 6, 'A5', 2), (6, 8, 'G5', 4), (6, 12, 'E5', 4),
        (7, 0, 'D5', 6), (7, 6, 'E5', 2), (7, 8, 'F#5', 4), (7, 12, 'A5', 4),
        # Bar 8-9 (Bridge)
        (8, 0, 'G5', 3), (8, 3, 'F#5', 3), (8, 6, 'E5', 4), (8, 10, 'B4', 2), (8, 12, 'E5', 4),
        (9, 0, 'G5', 3), (9, 3, 'A5', 3), (9, 6, 'B5', 4), (9, 10, 'C6', 2), (9, 12, 'B5', 4),
        # Bar 10-11 (Climax & resolution)
        (10, 0, 'A5', 4), (10, 4, 'E5', 4), (10, 8, 'A5', 4), (10, 12, 'B5', 4),
        (11, 0, 'C6', 3), (11, 3, 'D6', 3), (11, 6, 'C6', 2), (11, 8, 'B5', 4), (11, 12, 'A5', 4),
    ]

    for bar, step, note, dur_16ths in stage_melody:
        start_samp = bar * 4 * samples_per_beat + step * samples_per_16th
        dur_samp = dur_16ths * samples_per_16th
        synth.render_synth_lead(start_samp, dur_samp, note_to_freq(note), amp=0.42)

    # 5. Seamless loop crossfade
    synth.apply_seamless_loop(crossfade_samples=512)

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp_wav:
        wav_path = tmp_wav.name
    save_wav(wav_path, synth.get_samples())
    convert_to_ogg(wav_path, "assets/music/stage_theme.ogg")
    os.remove(wav_path)

def main():
    print("=== SYNTHESIZING RETRO YM2612 CHIPTUNE AUDIO ASSETS ===")
    ensure_dirs()

    print("\n[1/9] Synthesizing Jump SFX...")
    generate_jump_sfx()

    print("\n[2/9] Synthesizing Ring SFX...")
    generate_ring_sfx()

    print("\n[3/9] Synthesizing Spin Dash Rev SFX...")
    generate_spindash_rev_sfx()

    print("\n[4/9] Synthesizing Spin Dash Release SFX...")
    generate_spindash_release_sfx()

    print("\n[5/9] Synthesizing Explosion SFX...")
    generate_explosion_sfx()

    print("\n[6/9] Synthesizing Hurt SFX...")
    generate_hurt_sfx()

    print("\n[7/9] Synthesizing Bumper SFX...")
    generate_bumper_sfx()

    print("\n[8/9] Synthesizing Title Theme BGM (Seamless OGG Loop)...")
    generate_title_theme()

    print("\n[9/9] Synthesizing Stage Theme BGM (Seamless OGG Loop)...")
    generate_stage_theme()

    print("\n=== ALL RETRO AUDIO ASSETS GENERATED SUCCESSFULLY ===")

if __name__ == "__main__":
    main()
