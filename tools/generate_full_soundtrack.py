#!/usr/bin/env python3
"""
Full Commercial Retro Chiptune Soundtrack Generator (YM2612 / Mega Drive Style).
Synthesizes:
1. SFX:
   - assets/sfx/spring.wav (Classic boing / vertical spring launch)
   - assets/sfx/checkpoint.wav (Starpost dual crystal chime)
   - assets/sfx/spike.wav (Metallic impalement crunch)
2. BGM (Seamless OGG loops for all 8 Zones):
   - assets/music/green_coast.ogg (Funky upbeat Green Coast Act 1)
   - assets/music/neon_metro.ogg (128 BPM Dark Cyber Synthwave)
   - assets/music/marble_ruins.ogg (110 BPM Ancient Mystic minor key)
   - assets/music/hydro_cavern.ogg (122 BPM Aquatic crystal cave)
   - assets/music/casino_carnival.ogg (155 BPM High-energy syncopated jazz swing)
   - assets/music/sky_sanctuary.ogg (138 BPM Celestial ethereal chords)
   - assets/music/magma_foundry.ogg (146 BPM Industrial metallic driving rock)
   - assets/music/cyber_fortress.ogg (162 BPM Driving techno boss base)
   - assets/music/act_clear.ogg (Triumphant victory fanfare)
"""

import math
import os
import random
import struct
import subprocess
import tempfile
import wave

SAMPLE_RATE = 44100

def clamp(val, low, high):
    return max(low, min(high, val))

def note_to_freq(note_name):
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
    return 440.0 * (2.0 ** ((semitone - 69) / 12.0))

def save_wav(filename, samples, sample_rate=SAMPLE_RATE):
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
    cmd = ["ffmpeg", "-y", "-i", wav_path, "-c:a", "libvorbis", "-q:a", "5", ogg_path]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg failed: {res.stderr.decode('utf-8', errors='ignore')}")
    print(f"  [OGG] Generated {ogg_path} ({os.path.getsize(ogg_path)} bytes)")

# =============================================================================
# NEW SFX
# =============================================================================

def generate_spring_sfx():
    """Spring SFX: high-speed boing with rapid pitch modulation (180 Hz -> 920 Hz)."""
    duration = 0.32
    num_samples = int(SAMPLE_RATE * duration)
    samples = [0.0] * num_samples
    phase = 0.0
    for i in range(num_samples):
        t = i / SAMPLE_RATE
        progress = t / duration
        # Exponential pitch rise + wobble
        base_freq = 180.0 * ((920.0 / 180.0) ** (progress ** 0.8))
        wobble = 1.0 + 0.08 * math.sin(2.0 * math.pi * 38.0 * t)
        freq = base_freq * wobble
        phase += 2.0 * math.pi * freq / SAMPLE_RATE
        # YM2612 FM spring tone
        fm = 1.6 * math.exp(-progress * 6.0) * math.sin(phase * 2.0)
        s1 = math.sin(phase + fm)
        s_sq = 1.0 if s1 >= 0 else -1.0
        tone = 0.75 * s1 + 0.25 * s_sq
        env = (1.0 - (progress ** 1.3)) * math.exp(-progress * 2.5)
        samples[i] = clamp(tone * env * 0.90, -0.98, 0.98)
    save_wav("assets/sfx/spring.wav", samples)

def generate_checkpoint_sfx():
    """Checkpoint Starpost SFX: sparkling dual chime (E6 -> G#6 -> B6)."""
    duration = 0.40
    num_samples = int(SAMPLE_RATE * duration)
    samples = [0.0] * num_samples
    notes = [
        (0.00, 0.20, note_to_freq('E6')),
        (0.08, 0.24, note_to_freq('G#6')),
        (0.16, 0.24, note_to_freq('B6'))
    ]
    for start_t, dur_n, freq in notes:
        start_i = int(start_t * SAMPLE_RATE)
        len_i = int(dur_n * SAMPLE_RATE)
        phase_c = 0.0
        phase_m = 0.0
        for j in range(len_i):
            idx = start_i + j
            if idx >= num_samples:
                break
            t_loc = j / SAMPLE_RATE
            prog = t_loc / dur_n
            phase_c += 2.0 * math.pi * freq / SAMPLE_RATE
            phase_m += 2.0 * math.pi * (freq * 2.0) / SAMPLE_RATE
            fm = 1.2 * math.exp(-prog * 10.0) * math.sin(phase_m)
            chime = math.sin(phase_c + fm)
            env = math.exp(-prog * 8.0) * 0.45
            samples[idx] += chime * env
    save_wav("assets/sfx/checkpoint.wav", samples)

def generate_spike_sfx():
    """Spike Hurt SFX: sharp metallic crunch with rapid noise burst."""
    duration = 0.30
    num_samples = int(SAMPLE_RATE * duration)
    samples = [0.0] * num_samples
    rng = random.Random(999)
    phase = 0.0
    for i in range(num_samples):
        t = i / SAMPLE_RATE
        prog = t / duration
        noise = (rng.random() * 2.0 - 1.0)
        freq = 350.0 * (0.3 ** prog)
        phase += 2.0 * math.pi * freq / SAMPLE_RATE
        crunch = 0.6 * noise + 0.4 * (1.0 if math.sin(phase) > 0 else -1.0)
        env = math.exp(-prog * 12.0)
        samples[i] = clamp(crunch * env * 0.85, -0.98, 0.98)
    save_wav("assets/sfx/spike.wav", samples)

# =============================================================================
# SYNTHESIZER CLASS
# =============================================================================

class RetroTrackBuilder:
    def __init__(self, bpm, num_bars, beats_per_bar=4):
        self.bpm = bpm
        self.num_bars = num_bars
        self.beats_per_bar = beats_per_bar
        self.sec_per_beat = 60.0 / bpm
        self.total_seconds = num_bars * beats_per_bar * self.sec_per_beat
        self.num_samples = int(self.total_seconds * SAMPLE_RATE)
        self.buffer = [0.0] * self.num_samples
        self.rng = random.Random(1337)
        self.samples_per_beat = int(self.sec_per_beat * SAMPLE_RATE)
        self.samples_per_16th = self.samples_per_beat // 4

    def add_kick(self, bar, beat):
        start = int((bar * self.beats_per_bar + beat) * self.samples_per_beat)
        dur = int(0.12 * SAMPLE_RATE)
        phase = 0.0
        for i in range(dur):
            idx = start + i
            if idx >= self.num_samples: break
            t = i / SAMPLE_RATE
            freq = 150.0 * (0.22 ** (t / 0.12))
            phase += 2.0 * math.pi * freq / SAMPLE_RATE
            env = (1.0 - t / 0.12) ** 2.0
            self.buffer[idx] += clamp(math.sin(phase) * 1.3, -1.0, 1.0) * env * 0.75

    def add_snare(self, bar, beat):
        start = int((bar * self.beats_per_bar + beat) * self.samples_per_beat)
        dur = int(0.16 * SAMPLE_RATE)
        phase = 0.0
        lp = 0.0
        for i in range(dur):
            idx = start + i
            if idx >= self.num_samples: break
            t = i / SAMPLE_RATE
            prog = t / 0.16
            freq = 200.0 * (0.45 ** prog)
            phase += 2.0 * math.pi * freq / SAMPLE_RATE
            body = math.sin(phase) * math.exp(-prog * 12.0) * 0.4
            noise = (self.rng.random() * 2.0 - 1.0)
            lp += 0.55 * (noise - lp)
            self.buffer[idx] += (body + lp * 0.65 * math.exp(-prog * 9.0)) * 0.60

    def add_hihat(self, bar, step_16th, open_hat=False):
        start = int(bar * self.beats_per_bar * self.samples_per_beat + step_16th * self.samples_per_16th)
        dur = int((0.15 if open_hat else 0.04) * SAMPLE_RATE)
        hp_prev = 0.0
        for i in range(dur):
            idx = start + i
            if idx >= self.num_samples: break
            t = i / SAMPLE_RATE
            prog = t / (0.15 if open_hat else 0.04)
            noise = (self.rng.random() * 2.0 - 1.0)
            hp = noise - hp_prev
            hp_prev = noise * 0.85
            env = math.exp(-prog * (8.0 if open_hat else 24.0))
            self.buffer[idx] += hp * env * (0.28 if open_hat else 0.20)

    def add_fm_bass(self, bar, step_16th, dur_16ths, note, amp=0.50):
        start = int(bar * self.beats_per_bar * self.samples_per_beat + step_16th * self.samples_per_16th)
        dur = int(dur_16ths * self.samples_per_16th)
        freq = note_to_freq(note)
        phase_c = 0.0
        phase_m = 0.0
        for i in range(dur):
            idx = start + i
            if idx >= self.num_samples: break
            t = i / SAMPLE_RATE
            prog = t / (dur / SAMPLE_RATE)
            mod_idx = 3.2 * math.exp(-t * 22.0) + 0.35
            phase_m += 2.0 * math.pi * freq / SAMPLE_RATE
            phase_c += 2.0 * math.pi * freq / SAMPLE_RATE
            fm = math.sin(phase_c + mod_idx * math.sin(phase_m))
            env = (1.0 - prog * 0.3) * math.exp(-t * 3.5)
            self.buffer[idx] += fm * env * amp

    def add_lead(self, bar, step_16th, dur_16ths, note, amp=0.38, vibrato=True):
        start = int(bar * self.beats_per_bar * self.samples_per_beat + step_16th * self.samples_per_16th)
        dur = int(dur_16ths * self.samples_per_16th)
        base_freq = note_to_freq(note)
        phase1 = 0.0
        phase2 = 0.0
        for i in range(dur):
            idx = start + i
            if idx >= self.num_samples: break
            t = i / SAMPLE_RATE
            prog = t / (dur / SAMPLE_RATE)
            vib = 1.0 + (0.015 * math.sin(2.0 * math.pi * 5.5 * t) if (vibrato and t > 0.08) else 0.0)
            f = base_freq * vib
            phase1 += 2.0 * math.pi * f / SAMPLE_RATE
            phase2 += 2.0 * math.pi * (f * 1.004) / SAMPLE_RATE
            s1 = math.sin(phase1)
            s2 = math.sin(phase2)
            sq1 = 1.0 if s1 >= 0 else -1.0
            val = 0.55 * s1 + 0.25 * s2 + 0.20 * sq1
            if t < 0.012:
                env = t / 0.012
            else:
                env = (1.0 - (prog ** 1.8) * 0.4) * 0.95
            self.buffer[idx] += val * env * amp

    def add_arp(self, bar, step_16th, dur_16ths, note, amp=0.20):
        start = int(bar * self.beats_per_bar * self.samples_per_beat + step_16th * self.samples_per_16th)
        dur = int(dur_16ths * self.samples_per_16th)
        freq = note_to_freq(note)
        phase = 0.0
        for i in range(dur):
            idx = start + i
            if idx >= self.num_samples: break
            t = i / SAMPLE_RATE
            prog = t / (dur / SAMPLE_RATE)
            phase += 2.0 * math.pi * freq / SAMPLE_RATE
            s = math.sin(phase)
            sq = 1.0 if s >= 0 else -1.0
            val = 0.65 * s + 0.35 * sq
            env = math.exp(-prog * 4.5) * 0.85
            self.buffer[idx] += val * env * amp

    def export(self, ogg_path):
        # Crossfade loop ends
        fade_len = 512
        for i in range(fade_len):
            w = i / fade_len
            self.buffer[i] = self.buffer[i] * w + self.buffer[self.num_samples - fade_len + i] * (1.0 - w)
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp_wav:
            wav_name = tmp_wav.name
        save_wav(wav_name, self.buffer)
        convert_to_ogg(wav_name, ogg_path)
        os.remove(wav_name)

# =============================================================================
# ZONE THEME COMPOSITIONS
# =============================================================================

def build_neon_metro_theme():
    """Zone 2: Neon Metro - 128 BPM Dark Cyber Synthwave in D minor."""
    b = RetroTrackBuilder(bpm=128, num_bars=8)
    # Drums
    for bar in range(8):
        b.add_kick(bar, 0); b.add_kick(bar, 2)
        b.add_snare(bar, 1); b.add_snare(bar, 3)
        for s in range(16):
            b.add_hihat(bar, s, open_hat=(s in (2, 6, 10, 14)))
    # Bassline: D2 -> F2 -> G2 -> C2
    bass_notes = ['D2', 'D2', 'F2', 'G2', 'D2', 'D2', 'C2', 'C#2']
    for bar in range(8):
        root = bass_notes[bar]
        for s in (0, 3, 6, 8, 10, 12, 14):
            b.add_fm_bass(bar, s, 2, root, amp=0.55)
    # Arp: D minor / F / G
    arps = [
        ['D4', 'F4', 'A4', 'D5'],
        ['D4', 'F4', 'A4', 'C5'],
        ['F4', 'A4', 'C5', 'F5'],
        ['G4', 'Bb4', 'D5', 'G5'],
        ['D4', 'F4', 'A4', 'D5'],
        ['Bb3', 'D4', 'F4', 'Bb4'],
        ['C4', 'E4', 'G4', 'C5'],
        ['A3', 'C#4', 'E4', 'A4']
    ]
    for bar, chord in enumerate(arps):
        for s in range(16):
            b.add_arp(bar, s, 1, chord[s % 4], amp=0.22)
    # Lead melody
    lead = [
        (0, 0, 'D5', 4), (0, 6, 'E5', 2), (0, 8, 'F5', 6), (1, 0, 'A5', 4), (1, 6, 'G5', 4), (1, 12, 'F5', 4),
        (2, 0, 'G5', 6), (2, 8, 'F5', 4), (2, 12, 'D5', 4), (3, 0, 'E5', 8), (3, 10, 'F5', 4),
        (4, 0, 'D5', 4), (4, 6, 'F5', 4), (4, 12, 'A5', 4), (5, 0, 'D6', 6), (5, 8, 'C6', 4), (5, 12, 'Bb5', 4),
        (6, 0, 'A5', 6), (6, 8, 'G5', 4), (6, 12, 'F5', 4), (7, 0, 'E5', 6), (7, 8, 'C#5', 4), (7, 12, 'D5', 4),
    ]
    for bar, s, n, dur in lead:
        b.add_lead(bar, s, dur, n, amp=0.42)
    b.export("assets/music/neon_metro.ogg")

def build_marble_ruins_theme():
    """Zone 3: Marble Ruins - 110 BPM Ancient Mystic minor key in A minor."""
    b = RetroTrackBuilder(bpm=110, num_bars=8)
    for bar in range(8):
        b.add_kick(bar, 0); b.add_kick(bar, 2)
        b.add_snare(bar, 1); b.add_snare(bar, 3)
        for s in range(0, 16, 2):
            b.add_hihat(bar, s)
    bass = ['A2', 'E2', 'F2', 'D2', 'A2', 'C3', 'D3', 'E2']
    for bar in range(8):
        b.add_fm_bass(bar, 0, 4, bass[bar], amp=0.48)
        b.add_fm_bass(bar, 6, 4, bass[bar], amp=0.44)
        b.add_fm_bass(bar, 12, 4, bass[bar], amp=0.48)
    lead = [
        (0, 0, 'A4', 4), (0, 4, 'C5', 4), (0, 8, 'E5', 6), (0, 14, 'D5', 2),
        (1, 0, 'B4', 8), (1, 8, 'G4', 4), (1, 12, 'A4', 4),
        (2, 0, 'F4', 4), (2, 4, 'A4', 4), (2, 8, 'D5', 6), (2, 14, 'E5', 2),
        (3, 0, 'F5', 6), (3, 6, 'E5', 2), (3, 8, 'D5', 4), (3, 12, 'B4', 4),
        (4, 0, 'A4', 4), (4, 4, 'E5', 4), (4, 8, 'A5', 6), (4, 14, 'G5', 2),
        (5, 0, 'F5', 4), (5, 4, 'E5', 4), (5, 8, 'D5', 6), (5, 14, 'C5', 2),
        (6, 0, 'D5', 4), (6, 4, 'F5', 4), (6, 8, 'A5', 4), (6, 12, 'B5', 4),
        (7, 0, 'C6', 6), (7, 6, 'B5', 2), (7, 8, 'G#5', 4), (7, 12, 'A5', 4),
    ]
    for bar, s, n, dur in lead:
        b.add_lead(bar, s, dur, n, amp=0.40)
    b.export("assets/music/marble_ruins.ogg")

def build_hydro_cavern_theme():
    """Zone 4: Hydro Cavern - 122 BPM Aquatic crystal cave in Bb major / G minor."""
    b = RetroTrackBuilder(bpm=122, num_bars=8)
    for bar in range(8):
        b.add_kick(bar, 0); b.add_kick(bar, 2)
        b.add_snare(bar, 1); b.add_snare(bar, 3)
        for s in range(16):
            b.add_hihat(bar, s, open_hat=(s == 10))
    arps = [
        ['G4', 'Bb4', 'D5', 'G5'], ['F4', 'A4', 'C5', 'F5'],
        ['Eb4', 'G4', 'Bb4', 'Eb5'], ['D4', 'F#4', 'A4', 'D5'],
        ['G4', 'Bb4', 'D5', 'G5'], ['C4', 'Eb4', 'G4', 'C5'],
        ['Eb4', 'G4', 'Bb4', 'Eb5'], ['D4', 'F4', 'A4', 'D5']
    ]
    for bar, chord in enumerate(arps):
        for s in range(16):
            b.add_arp(bar, s, 1, chord[s % 4], amp=0.25)
    lead = [
        (0, 0, 'D5', 4), (0, 4, 'G5', 4), (0, 8, 'Bb5', 6), (1, 0, 'A5', 4), (1, 6, 'F5', 6),
        (2, 0, 'G5', 4), (2, 4, 'Eb5', 4), (2, 8, 'Bb5', 6), (3, 0, 'A5', 8), (3, 10, 'F#5', 4),
        (4, 0, 'G5', 6), (4, 8, 'D6', 6), (5, 0, 'C6', 4), (5, 6, 'Eb5', 6),
        (6, 0, 'G5', 4), (6, 6, 'Bb5', 4), (6, 12, 'D6', 4), (7, 0, 'C6', 4), (7, 6, 'A5', 4), (7, 12, 'G5', 4),
    ]
    for bar, s, n, dur in lead:
        b.add_lead(bar, s, dur, n, amp=0.40)
    b.export("assets/music/hydro_cavern.ogg")

def build_casino_carnival_theme():
    """Zone 5: Casino Carnival - 155 BPM High-energy syncopated jazz swing in F major."""
    b = RetroTrackBuilder(bpm=155, num_bars=8)
    for bar in range(8):
        b.add_kick(bar, 0); b.add_kick(bar, 2)
        b.add_snare(bar, 1); b.add_snare(bar, 3)
        for s in (0, 3, 6, 8, 11, 14): # Swing hi-hat
            b.add_hihat(bar, s)
    # Walking bass
    walking_notes = [
        ['F2', 'A2', 'C3', 'D3'], ['Eb3', 'D3', 'C3', 'A2'],
        ['Bb2', 'D3', 'F3', 'G3'], ['Ab3', 'G3', 'F3', 'D3'],
        ['F2', 'A2', 'C3', 'Eb3'], ['D3', 'F3', 'G3', 'Bb3'],
        ['C3', 'E3', 'G3', 'Bb3'], ['C3', 'D3', 'Eb3', 'E3']
    ]
    for bar, chord in enumerate(walking_notes):
        for beat, note in enumerate(chord):
            b.add_fm_bass(bar, beat * 4, 3, note, amp=0.55)
    lead = [
        (0, 0, 'C5', 3), (0, 3, 'F5', 3), (0, 6, 'A5', 3), (0, 9, 'C6', 4),
        (1, 0, 'D6', 3), (1, 3, 'C6', 3), (1, 6, 'A5', 4), (1, 12, 'F5', 4),
        (2, 0, 'G5', 3), (2, 3, 'Bb5', 3), (2, 6, 'D6', 4), (2, 12, 'F6', 4),
        (3, 0, 'D6', 6), (3, 8, 'C6', 4), (3, 12, 'A5', 4),
        (4, 0, 'C5', 3), (4, 3, 'F5', 3), (4, 6, 'A5', 4), (4, 12, 'C6', 4),
        (5, 0, 'Eb6', 4), (5, 6, 'D6', 3), (5, 9, 'C6', 3), (5, 12, 'A5', 4),
        (6, 0, 'Bb5', 3), (6, 3, 'C6', 3), (6, 6, 'D6', 4), (6, 12, 'E6', 4),
        (7, 0, 'F6', 8), (7, 10, 'E6', 2), (7, 12, 'F6', 4),
    ]
    for bar, s, n, dur in lead:
        b.add_lead(bar, s, dur, n, amp=0.45)
    b.export("assets/music/casino_carnival.ogg")

def build_sky_sanctuary_theme():
    """Zone 6: Sky Sanctuary - 138 BPM Celestial ethereal chords in E major."""
    b = RetroTrackBuilder(bpm=138, num_bars=8)
    for bar in range(8):
        b.add_kick(bar, 0); b.add_kick(bar, 2)
        b.add_snare(bar, 1); b.add_snare(bar, 3)
        for s in range(16):
            b.add_hihat(bar, s)
    bass = ['E2', 'B2', 'C#3', 'A2', 'E2', 'G#2', 'A2', 'B2']
    for bar in range(8):
        b.add_fm_bass(bar, 0, 8, bass[bar], amp=0.50)
        b.add_fm_bass(bar, 8, 8, bass[bar], amp=0.45)
    lead = [
        (0, 0, 'E5', 4), (0, 4, 'G#5', 4), (0, 8, 'B5', 6), (1, 0, 'G#5', 6), (1, 8, 'F#5', 6),
        (2, 0, 'C#6', 6), (2, 8, 'B5', 6), (3, 0, 'A5', 8), (3, 10, 'F#5', 4),
        (4, 0, 'G#5', 4), (4, 4, 'B5', 4), (4, 8, 'E6', 6), (5, 0, 'D#6', 6), (5, 8, 'B5', 6),
        (6, 0, 'C#6', 4), (6, 6, 'D#6', 4), (6, 12, 'E6', 4), (7, 0, 'B5', 8), (7, 10, 'G#5', 4),
    ]
    for bar, s, n, dur in lead:
        b.add_lead(bar, s, dur, n, amp=0.42)
    b.export("assets/music/sky_sanctuary.ogg")

def build_magma_foundry_theme():
    """Zone 7: Magma Foundry - 146 BPM Industrial metallic driving rock in C minor."""
    b = RetroTrackBuilder(bpm=146, num_bars=8)
    for bar in range(8):
        b.add_kick(bar, 0); b.add_kick(bar, 1.5); b.add_kick(bar, 2)
        b.add_snare(bar, 1); b.add_snare(bar, 3)
        for s in range(16):
            b.add_hihat(bar, s, open_hat=(s in (4, 12)))
    # Heavy driving metal riff
    for bar in range(8):
        root = 'C2' if bar < 6 else 'G2'
        for s in (0, 2, 4, 6, 8, 10, 12, 14):
            b.add_fm_bass(bar, s, 1.5, root, amp=0.60)
    lead = [
        (0, 0, 'C5', 3), (0, 3, 'Eb5', 3), (0, 6, 'F5', 2), (0, 8, 'F#5', 4), (0, 12, 'F5', 4),
        (1, 0, 'Eb5', 4), (1, 6, 'C5', 6), (2, 0, 'C5', 3), (2, 3, 'Eb5', 3), (2, 6, 'F#5', 4),
        (3, 0, 'G5', 8), (3, 10, 'F5', 4),
        (4, 0, 'C6', 4), (4, 4, 'Bb5', 4), (4, 8, 'G5', 4), (4, 12, 'F#5', 4),
        (5, 0, 'F5', 4), (5, 6, 'Eb5', 4), (5, 12, 'C5', 4),
        (6, 0, 'D5', 4), (6, 4, 'F5', 4), (6, 8, 'Ab5', 4), (6, 12, 'G5', 4),
        (7, 0, 'C5', 8), (7, 10, 'G4', 4), (7, 12, 'C5', 4),
    ]
    for bar, s, n, dur in lead:
        b.add_lead(bar, s, dur, n, amp=0.45)
    b.export("assets/music/magma_foundry.ogg")

def build_cyber_fortress_theme():
    """Zone 8: Cyber Fortress - 162 BPM Driving techno boss base in G minor."""
    b = RetroTrackBuilder(bpm=162, num_bars=8)
    for bar in range(8):
        b.add_kick(bar, 0); b.add_kick(bar, 1); b.add_kick(bar, 2); b.add_kick(bar, 3) # 4-on-the-floor
        b.add_snare(bar, 1); b.add_snare(bar, 3)
        for s in (2, 6, 10, 14):
            b.add_hihat(bar, s, open_hat=True)
    # 16th rolling bass
    for bar in range(8):
        r = 'G2' if bar < 4 else ('Eb2' if bar < 6 else 'F2')
        for s in range(16):
            b.add_fm_bass(bar, s, 1, r, amp=0.55)
    lead = [
        (0, 0, 'G5', 3), (0, 3, 'Bb5', 3), (0, 6, 'D6', 4), (0, 12, 'C6', 4),
        (1, 0, 'Bb5', 4), (1, 4, 'A5', 4), (1, 8, 'G5', 6), (1, 14, 'D5', 2),
        (2, 0, 'G5', 3), (2, 3, 'Bb5', 3), (2, 6, 'D6', 4), (2, 12, 'F6', 4),
        (3, 0, 'Eb6', 6), (3, 8, 'D6', 6),
        (4, 0, 'G6', 4), (4, 4, 'F6', 4), (4, 8, 'Eb6', 4), (4, 12, 'D6', 4),
        (5, 0, 'C6', 4), (5, 4, 'Bb5', 4), (5, 8, 'A5', 6), (5, 14, 'Bb5', 2),
        (6, 0, 'C6', 4), (6, 4, 'D6', 4), (6, 8, 'Eb6', 4), (6, 12, 'F6', 4),
        (7, 0, 'G6', 8), (7, 10, 'F#6', 2), (7, 12, 'G6', 4),
    ]
    for bar, s, n, dur in lead:
        b.add_lead(bar, s, dur, n, amp=0.48)
    b.export("assets/music/cyber_fortress.ogg")

def build_act_clear_fanfare():
    """Act Clear Victory Fanfare - Triumphant Mega Drive fanfare."""
    b = RetroTrackBuilder(bpm=140, num_bars=4)
    # Drum rolls
    for s in range(16):
        b.add_snare(0, s / 4.0)
    b.add_kick(1, 0); b.add_kick(1, 2); b.add_snare(1, 1); b.add_snare(1, 3)
    b.add_kick(2, 0); b.add_kick(2, 2); b.add_snare(2, 1); b.add_snare(2, 3)
    b.add_kick(3, 0); b.add_snare(3, 0)
    # Fanfare melody: C5 -> E5 -> G5 -> C6 -> G5 -> C6!
    melody = [
        (1, 0, 'C5', 2), (1, 2, 'E5', 2), (1, 4, 'G5', 2), (1, 6, 'C6', 4), (1, 10, 'G5', 2), (1, 12, 'C6', 4),
        (2, 0, 'D6', 2), (2, 2, 'C6', 2), (2, 4, 'B5', 2), (2, 6, 'C6', 4), (2, 10, 'D6', 2), (2, 12, 'E6', 4),
        (3, 0, 'C6', 12)
    ]
    for bar, s, n, dur in melody:
        b.add_lead(bar, s, dur, n, amp=0.55)
        # Harmonize with a 3rd below
        freq_harm = note_to_freq(n) * 0.7937
        b.add_arp(bar, s, dur, n, amp=0.30)
    b.export("assets/music/act_clear.ogg")

def main():
    print("=== SYNTHESIZING EXPANDED COMMERCIAL SOUNDTRACK & SFX ===")
    os.makedirs("assets/music", exist_ok=True)
    os.makedirs("assets/sfx", exist_ok=True)

    print("\n[SFX] Generating Spring SFX...")
    generate_spring_sfx()

    print("[SFX] Generating Checkpoint Starpost SFX...")
    generate_checkpoint_sfx()

    print("[SFX] Generating Spike Crunch SFX...")
    generate_spike_sfx()

    print("\n[BGM 1/8] Green Coast Theme...")
    # Green Coast uses stage_theme.ogg
    if os.path.exists("assets/music/stage_theme.ogg"):
        subprocess.run(["cp", "assets/music/stage_theme.ogg", "assets/music/green_coast.ogg"])
        print("  [OGG] Copied stage_theme.ogg to assets/music/green_coast.ogg")

    print("[BGM 2/8] Neon Metro Theme...")
    build_neon_metro_theme()

    print("[BGM 3/8] Marble Ruins Theme...")
    build_marble_ruins_theme()

    print("[BGM 4/8] Hydro Cavern Theme...")
    build_hydro_cavern_theme()

    print("[BGM 5/8] Casino Carnival Theme...")
    build_casino_carnival_theme()

    print("[BGM 6/8] Sky Sanctuary Theme...")
    build_sky_sanctuary_theme()

    print("[BGM 7/8] Magma Foundry Theme...")
    build_magma_foundry_theme()

    print("[BGM 8/8] Cyber Fortress Theme...")
    build_cyber_fortress_theme()

    print("\n[FANFARE] Act Clear Victory Fanfare...")
    build_act_clear_fanfare()

    print("\n=== ALL SOUNDTRACK & SFX GENERATED SUCCESSFULLY ===")

if __name__ == "__main__":
    main()
