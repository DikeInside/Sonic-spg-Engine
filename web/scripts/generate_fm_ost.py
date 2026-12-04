#!/usr/bin/env python3
"""
Generates 100% original 16-bit Sega Mega Drive (YM2612 FM + PCM Drums) soundtrack
with sample-exact seamless looping (tail wraparound + zero-gap Web Audio playback).
"""
import os
import wave
import numpy as np

SR = 44100
OUT_DIR = "/home/fabri/Documenti/Antigravity/Sonic Clone/assets/music"
os.makedirs(OUT_DIR, exist_ok=True)


def midi_to_hz(note: float) -> float:
    return 440.0 * (2.0 ** ((note - 69.0) / 12.0))


def add_wrapped(buf: np.ndarray, start_idx: int, sig: np.ndarray, loop: bool = True):
    """Adds a stereo signal (N, 2) into buf, wrapping any release tail back to the start for seamless loops!"""
    total = len(buf)
    n = len(sig)
    if loop:
        idx = (start_idx + np.arange(n)) % total
        np.add.at(buf, idx, sig)
    else:
        end = min(total, start_idx + n)
        if start_idx < total:
            buf[start_idx:end] += sig[: end - start_idx]


def ym_slap_bass(note: int, dur: float) -> np.ndarray:
    """Iconic 16-bit Mega Drive YM2612 Slap FM Bass"""
    n = int((dur + 0.08) * SR)
    t = np.arange(n) / SR
    f = midi_to_hz(note)
    # Fast metallic slap modulator + punchy octave modulator
    mod1_env = 5.5 * np.exp(-t * 28.0) + 1.1 * np.exp(-t * 6.0)
    mod2_env = 2.4 * np.exp(-t * 45.0)
    mod = mod1_env * np.sin(2 * np.pi * f * 2.0 * t) + mod2_env * np.sin(2 * np.pi * f * 4.0 * t)
    car = np.sin(2 * np.pi * f * t + mod) + 0.35 * np.sin(2 * np.pi * f * 0.5 * t)
    amp = np.minimum(1.0, t / 0.004) * np.exp(-t * 5.2)
    amp[t > dur] *= np.exp(-(t[t > dur] - dur) * 40.0)
    out = np.tanh(car * 1.3) * amp * 0.44
    return np.column_stack([out, out])


def ym_brass_lead(note: int, dur: float, pan: float = 0.0) -> np.ndarray:
    """Bright detuned 4-Op FM Brass / Synth Lead (Sonic 3 / Mania style)"""
    n = int((dur + 0.14) * SR)
    t = np.arange(n) / SR
    f = midi_to_hz(note)
    vib = 1.0 + 0.005 * np.sin(2 * np.pi * 5.6 * t) * np.minimum(1.0, t / 0.18)
    phase1 = 2 * np.pi * np.cumsum(f * 1.003 * vib) / SR
    phase2 = 2 * np.pi * np.cumsum(f * 0.997 * vib) / SR

    # Swelling brass brightness envelope
    idx_env = (1.6 + 2.6 * np.minimum(1.0, t / 0.035) * np.exp(-t * 2.4))
    op1 = np.sin(phase1 + idx_env * np.sin(phase1 * 2.0) + 0.7 * np.exp(-t * 14.0) * np.sin(phase1 * 3.0))
    op2 = np.sin(phase2 + idx_env * np.sin(phase2 * 2.0))

    amp = np.minimum(1.0, t / 0.012) * (0.72 + 0.28 * np.exp(-t * 4.0))
    amp[t > dur] *= np.exp(-(t[t > dur] - dur) * 24.0)

    left = (op1 * 0.6 + op2 * 0.4) * amp * 0.24 * (1.0 - max(0.0, pan))
    right = (op1 * 0.4 + op2 * 0.6) * amp * 0.24 * (1.0 + min(0.0, pan))
    return np.column_stack([left, right])


def ym_epiano_chord(notes: list[int], dur: float, pan: float = -0.15) -> np.ndarray:
    """Warm 16-bit FM Electric Piano / Organ Chord"""
    n = int((dur + 0.18) * SR)
    t = np.arange(n) / SR
    sig = np.zeros(n)
    for idx, note in enumerate(notes):
        f = midi_to_hz(note)
        # Subtle strum
        mod = (1.8 * np.exp(-t * 9.0) + 0.35) * np.sin(2 * np.pi * f * 3.0 * t)
        car = np.sin(2 * np.pi * f * t + mod)
        sig += car / max(1, len(notes))
    amp = np.minimum(1.0, t / 0.008) * np.exp(-t * 3.2)
    amp[t > dur] *= np.exp(-(t[t > dur] - dur) * 18.0)
    out = sig * amp * 0.26
    return np.column_stack([out * (1.0 - pan * 0.4), out * (1.0 + pan * 0.4)])


def ym_bell_arp(note: int, dur: float, pan: float = 0.25) -> np.ndarray:
    """Sparkling FM Crystal Bell"""
    n = int((dur + 0.22) * SR)
    t = np.arange(n) / SR
    f = midi_to_hz(note)
    mod = 2.8 * np.exp(-t * 11.0) * np.sin(2 * np.pi * f * 3.5 * t)
    car = np.sin(2 * np.pi * f * t + mod)
    amp = np.minimum(1.0, t / 0.003) * np.exp(-t * 8.5)
    out = car * amp * 0.14
    return np.column_stack([out * (1.0 - pan * 0.5), out * (1.0 + pan * 0.5)])


def pcm_kick() -> np.ndarray:
    n = int(0.18 * SR)
    t = np.arange(n) / SR
    freq = 48.0 + 135.0 * np.exp(-t * 34.0)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    body = np.sin(phase) * np.exp(-t * 14.0)
    click = np.sin(2 * np.pi * 1100.0 * t) * np.exp(-t * 140.0) * 0.35
    out = np.tanh((body + click) * 1.5) * 0.48
    return np.column_stack([out, out])


def pcm_snare(rng: np.random.Generator) -> np.ndarray:
    n = int(0.16 * SR)
    t = np.arange(n) / SR
    noise = rng.uniform(-1.0, 1.0, n)
    # 16-bit crunchy sample-and-hold feel
    noise = np.repeat(noise[::2], 2)[:n]
    body = np.sin(2 * np.pi * (185.0 + 80.0 * np.exp(-t * 45.0)) * t) * np.exp(-t * 22.0)
    snare = (noise * np.exp(-t * 18.0) * 0.72 + body * 0.55)
    out = np.tanh(snare * 1.3) * 0.32
    return np.column_stack([out, out])


def pcm_hat(rng: np.random.Generator, open_hat: bool = False) -> np.ndarray:
    dur = 0.16 if open_hat else 0.045
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = rng.uniform(-1.0, 1.0, n)
    # High-pass difference filter for crisp metallic hat
    hp = np.diff(noise, prepend=0.0)
    decay = 14.0 if open_hat else 65.0
    out = hp * np.exp(-t * decay) * (0.14 if open_hat else 0.11)
    return np.column_stack([out * 0.85, out * 1.15])


def pcm_tom(pitch: float) -> np.ndarray:
    n = int(0.16 * SR)
    t = np.arange(n) / SR
    freq = pitch * (0.65 + 0.65 * np.exp(-t * 18.0))
    phase = 2 * np.pi * np.cumsum(freq) / SR
    out = np.sin(phase) * np.exp(-t * 16.0) * 0.36
    return np.column_stack([out, out])


def save_wav(path: str, buf: np.ndarray):
    # Warm Genesis bus compression / soft limiting
    peak = np.max(np.abs(buf))
    if peak > 0.92:
        buf = np.tanh(buf / peak * 1.15) * 0.90
    pcm = np.clip(buf * 32767.0, -32768, 32767).astype(np.int16)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    print(f"Generated {os.path.basename(path)}: {len(buf)/SR:.3f}s ({os.path.getsize(path)//1024} KB)")


def build_emerald_coast_ost():
    """16-bar original upbeat 16-bit FM Sonic 3-style tropical funk-rock stage theme (136 BPM)"""
    bpm = 136.0
    step_sec = 60.0 / bpm / 4.0  # 16th note
    total_steps = 16 * 16        # 16 bars = 256 16th notes
    total_samples = int(round(total_steps * step_sec * SR))
    buf = np.zeros((total_samples, 2), dtype=np.float64)
    rng = np.random.default_rng(1994)

    kick_s = pcm_kick()
    snare_s = pcm_snare(rng)
    hat_c = pcm_hat(rng, False)
    hat_o = pcm_hat(rng, True)

    # Chord progression (16 bars, upbeat F major / D minor Sonic 3 tropical funk)
    # 1 chord per bar (each bar = 16 steps)
    chords = [
        # Section A (bars 0..7): sunny bouncy groove
        [53, 57, 60, 64],  # Fmaj7
        [55, 59, 62, 65],  # G7
        [52, 55, 59, 62],  # Em7
        [57, 60, 64, 67],  # Am7
        [50, 53, 57, 60],  # Dm7
        [55, 59, 62, 65],  # G7
        [53, 57, 60, 64],  # Fmaj7
        [55, 59, 62, 67],  # G9sus
        # Section B (bars 8..15): heroic soaring chorus!
        [46, 50, 53, 57],  # Bbmaj7
        [48, 52, 55, 58],  # C9
        [53, 57, 60, 64],  # Fmaj7
        [50, 53, 57, 60],  # Dm7
        [46, 50, 53, 57],  # Bbmaj7
        [48, 52, 55, 60],  # C6
        [50, 53, 57, 60],  # Dm7
        [55, 59, 62, 65],  # G7 (turnaround!)
    ]
    bass_roots = [41, 43, 40, 45, 38, 43, 41, 43, 34, 36, 41, 38, 34, 36, 38, 43]

    # Drums + Slap Bass + E-Piano Chords across all 16 bars
    for bar in range(16):
        b_step = bar * 16
        root = bass_roots[bar]
        chord = chords[bar]

        # Funky syncopated Genesis slap bass line
        bass_pat = [
            (0, root, 2),
            (3, root, 1),
            (6, root + 12, 2),
            (8, root + 7, 2),
            (10, root + 12, 2),
            (12, root + 10, 2),
            (14, root + 7, 2),
        ]
        for st, note, ln in bass_pat:
            idx = int(round((b_step + st) * step_sec * SR))
            add_wrapped(buf, idx, ym_slap_bass(note, ln * step_sec * 0.9))

        # Syncopated FM E-Piano chord stabs
        for st, ln in [(0, 3), (6, 2), (10, 3), (14, 2)]:
            idx = int(round((b_step + st) * step_sec * SR))
            add_wrapped(buf, idx, ym_epiano_chord(chord, ln * step_sec * 0.95))

        # Sparkling bell arpeggio in Section B
        if bar >= 8:
            for st in range(0, 16, 2):
                note = chord[(st // 2) % len(chord)] + 24
                idx = int(round((b_step + st) * step_sec * SR))
                add_wrapped(buf, idx, ym_bell_arp(note, step_sec * 1.5))

        # 16-bit PCM Drum groove + bar-16 tom fill!
        for st in range(16):
            idx = int(round((b_step + st) * step_sec * SR))
            if bar == 15 and st >= 12:
                tom_pitches = [210.0, 175.0, 145.0, 115.0]
                add_wrapped(buf, idx, pcm_tom(tom_pitches[st - 12]))
                continue
            if st in (0, 6, 10) or (bar % 2 == 1 and st == 14):
                add_wrapped(buf, idx, kick_s)
            if st in (4, 12):
                add_wrapped(buf, idx, snare_s)
            if st % 2 == 0:
                add_wrapped(buf, idx, hat_o if st == 14 else hat_c)

    # Original catchy FM Brass Lead Melody (16 bars: 256 steps)
    # Tuples of (step_16th, midi_note, length_16ths)
    melody = [
        # Bar 0 (Fmaj7)
        (0, 72, 3), (3, 76, 3), (6, 79, 4), (10, 77, 2), (12, 76, 2), (14, 72, 2),
        # Bar 1 (G7)
        (16, 74, 6), (22, 71, 2), (24, 74, 4), (28, 79, 4),
        # Bar 2 (Em7)
        (32, 76, 3), (35, 74, 3), (38, 72, 4), (42, 71, 2), (44, 72, 4),
        # Bar 3 (Am7)
        (48, 76, 4), (52, 79, 4), (56, 81, 4), (60, 79, 4),
        # Bar 4 (Dm7)
        (64, 77, 3), (67, 74, 3), (70, 77, 4), (74, 81, 2), (76, 79, 2), (78, 77, 2),
        # Bar 5 (G7)
        (80, 79, 6), (86, 76, 2), (88, 74, 4), (92, 72, 4),
        # Bar 6 (Fmaj7)
        (96, 72, 3), (99, 76, 3), (102, 77, 4), (106, 76, 2), (108, 74, 4),
        # Bar 7 (G9sus)
        (112, 74, 4), (116, 76, 4), (120, 79, 6), (126, 81, 2),

        # Section B — Soaring Heroic Chorus!
        # Bar 8 (Bbmaj7)
        (128, 82, 4), (132, 81, 2), (134, 77, 4), (138, 74, 2), (140, 77, 4),
        # Bar 9 (C9)
        (144, 79, 4), (148, 81, 2), (150, 79, 4), (154, 76, 2), (156, 72, 4),
        # Bar 10 (Fmaj7)
        (160, 81, 6), (166, 79, 2), (168, 77, 4), (172, 76, 4),
        # Bar 11 (Dm7)
        (176, 74, 6), (182, 72, 2), (184, 74, 4), (188, 77, 4),
        # Bar 12 (Bbmaj7)
        (192, 82, 3), (195, 81, 3), (198, 77, 4), (202, 81, 2), (204, 82, 4),
        # Bar 13 (C6)
        (208, 84, 6), (214, 81, 2), (216, 79, 4), (220, 76, 4),
        # Bar 14 (Dm7)
        (224, 77, 3), (227, 79, 3), (230, 81, 4), (234, 79, 2), (236, 77, 4),
        # Bar 15 (G7 turnaround!)
        (240, 79, 6), (246, 77, 2), (248, 76, 4), (252, 74, 4),
    ]
    for st, note, ln in melody:
        idx = int(round(st * step_sec * SR))
        add_wrapped(buf, idx, ym_brass_lead(note, ln * step_sec * 0.92, pan=0.05))

    save_wav(os.path.join(OUT_DIR, "emerald_coast_fm.wav"), buf)


def build_title_ost():
    """8-bar original 16-bit FM heroic Title Screen theme (128 BPM, seamless loop)"""
    bpm = 128.0
    step_sec = 60.0 / bpm / 4.0
    total_steps = 8 * 16
    total_samples = int(round(total_steps * step_sec * SR))
    buf = np.zeros((total_samples, 2), dtype=np.float64)
    rng = np.random.default_rng(1993)

    kick_s = pcm_kick()
    snare_s = pcm_snare(rng)
    hat_c = pcm_hat(rng, False)

    chords = [
        [48, 52, 55, 60],  # C
        [46, 50, 53, 58],  # Bb
        [45, 48, 53, 57],  # F/A
        [43, 47, 50, 55],  # G
        [48, 52, 55, 60],  # C
        [46, 50, 53, 58],  # Bb
        [41, 45, 48, 53],  # F
        [43, 47, 50, 55],  # G
    ]
    roots = [36, 34, 33, 31, 36, 34, 29, 31]

    for bar in range(8):
        b_step = bar * 16
        r = roots[bar]
        for st in (0, 4, 6, 8, 12, 14):
            idx = int(round((b_step + st) * step_sec * SR))
            add_wrapped(buf, idx, ym_slap_bass(r + (12 if st in (6, 14) else 0), step_sec * 1.8))
        for st in (0, 8):
            idx = int(round((b_step + st) * step_sec * SR))
            add_wrapped(buf, idx, ym_epiano_chord(chords[bar], step_sec * 6.5))
        for st in range(16):
            idx = int(round((b_step + st) * step_sec * SR))
            if st in (0, 8, 10):
                add_wrapped(buf, idx, kick_s)
            if st in (4, 12):
                add_wrapped(buf, idx, snare_s)
            if st % 2 == 0:
                add_wrapped(buf, idx, hat_c)

    lead = [
        (0, 72, 6), (6, 76, 2), (8, 79, 8),
        (16, 77, 6), (22, 74, 2), (24, 77, 8),
        (32, 76, 4), (36, 77, 4), (40, 81, 8),
        (48, 79, 12), (60, 74, 4),
        (64, 72, 6), (70, 76, 2), (72, 79, 4), (76, 84, 4),
        (80, 82, 6), (86, 79, 2), (88, 77, 8),
        (96, 81, 4), (100, 79, 4), (104, 77, 4), (108, 76, 4),
        (112, 74, 8), (120, 79, 8),
    ]
    for st, note, ln in lead:
        idx = int(round(st * step_sec * SR))
        add_wrapped(buf, idx, ym_brass_lead(note, ln * step_sec * 0.92))

    save_wav(os.path.join(OUT_DIR, "title_fm.wav"), buf)


def build_act_clear_jingle():
    """Original celebratory 16-bit FM Act Clear fanfare (~3.4s, non-looping)"""
    bpm = 148.0
    step_sec = 60.0 / bpm / 4.0
    total_samples = int(3.5 * SR)
    buf = np.zeros((total_samples, 2), dtype=np.float64)
    rng = np.random.default_rng(1995)

    kick_s = pcm_kick()
    snare_s = pcm_snare(rng)

    notes = [
        (0, 72, 2), (2, 76, 2), (4, 79, 2), (6, 84, 4),
        (10, 81, 2), (12, 84, 2), (14, 86, 4),
        (18, 84, 10),
    ]
    for st, note, ln in notes:
        idx = int(round(st * step_sec * SR))
        add_wrapped(buf, idx, ym_brass_lead(note, ln * step_sec), loop=False)
        add_wrapped(buf, idx, ym_bell_arp(note + 12, ln * step_sec), loop=False)

    # Triumph chords
    add_wrapped(buf, int(round(6 * step_sec * SR)), ym_epiano_chord([53, 57, 60, 64], 0.4), loop=False)
    add_wrapped(buf, int(round(14 * step_sec * SR)), ym_epiano_chord([55, 59, 62, 67], 0.35), loop=False)
    add_wrapped(buf, int(round(18 * step_sec * SR)), ym_epiano_chord([48, 52, 55, 60, 64], 1.1), loop=False)
    add_wrapped(buf, int(round(18 * step_sec * SR)), ym_slap_bass(36, 1.0), loop=False)

    for st in (0, 6, 14, 18):
        add_wrapped(buf, int(round(st * step_sec * SR)), kick_s, loop=False)
    for st in (4, 12, 16):
        add_wrapped(buf, int(round(st * step_sec * SR)), snare_s, loop=False)

    save_wav(os.path.join(OUT_DIR, "act_clear_fm.wav"), buf)


def build_invincibility_ost():
    """4-bar high-energy 16-bit FM Invincibility loop (156 BPM, seamless)"""
    bpm = 156.0
    step_sec = 60.0 / bpm / 4.0
    total_steps = 4 * 16
    total_samples = int(round(total_steps * step_sec * SR))
    buf = np.zeros((total_samples, 2), dtype=np.float64)
    rng = np.random.default_rng(1996)

    kick_s = pcm_kick()
    snare_s = pcm_snare(rng)
    hat_c = pcm_hat(rng, False)

    chords = [
        [53, 57, 60, 65],  # F
        [55, 59, 62, 67],  # G
        [57, 60, 64, 69],  # Am
        [55, 59, 62, 67],  # G
    ]
    roots = [41, 43, 45, 43]
    for bar in range(4):
        bs = bar * 16
        r = roots[bar]
        for st in range(0, 16, 2):
            idx = int(round((bs + st) * step_sec * SR))
            add_wrapped(buf, idx, ym_slap_bass(r + (12 if st % 4 == 2 else 0), step_sec * 1.6))
            note = chords[bar][(st // 2) % 4] + 12 + (12 if st >= 8 else 0)
            add_wrapped(buf, idx, ym_brass_lead(note, step_sec * 1.4, pan=0.1 if st % 4 == 0 else -0.1))
            add_wrapped(buf, idx, ym_bell_arp(note + 12, step_sec * 1.5))
        for st in range(16):
            idx = int(round((bs + st) * step_sec * SR))
            if st in (0, 4, 8, 12):
                add_wrapped(buf, idx, kick_s)
            if st in (4, 12):
                add_wrapped(buf, idx, snare_s)
            add_wrapped(buf, idx, hat_c)

    save_wav(os.path.join(OUT_DIR, "invincibility_fm.wav"), buf)


def build_extra_life_jingle():
    """Original 16-bit FM 1UP Extra Life celebratory jingle (~2.1s)"""
    bpm = 152.0
    step_sec = 60.0 / bpm / 4.0
    total_samples = int(2.2 * SR)
    buf = np.zeros((total_samples, 2), dtype=np.float64)
    notes = [
        (0, 76, 2), (2, 79, 2), (4, 84, 2), (6, 81, 2), (8, 83, 2), (10, 88, 6),
    ]
    for st, note, ln in notes:
        idx = int(round(st * step_sec * SR))
        add_wrapped(buf, idx, ym_brass_lead(note, ln * step_sec), loop=False)
        add_wrapped(buf, idx, ym_bell_arp(note + 12, ln * step_sec), loop=False)
    add_wrapped(buf, int(round(10 * step_sec * SR)), ym_epiano_chord([48, 52, 55, 60, 64], 0.7), loop=False)
    save_wav(os.path.join(OUT_DIR, "extra_life_fm.wav"), buf)


def build_boss_ost():
    """8-bar intense 152 BPM original 16-bit Mega Drive FM Boss Theme (D minor, seamless loop)"""
    bpm = 152.0
    step_sec = 60.0 / bpm / 4.0
    total_steps = 8 * 16
    total_samples = int(round(total_steps * step_sec * SR))
    buf = np.zeros((total_samples, 2), dtype=np.float64)
    rng = np.random.default_rng(1997)

    kick_s = pcm_kick()
    snare_s = pcm_snare(rng)
    hat_c = pcm_hat(rng, False)
    hat_o = pcm_hat(rng, True)

    roots = [38, 38, 34, 36, 38, 38, 41, 40]  # Dm -> Dm -> Bb -> C -> Dm -> Dm -> F -> E7
    chords = [
        [50, 53, 57, 62],
        [50, 53, 57, 60],
        [46, 50, 53, 58],
        [48, 52, 55, 60],
        [50, 53, 57, 62],
        [50, 53, 57, 60],
        [53, 57, 60, 65],
        [52, 56, 59, 64],
    ]

    for bar in range(8):
        bs = bar * 16
        r = roots[bar]
        # Relentless 16th-note Mega Drive Boss slap bass!
        for st in range(0, 16, 2):
            idx = int(round((bs + st) * step_sec * SR))
            oct_up = 12 if st in (2, 6, 10, 14) else 0
            add_wrapped(buf, idx, ym_slap_bass(r + oct_up, step_sec * 1.5))

        # Aggressive staccato power chord stabs
        for st in (0, 6, 12):
            idx = int(round((bs + st) * step_sec * SR))
            add_wrapped(buf, idx, ym_epiano_chord(chords[bar], step_sec * 2.4))

        # Driving double-kick boss drums + bar 7 fill
        for st in range(16):
            idx = int(round((bs + st) * step_sec * SR))
            if bar == 7 and st >= 12:
                add_wrapped(buf, idx, pcm_tom([220.0, 185.0, 150.0, 115.0][st - 12]))
                continue
            if st in (0, 2, 8, 10, 14):
                add_wrapped(buf, idx, kick_s)
            if st in (4, 12):
                add_wrapped(buf, idx, snare_s)
            add_wrapped(buf, idx, hat_o if st == 14 else hat_c)

    # Fierce heroic minor FM brass melody
    lead = [
        (0, 74, 3), (3, 77, 3), (6, 81, 4), (10, 79, 2), (12, 77, 2), (14, 76, 2),
        (16, 74, 4), (20, 72, 2), (22, 74, 4), (26, 77, 6),
        (32, 70, 3), (35, 74, 3), (38, 77, 4), (42, 74, 2), (44, 70, 4),
        (48, 72, 3), (51, 76, 3), (54, 79, 4), (58, 76, 2), (60, 79, 4),
        (64, 81, 3), (67, 82, 3), (70, 81, 4), (74, 77, 2), (76, 74, 4),
        (80, 77, 4), (84, 79, 4), (88, 81, 4), (92, 84, 4),
        (96, 86, 4), (100, 84, 2), (102, 81, 4), (106, 79, 2), (108, 77, 4),
        (112, 76, 4), (116, 79, 2), (118, 80, 4), (122, 76, 6),
    ]
    for st, note, ln in lead:
        idx = int(round(st * step_sec * SR))
        add_wrapped(buf, idx, ym_brass_lead(note, ln * step_sec * 0.9, pan=0.06))
        add_wrapped(buf, idx, ym_brass_lead(note - 12, ln * step_sec * 0.85, pan=-0.12))

    save_wav(os.path.join(OUT_DIR, "boss_fm.wav"), buf)


def build_emerald_coast_act2_ost():
    """16-bar faster 142 BPM original 16-bit FM Act 2 remix (G major / E minor, seamless loop)"""
    bpm = 142.0
    step_sec = 60.0 / bpm / 4.0
    total_steps = 16 * 16
    total_samples = int(round(total_steps * step_sec * SR))
    buf = np.zeros((total_samples, 2), dtype=np.float64)
    rng = np.random.default_rng(1998)

    kick_s = pcm_kick()
    snare_s = pcm_snare(rng)
    hat_c = pcm_hat(rng, False)
    hat_o = pcm_hat(rng, True)

    chords = [
        [55, 59, 62, 66], [57, 61, 64, 67], [54, 57, 61, 64], [59, 62, 66, 69],
        [52, 55, 59, 62], [57, 61, 64, 67], [55, 59, 62, 66], [57, 61, 64, 69],
        [48, 52, 55, 59], [50, 54, 57, 60], [55, 59, 62, 66], [52, 55, 59, 62],
        [48, 52, 55, 59], [50, 54, 57, 62], [52, 55, 59, 62], [57, 61, 64, 67],
    ]
    roots = [43, 45, 42, 47, 40, 45, 43, 45, 36, 38, 43, 40, 36, 38, 40, 45]

    for bar in range(16):
        bs = bar * 16
        r = roots[bar]
        chord = chords[bar]
        for st, note, ln in [(0, r, 2), (2, r + 12, 1), (4, r, 2), (6, r + 12, 2), (8, r + 7, 2), (10, r + 12, 2), (12, r + 10, 2), (14, r + 7, 2)]:
            add_wrapped(buf, int(round((bs + st) * step_sec * SR)), ym_slap_bass(note, ln * step_sec * 0.85))
        for st, ln in [(0, 2), (4, 2), (10, 3), (14, 2)]:
            add_wrapped(buf, int(round((bs + st) * step_sec * SR)), ym_epiano_chord(chord, ln * step_sec * 0.9))
        for st in range(0, 16, 2):
            note = chord[(st // 2) % 4] + 24
            add_wrapped(buf, int(round((bs + st) * step_sec * SR)), ym_bell_arp(note, step_sec * 1.4))
        for st in range(16):
            idx = int(round((bs + st) * step_sec * SR))
            if bar == 15 and st >= 12:
                add_wrapped(buf, idx, pcm_tom([230.0, 190.0, 155.0, 120.0][st - 12]))
                continue
            if st in (0, 6, 10, 14):
                add_wrapped(buf, idx, kick_s)
            if st in (4, 12):
                add_wrapped(buf, idx, snare_s)
            add_wrapped(buf, idx, hat_o if st == 14 else hat_c)

    melody = [
        (0, 74, 2), (2, 78, 2), (4, 81, 4), (8, 79, 2), (10, 78, 2), (12, 76, 4),
        (16, 76, 3), (19, 78, 3), (22, 81, 4), (26, 83, 6),
        (32, 81, 3), (35, 79, 3), (38, 78, 4), (42, 74, 2), (44, 76, 4),
        (48, 78, 4), (52, 81, 4), (56, 83, 4), (60, 81, 4),
        (64, 79, 3), (67, 76, 3), (70, 79, 4), (74, 83, 2), (76, 81, 4),
        (80, 81, 6), (86, 78, 2), (88, 76, 4), (92, 74, 4),
        (96, 74, 3), (99, 78, 3), (102, 79, 4), (106, 78, 2), (108, 76, 4),
        (112, 76, 4), (116, 78, 4), (120, 81, 6), (126, 83, 2),
        (128, 84, 4), (132, 83, 2), (134, 79, 4), (138, 76, 2), (140, 79, 4),
        (144, 81, 4), (148, 83, 2), (150, 81, 4), (154, 78, 2), (156, 74, 4),
        (160, 83, 6), (166, 81, 2), (168, 79, 4), (172, 78, 4),
        (176, 76, 6), (182, 74, 2), (184, 76, 4), (188, 79, 4),
        (192, 84, 3), (195, 83, 3), (198, 79, 4), (202, 83, 2), (204, 84, 4),
        (208, 86, 6), (214, 83, 2), (216, 81, 4), (220, 78, 4),
        (224, 79, 3), (227, 81, 3), (230, 83, 4), (234, 81, 2), (236, 79, 4),
        (240, 81, 6), (246, 79, 2), (248, 78, 4), (252, 76, 4),
    ]
    for st, note, ln in melody:
        add_wrapped(buf, int(round(st * step_sec * SR)), ym_brass_lead(note, ln * step_sec * 0.9, pan=0.05))

    save_wav(os.path.join(OUT_DIR, "emerald_coast_act2_fm.wav"), buf)


if __name__ == "__main__":
    build_emerald_coast_ost()
    build_emerald_coast_act2_ost()
    build_boss_ost()
    build_title_ost()
    build_act_clear_jingle()
    build_invincibility_ost()
    build_extra_life_jingle()
