#!/usr/bin/env python3
"""
tools/process_tiles.py
Pipeline di elaborazione per texture terreno e sfondi per biomi Green Hill e Neon Metro.

1. Green Hill:
   - assets/raw/green_hill_tiles_raw.jpg -> assets/tiles/green_hill_tiles.png
   - assets/raw/green_hill_bg_raw.jpg    -> assets/backgrounds/green_hill_bg.png
2. Neon Metro:
   - assets/raw/neon_tiles_raw.jpg       -> assets/tiles/neon_tiles.png
   - assets/raw/neon_bg_raw.jpg          -> assets/backgrounds/neon_bg.png
3. Genera src/tile_meta.h con rettangoli UV Raylib per entrambi i tileset.
"""

import os
import sys
import numpy as np
from PIL import Image

def process_green_hill_tileset(raw_path, out_png_path):
    print(f"[1/5] Elaborazione tileset Green Hill: {raw_path}")
    raw_img = Image.open(raw_path).convert('RGB')
    arr = np.array(raw_img)

    cr = arr[:, :, 0].astype(int)
    cg = arr[:, :, 1].astype(int)
    cb = arr[:, :, 2].astype(int)

    is_m1 = (cr > 150) & (cb > 150) & (cg < 190)
    is_m2 = (cr > cg + 8) & (cb > cg + 8)
    is_m3 = (cr > 15) & (cb > 15) & (cg < np.minimum(cr, cb) * 0.75) & (np.abs(cr - cb) < 55)
    is_m4 = (cr > 210) & (cb > 210) & (cg < 210) & (np.abs(cr - cb) < 30)

    is_bg = is_m1 | is_m2 | is_m3 | is_m4

    alpha = np.where(is_bg, 0, 255).astype(np.uint8)
    rgba = np.zeros((arr.shape[0], arr.shape[1], 4), dtype=np.uint8)
    rgba[:, :, :3] = arr
    rgba[:, :, 3] = alpha
    rgba[alpha == 0] = [0, 0, 0, 0]

    sr = rgba[:, :, 0].astype(int)
    sg = rgba[:, :, 1].astype(int)
    sb = rgba[:, :, 2].astype(int)
    sa = rgba[:, :, 3]
    viol = (sa > 0) & (sr > 80) & (sb > 80) & (sr > sg + 15) & (sb > sg + 15)
    assert np.sum(viol) == 0, f"Rilevati {np.sum(viol)} pixel violacei in Green Hill tileset!"

    out_img = Image.fromarray(rgba, mode='RGBA')
    os.makedirs(os.path.dirname(out_png_path), exist_ok=True)
    out_img.save(out_png_path)
    print(f"  Green Hill tileset salvato: {out_png_path} ({out_img.size[0]}x{out_img.size[1]} RGBA)")

def process_neon_tileset(raw_path, out_png_path):
    print(f"[2/5] Elaborazione tileset Neon Metro: {raw_path}")
    raw_img = Image.open(raw_path).convert('RGB')
    arr = np.array(raw_img)

    cr = arr[:, :, 0].astype(int)
    cg = arr[:, :, 1].astype(int)
    cb = arr[:, :, 2].astype(int)

    # Magenta puro #FF00FF dello sfondo e sfumature JPEG ai bordi
    # Senza intaccare i neon viola del tileset (che hanno R < 120 o G più alto)
    is_m1 = (cr > 200) & (cb > 200) & (cg < 65)
    is_m2 = (cr > 150) & (cb > 150) & (cg < 45) & (np.abs(cr - cb) < 35)
    is_m3 = (cr > 120) & (cb > 120) & (cg < 30) & (np.abs(cr - cb) < 25)

    is_bg = is_m1 | is_m2 | is_m3

    alpha = np.where(is_bg, 0, 255).astype(np.uint8)
    rgba = np.zeros((arr.shape[0], arr.shape[1], 4), dtype=np.uint8)
    rgba[:, :, :3] = arr
    rgba[:, :, 3] = alpha
    rgba[alpha == 0] = [0, 0, 0, 0]

    out_img = Image.fromarray(rgba, mode='RGBA')
    os.makedirs(os.path.dirname(out_png_path), exist_ok=True)
    out_img.save(out_png_path)
    print(f"  Neon Metro tileset salvato: {out_png_path} ({out_img.size[0]}x{out_img.size[1]} RGBA)")

def process_background(raw_path, out_png_path, name):
    print(f"Elaborazione sfondo {name}: {raw_path}")
    bg_img = Image.open(raw_path).convert('RGB')
    os.makedirs(os.path.dirname(out_png_path), exist_ok=True)
    bg_img.save(out_png_path)
    print(f"  Sfondo {name} salvato: {out_png_path} ({bg_img.size[0]}x{bg_img.size[1]} RGB)")

def generate_tile_meta(out_header_path):
    print(f"[5/5] Generazione metadati C: {out_header_path}")
    TILE_SIZE = 128.0

    content = f"""/*
 * src/tile_meta.h
 * Generato automaticamente da tools/process_tiles.py
 * Rettangoli UV Raylib per tileset Green Hill Zone e Neon Metro (1024x1024 px, tile 128x128 px).
 */

#ifndef TILE_META_H
#define TILE_META_H

#ifndef HEADLESS_TEST
#include "raylib.h"

#define TILE_NATIVE_SIZE       {TILE_SIZE:.1f}f
#define TILE_WORLD_SIZE        32.0f
#define TILE_SCALE             (TILE_WORLD_SIZE / TILE_NATIVE_SIZE)

// Tile piatti con erba / superficie metallica in cima (Row 1, Col 0..3)
static const Rectangle TILE_GRASS_FLAT[4] = {{
    {{   0.0f, {1 * TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f }},
    {{ 128.0f, {1 * TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f }},
    {{ 256.0f, {1 * TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f }},
    {{ 384.0f, {1 * TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f }}
}};

// Tile di riempimento scacchiera / pannelli metallici scuri (Row 5/6, Col 0..3)
static const Rectangle TILE_DIRT_FILL[4] = {{
    {{   0.0f, {5 * TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f }},
    {{ 128.0f, {5 * TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f }},
    {{ 256.0f, {5 * TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f }},
    {{ 384.0f, {5 * TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f }}
}};

// Tile rampa salita 30°
static const Rectangle TILE_SLOPE_UP = {{ 128.0f, {2 * TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f }};

// Tile rampa discesa 30°
static const Rectangle TILE_SLOPE_DOWN = {{ 640.0f, {2 * TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f }};

// Tile parete verticale (Row 5, Col 7)
static const Rectangle TILE_WALL_VERTICAL = {{ 896.0f, {5 * TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f }};

// Tile arco / curva concava e convessa
static const Rectangle TILE_CURVE_CONVEX  = {{   0.0f, {4 * TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f }};
static const Rectangle TILE_CURVE_CONCAVE = {{ 512.0f, {4 * TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f, {TILE_SIZE:.1f}f }};

#endif // HEADLESS_TEST

#endif // TILE_META_H
"""
    with open(out_header_path, 'w', encoding='utf-8') as f:
        f.write(content)
    print(f"  Metadati C salvati: {out_header_path}")

def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    project_root = os.path.dirname(script_dir)

    gh_tiles_raw = os.path.join(project_root, 'assets', 'raw', 'green_hill_tiles_raw.jpg')
    gh_bg_raw    = os.path.join(project_root, 'assets', 'raw', 'green_hill_bg_raw.jpg')
    neon_tiles_raw = os.path.join(project_root, 'assets', 'raw', 'neon_tiles_raw.jpg')
    neon_bg_raw    = os.path.join(project_root, 'assets', 'raw', 'neon_bg_raw.jpg')

    gh_tiles_out   = os.path.join(project_root, 'assets', 'tiles', 'green_hill_tiles.png')
    gh_bg_out      = os.path.join(project_root, 'assets', 'backgrounds', 'green_hill_bg.png')
    neon_tiles_out = os.path.join(project_root, 'assets', 'tiles', 'neon_tiles.png')
    neon_bg_out    = os.path.join(project_root, 'assets', 'backgrounds', 'neon_bg.png')

    meta_out = os.path.join(project_root, 'src', 'tile_meta.h')

    process_green_hill_tileset(gh_tiles_raw, gh_tiles_out)
    process_neon_tileset(neon_tiles_raw, neon_tiles_out)
    process_background(gh_bg_raw, gh_bg_out, "Green Hill")
    process_background(neon_bg_raw, neon_bg_out, "Neon Metro")
    generate_tile_meta(meta_out)
    print("[OK] Pipeline biomi completata con successo!")

if __name__ == '__main__':
    main()
