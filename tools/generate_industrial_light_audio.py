#!/usr/bin/env python3
"""
tools/generate_industrial_light_audio.py
Synthesizes Sonic Mania-inspired electro-funk music & photonic SFX for
Zone 1: Industrial Light Zone.

Outputs:
- assets/sfx/dropdash_charge.wav
- assets/sfx/dropdash_release.wav
- assets/sfx/holo_toggle.wav
- assets/sfx/uv_boost.wav
- assets/music/industrial_light.ogg (132 BPM, 16-bar Tee Lopes style electro-funk loop)
- assets/music/mania_title.ogg      (136 BPM, 8-bar upbeat Sonic Mania title loop)
"""

import math
import os
import random
import struct
import subprocess
import tempfile
import wave

SAMPLE_RATE = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def note_to_freq(note_name):
    notes = {
        "C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3,
        "E": 4, "F": 5, "F#": 6, "Gb": 6, "G": 7, "G#": 8,
        "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11,
    }
    letter = note_name[0]
    idx = 1
    acc = ""
    if len(note_name) > 1 and note_name[1] in ("#", "b"):
        acc = note_name[1]
        idx = 2
    octave = int(note_name[idx:])
    semitone = notes[letter + acc] + (octave + 1) * 12
    return 440.0 * (2.0 ** ((semitone - 69) / 12.0))


def save_wav(path, samples):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    ints = [int(clamp(s, -0.999, 0.999) * 32767.0) for s in samples]
    raw = struct.pack(f"<{len(ints)}h", *ints)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(raw)
    print(f"  [WAV] {path} ({len(samples)/SAMPLE_RATE:.2f}s)")


def convert_to_ogg(wav_path, ogg_path):
    os.makedirs(os.path.dirname(ogg_path), exist_ok=True)
    cmd = ["ffmpeg", "-y", "-i", wav_path, "-c:a", "libvorbis", "-q:a", "5", ogg_path]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg failed: {res.stderr.decode('utf-8', errors='ignore')}")
    print(f"  [OGG] {ogg_path} ({os.path.getsize(ogg_path)} bytes)")


def generate_dropdash_charge_sfx():
    duration = 0.34
    n = int(SAMPLE_RATE * duration)
    samples = [0.0] * n
    ph_c, ph_m = 0.0, 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        p = t / duration
        freq = 280.0 * ((1150.0 / 280.0) ** (p ** 0.78))
        ph_c += 2.0 * math.pi * freq / SAMPLE_RATE
        ph_m += 2.0 * math.pi * (freq * 2.5) / SAMPLE_RATE
        fm = math.sin(ph_c + (2.2 - p) * math.sin(ph_m))
        pulse = 1.0 if math.sin(ph_c * 2.0) >= 0 else -1.0
        env = min(1.0, t / 0.015) * (1.0 - 0.3 * p)
        samples[i] = clamp((0.7 * fm + 0.3 * pulse) * env * 0.78, -0.95, 0.95)
    save_wav(os.path.join(ROOT, "assets/sfx/dropdash_charge.wav"), samples)


def generate_dropdash_release_sfx():
    duration = 0.38
    n = int(SAMPLE_RATE * duration)
    samples = [0.0] * n
    rng = random.Random(2017)
    lp = 0.0
    ph = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        p = t / duration
        noise = rng.random() * 2.0 - 1.0
        cutoff = 0.55 * math.sin(p * math.pi) + 0.06
        lp += cutoff * (noise - lp)
        f = 420.0 * (0.18 ** p)
        ph += 2.0 * math.pi * f / SAMPLE_RATE
        sub = math.sin(ph) + 0.35 * math.sin(ph * 2.0)
        val = lp * 0.60 * math.exp(-p * 2.4) + sub * 0.65 * math.exp(-p * 5.0)
        samples[i] = clamp(val, -0.96, 0.96)
    save_wav(os.path.join(ROOT, "assets/sfx/dropdash_release.wav"), samples)


def generate_holo_toggle_sfx():
    duration = 0.28
    n = int(SAMPLE_RATE * duration)
    samples = [0.0] * n
    f1, f2 = note_to_freq("E6"), note_to_freq("B6")
    ph1, ph2 = 0.0, 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        p = t / duration
        ph1 += 2.0 * math.pi * f1 / SAMPLE_RATE
        ph2 += 2.0 * math.pi * f2 / SAMPLE_RATE
        chime1 = math.sin(ph1 + 0.9 * math.exp(-p * 9.0) * math.sin(ph1 * 3.0))
        chime2 = math.sin(ph2 + 0.9 * math.exp(-p * 8.0) * math.sin(ph2 * 2.0)) if t > 0.05 else 0.0
        env = math.exp(-p * 7.5)
        samples[i] = clamp((0.55 * chime1 + 0.55 * chime2) * env * 0.65, -0.95, 0.95)
    save_wav(os.path.join(ROOT, "assets/sfx/holo_toggle.wav"), samples)


def generate_uv_boost_sfx():
    duration = 0.42
    n = int(SAMPLE_RATE * duration)
    samples = [0.0] * n
    ph1, ph2 = 0.0, 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        p = t / duration
        f = 320.0 * ((1480.0 / 320.0) ** (p ** 0.65))
        ph1 += 2.0 * math.pi * f / SAMPLE_RATE
        ph2 += 2.0 * math.pi * (f * 1.498) / SAMPLE_RATE
        shimmer = 0.55 * math.sin(ph1) + 0.30 * math.sin(ph2) + 0.15 * (1.0 if math.sin(ph1 * 2.0) > 0 else -1.0)
        env = min(1.0, t / 0.01) * math.exp(-p * 3.2)
        samples[i] = clamp(shimmer * env * 0.78, -0.95, 0.95)
    save_wav(os.path.join(ROOT, "assets/sfx/uv_boost.wav"), samples)


class ManiaSynthBuilder:
    def __init__(self, bpm, num_bars, beats_per_bar=4):
        self.bpm = bpm
        self.num_bars = num_bars
        self.beats_per_bar = beats_per_bar
        self.sec_per_beat = 60.0 / bpm
        self.spb = int(self.sec_per_beat * SAMPLE_RATE)
        self.sp16 = self.spb // 4
        self.num_samples = num_bars * beats_per_bar * self.spb
        self.buf = [0.0] * self.num_samples
        self.rng = random.Random(1994)

    def add_kick(self, bar, step_16th, amp=0.80):
        start = bar * 16 * self.sp16 + int(step_16th * self.sp16)
        dur = int(0.11 * SAMPLE_RATE)
        ph = 0.0
        for i in range(dur):
            idx = start + i
            if idx >= self.num_samples:
                break
            t = i / SAMPLE_RATE
            f = 165.0 * (0.20 ** (t / 0.11))
            ph += 2.0 * math.pi * f / SAMPLE_RATE
            env = (1.0 - t / 0.11) ** 2.2
            self.buf[idx] += clamp(math.sin(ph) * 1.35, -1.0, 1.0) * env * amp

    def add_snare(self, bar, step_16th, amp=0.62):
        start = bar * 16 * self.sp16 + int(step_16th * self.sp16)
        dur = int(0.15 * SAMPLE_RATE)
        ph, lp = 0.0, 0.0
        for i in range(dur):
            idx = start + i
            if idx >= self.num_samples:
                break
            t = i / SAMPLE_RATE
            p = t / 0.15
            f = 215.0 * (0.42 ** p)
            ph += 2.0 * math.pi * f / SAMPLE_RATE
            body = math.sin(ph) * math.exp(-p * 11.0) * 0.42
            noise = self.rng.random() * 2.0 - 1.0
            lp += 0.60 * (noise - lp)
            self.buf[idx] += (body + lp * 0.72 * math.exp(-p * 8.5)) * amp

    def add_hihat(self, bar, step_16th, open_hat=False, amp=0.22):
        start = bar * 16 * self.sp16 + int(step_16th * self.sp16)
        dsec = 0.14 if open_hat else 0.036
        dur = int(dsec * SAMPLE_RATE)
        hp_prev = 0.0
        for i in range(dur):
            idx = start + i
            if idx >= self.num_samples:
                break
            p = (i / SAMPLE_RATE) / dsec
            noise = self.rng.random() * 2.0 - 1.0
            hp = noise - hp_prev
            hp_prev = noise * 0.85
            env = math.exp(-p * (8.0 if open_hat else 24.0))
            self.buf[idx] += hp * env * amp

    def add_slap_bass(self, bar, step_16th, dur_16ths, note, amp=0.48):
        start = bar * 16 * self.sp16 + step_16th * self.sp16
        dur = int(dur_16ths * self.sp16)
        f = note_to_freq(note)
        pc, pm = 0.0, 0.0
        for i in range(dur):
            idx = start + i
            if idx >= self.num_samples:
                break
            t = i / SAMPLE_RATE
            p = i / float(max(1, dur))
            mod = 3.6 * math.exp(-t * 25.0) + 0.45
            pm += 2.0 * math.pi * (f * 2.0) / SAMPLE_RATE
            pc += 2.0 * math.pi * f / SAMPLE_RATE
            val = math.sin(pc + mod * math.sin(pm))
            env = (1.0 - 0.35 * p) * math.exp(-t * 2.8)
            self.buf[idx] += val * env * amp

    def add_fm_brass(self, bar, step_16th, dur_16ths, notes, amp=0.14):
        start = bar * 16 * self.sp16 + step_16th * self.sp16
        dur = int(dur_16ths * self.sp16)
        freqs = [note_to_freq(n) for n in notes]
        phs = [0.0] * len(freqs)
        for i in range(dur):
            idx = start + i
            if idx >= self.num_samples:
                break
            t = i / SAMPLE_RATE
            p = i / float(max(1, dur))
            env = min(1.0, t / 0.015) * (1.0 - 0.55 * p)
            mod_idx = 1.6 * min(1.0, t / 0.04) * math.exp(-t * 3.0) + 0.4
            s = 0.0
            for k, f in enumerate(freqs):
                phs[k] += 2.0 * math.pi * f / SAMPLE_RATE
                s += math.sin(phs[k] + mod_idx * math.sin(phs[k] * 2.0))
            self.buf[idx] += (s / max(1, len(freqs))) * env * amp

    def add_uv_arp(self, bar, step_16th, note, amp=0.16):
        start = bar * 16 * self.sp16 + step_16th * self.sp16
        dur = self.sp16
        f = note_to_freq(note)
        ph = 0.0
        for i in range(dur):
            idx = start + i
            if idx >= self.num_samples:
                break
            p = i / float(max(1, dur))
            ph += 2.0 * math.pi * f / SAMPLE_RATE
            val = 0.6 * math.sin(ph) + 0.25 * math.sin(ph * 2.0) + 0.15 * (1.0 if math.sin(ph) >= 0 else -1.0)
            self.buf[idx] += val * math.exp(-p * 3.8) * amp

    def add_mania_lead(self, bar, step_16th, dur_16ths, note, amp=0.34):
        start = bar * 16 * self.sp16 + step_16th * self.sp16
        dur = int(dur_16ths * self.sp16)
        base = note_to_freq(note)
        p1, p2 = 0.0, 0.0
        for i in range(dur):
            idx = start + i
            if idx >= self.num_samples:
                break
            t = i / SAMPLE_RATE
            prog = i / float(max(1, dur))
            vib = 1.0 + (0.014 * math.sin(2.0 * math.pi * 6.0 * t) if t > 0.06 else 0.0)
            f = base * vib
            p1 += 2.0 * math.pi * f / SAMPLE_RATE
            p2 += 2.0 * math.pi * (f * 1.005) / SAMPLE_RATE
            s1 = math.sin(p1)
            sq = 1.0 if s1 >= 0 else -1.0
            saw = ((p2 % (2.0 * math.pi)) / math.pi) - 1.0
            val = 0.45 * s1 + 0.30 * sq + 0.25 * saw
            env = (t / 0.01) if t < 0.01 else (1.0 - (prog ** 1.7) * 0.45)
            self.buf[idx] += val * env * amp

    def export(self, ogg_path):
        # Crossfade loop endpoints smoothly and soft-normalize
        fade = 512
        for i in range(fade):
            w = i / float(fade)
            tail = self.num_samples - fade + i
            blended = self.buf[i] * w + self.buf[tail] * (1.0 - w)
            self.buf[i] = blended
            self.buf[tail] = blended
        peak = max(max(abs(s) for s in self.buf), 0.001)
        gain = 0.88 / peak if peak > 0.88 else 1.0
        norm = [clamp(s * gain, -0.98, 0.98) for s in self.buf]

        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            tmp_wav = tmp.name
        save_wav(tmp_wav, norm)
        convert_to_ogg(tmp_wav, ogg_path)
        os.remove(tmp_wav)


def build_industrial_light_theme():
    """
    Industrial Light Zone Act 1 - 132 BPM 16-bar Tee Lopes style electro-funk loop in F# minor / A major.
    """
    b = ManiaSynthBuilder(bpm=132, num_bars=16)

    # 1. Syncopated Electro-Funk Drums
    for bar in range(16):
        b.add_kick(bar, 0); b.add_kick(bar, 6); b.add_kick(bar, 8)
        if bar % 2 == 1:
            b.add_kick(bar, 11); b.add_kick(bar, 14)
        b.add_snare(bar, 4); b.add_snare(bar, 12)
        if bar % 4 == 3:
            b.add_snare(bar, 14, amp=0.45); b.add_snare(bar, 15, amp=0.55)
        for s in range(16):
            b.add_hihat(bar, s, open_hat=(s in (2, 10)), amp=(0.26 if s % 2 == 0 else 0.16))

    # 2. Slap FM Bassline (F#m7 -> Dmaj7 -> E6 -> C#m7 -> Bm7 -> Dmaj7 -> E -> C#7)
    prog_roots = [
        ("F#2", "F#3"), ("D2", "D3"), ("E2", "E3"), ("C#2", "C#3"),
        ("F#2", "F#3"), ("D2", "D3"), ("E2", "E3"), ("C#2", "G#2"),
        ("B1",  "B2"),  ("C#2", "C#3"), ("D2", "D3"), ("E2", "E3"),
        ("B1",  "B2"),  ("D2", "D3"), ("E2", "E3"), ("C#2", "C#3"),
    ]
    slap_pattern = [(0, 2, 0), (3, 1, 1), (4, 2, 0), (6, 2, 1), (8, 2, 0), (10, 2, 1), (12, 2, 0), (14, 2, 1)]
    for bar, pair in enumerate(prog_roots):
        for s, dur, oct_idx in slap_pattern:
            b.add_slap_bass(bar, s, dur, pair[oct_idx], amp=0.52)

    # 3. Shimmering UV Hologram Arps & Funk Brass Stabs
    chords = [
        ["F#4", "A4", "C#5", "E5"], ["D4", "F#4", "A4", "C#5"],
        ["E4", "G#4", "B4", "C#5"], ["C#4", "E4", "G#4", "B4"],
        ["F#4", "A4", "C#5", "E5"], ["D4", "F#4", "A4", "C#5"],
        ["E4", "G#4", "B4", "D5"],  ["C#4", "F4", "G#4", "B4"],
        ["B3", "D4", "F#4", "A4"],  ["C#4", "E4", "G#4", "B4"],
        ["D4", "F#4", "A4", "C#5"], ["E4", "G#4", "B4", "E5"],
        ["B3", "D4", "F#4", "A4"],  ["D4", "F#4", "A4", "C#5"],
        ["E4", "G#4", "B4", "E5"],  ["C#4", "F4", "G#4", "C#5"],
    ]
    for bar, ch in enumerate(chords):
        for s in range(16):
            b.add_uv_arp(bar, s, ch[s % 4], amp=0.17)
        b.add_fm_brass(bar, 0, 4, ch, amp=0.18)
        b.add_fm_brass(bar, 6, 3, ch, amp=0.15)
        b.add_fm_brass(bar, 10, 4, ch, amp=0.16)

    # 4. Catchy Sonic Mania Synth Lead (Section A + Section B Hook)
    lead = [
        # Bars 0-3
        (0, 0, 3, "C#5"), (0, 3, 3, "E5"), (0, 6, 4, "F#5"), (0, 10, 2, "E5"), (0, 12, 4, "C#5"),
        (1, 0, 3, "A5"),  (1, 3, 3, "F#5"), (1, 6, 4, "E5"),  (1, 10, 6, "D5"),
        (2, 0, 3, "E5"),  (2, 3, 3, "G#5"), (2, 6, 4, "B5"),  (2, 10, 2, "A5"), (2, 12, 4, "G#5"),
        (3, 0, 4, "E5"),  (3, 4, 4, "F#5"), (3, 8, 8, "G#5"),
        # Bars 4-7
        (4, 0, 3, "C#6"), (4, 3, 3, "B5"),  (4, 6, 4, "A5"),  (4, 10, 2, "G#5"), (4, 12, 4, "F#5"),
        (5, 0, 3, "A5"),  (5, 3, 3, "G#5"), (5, 6, 4, "F#5"), (5, 10, 6, "E5"),
        (6, 0, 3, "G#5"), (6, 3, 3, "A5"),  (6, 6, 4, "B5"),  (6, 10, 2, "C#6"), (6, 12, 4, "B5"),
        (7, 0, 6, "G#5"), (7, 6, 4, "F5"),  (7, 10, 6, "C#5"),
        # Bars 8-11 (Bridge Lift)
        (8, 0, 4, "D5"),  (8, 4, 4, "F#5"), (8, 8, 4, "A5"),  (8, 12, 4, "B5"),
        (9, 0, 4, "G#5"), (9, 4, 4, "E5"),  (9, 8, 8, "B5"),
        (10, 0, 3, "A5"), (10, 3, 3, "B5"), (10, 6, 4, "C#6"), (10, 10, 6, "A5"),
        (11, 0, 4, "B5"), (11, 4, 4, "C#6"), (11, 8, 8, "E6"),
        # Bars 12-15 (Climax Turnaround)
        (12, 0, 3, "D6"), (12, 3, 3, "C#6"), (12, 6, 4, "B5"), (12, 10, 6, "A5"),
        (13, 0, 4, "F#5"), (13, 4, 4, "A5"), (13, 8, 8, "C#6"),
        (14, 0, 3, "B5"), (14, 3, 3, "C#6"), (14, 6, 4, "E6"), (14, 10, 6, "B5"),
        (15, 0, 4, "G#5"), (15, 4, 4, "F5"), (15, 8, 4, "G#5"), (15, 12, 4, "C#6"),
    ]
    for bar, s, dur, note in lead:
        b.add_mania_lead(bar, s, dur, note, amp=0.35)

    b.export(os.path.join(ROOT, "assets/music/industrial_light.ogg"))


def build_mania_title_theme():
    """Energetic 136 BPM 8-bar Sonic Mania inspired Title Screen loop in C major / A minor."""
    b = ManiaSynthBuilder(bpm=136, num_bars=8)
    for bar in range(8):
        b.add_kick(bar, 0); b.add_kick(bar, 6); b.add_kick(bar, 10)
        b.add_snare(bar, 4); b.add_snare(bar, 12)
        for s in range(16):
            b.add_hihat(bar, s, open_hat=(s == 14), amp=0.22)

    roots = ["C2", "G2", "A2", "F2", "C2", "G2", "F2", "G2"]
    octs  = ["C3", "G3", "A3", "F3", "C3", "G3", "F3", "G3"]
    for bar in range(8):
        for s in (0, 2, 4, 6, 8, 10, 12, 14):
            note = roots[bar] if (s % 4 == 0) else octs[bar]
            b.add_slap_bass(bar, s, 2, note, amp=0.50)

    chords = [
        ["C4", "E4", "G4", "C5"], ["G4", "B4", "D5", "G5"],
        ["A3", "C4", "E4", "A4"], ["F4", "A4", "C5", "F5"],
        ["C4", "E4", "G4", "C5"], ["G4", "B4", "D5", "G5"],
        ["F4", "A4", "C5", "F5"], ["G4", "B4", "D5", "F5"],
    ]
    for bar, ch in enumerate(chords):
        b.add_fm_brass(bar, 0, 4, ch, amp=0.20)
        b.add_fm_brass(bar, 6, 4, ch, amp=0.16)
        for s in range(16):
            b.add_uv_arp(bar, s, ch[s % 4], amp=0.16)

    lead = [
        (0, 0, 3, "G5"), (0, 3, 3, "E5"), (0, 6, 4, "C5"), (0, 10, 2, "D5"), (0, 12, 4, "E5"),
        (1, 0, 4, "D5"), (1, 4, 4, "B4"), (1, 8, 8, "G5"),
        (2, 0, 3, "E5"), (2, 3, 3, "A5"), (2, 6, 4, "C6"), (2, 10, 6, "B5"),
        (3, 0, 4, "A5"), (3, 4, 4, "G5"), (3, 8, 8, "F5"),
        (4, 0, 3, "G5"), (4, 3, 3, "A5"), (4, 6, 4, "C6"), (4, 10, 6, "G5"),
        (5, 0, 4, "B5"), (5, 4, 4, "A5"), (5, 8, 8, "G5"),
        (6, 0, 3, "F5"), (6, 3, 3, "A5"), (6, 6, 4, "C6"), (6, 10, 6, "A5"),
        (7, 0, 4, "G5"), (7, 4, 4, "B5"), (7, 8, 8, "D6"),
    ]
    for bar, s, dur, note in lead:
        b.add_mania_lead(bar, s, dur, note, amp=0.38)

    b.export(os.path.join(ROOT, "assets/music/mania_title.ogg"))


def main():
    print("=== [INDUSTRIAL LIGHT] SYNTHESIZING AUDIO ASSETS ===")
    generate_dropdash_charge_sfx()
    generate_dropdash_release_sfx()
    generate_holo_toggle_sfx()
    generate_uv_boost_sfx()
    build_industrial_light_theme()
    build_mania_title_theme()
    print("=== ALL INDUSTRIAL LIGHT AUDIO ASSETS READY ===")


if __name__ == "__main__":
    main()
