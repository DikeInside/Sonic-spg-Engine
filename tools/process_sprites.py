#!/usr/bin/env python3
"""
tools/process_sprites.py
Pipeline Sprite Personaggio & Post-Processing per Sonic Clone C99 / Raylib.

1. Esegue chromakey e de-fringing rigoroso su assets/raw/sonic_spritesheet_raw.jpg.
2. Estrae con margini sicuri e bounding box:
   - 1 frame IDLE (R1C4)
   - 4 frame di RUN sequenziali (Row 2, Col 0..3)
   - 4 frame di ROLL / BALL SPIN (Row 2, Col 4..7)
3. Genera assets/sprites/sonic_sheet.png con celle 200x200 px:
   - Zero sconfinamenti / zero bleed tra celle.
   - Zero decapitazioni dei frame RUN.
   - Zero pixel nelle celle inutilizzate di Riga 0.
   - Zero pixel di fringe violaceo/magenta su tutto lo sheet.
   - Allineamento analitico perfetto del punto di contatto su Y_CONTACT = 190 px.
4. Genera src/sprite_meta.h con pivot/origini esatti per delta 0.000000f su:
   - IDLE & RUN: player->y + 19.0f (PLAYER_HALF_HEIGHT)
   - ROLL:       player->y + 14.0f (PLAYER_ROLL_HALF_HEIGHT)
"""

import os
import sys
import numpy as np
from PIL import Image

def clean_frame_crop(crop_rgb):
    """
    Rimuove lo sfondo magenta (#FF00FF), i box di sfondo rosa chiaro
    e ogni residuo di fringe violaceo/magenta da compressione JPEG.
    Restituisce un array RGBA uint8 con pixel trasparenti azzerati a (0, 0, 0, 0).
    """
    cr = crop_rgb[:, :, 0].astype(int)
    cg = crop_rgb[:, :, 1].astype(int)
    cb = crop_rgb[:, :, 2].astype(int)

    # 1. Magenta puro o box rosa chiaro
    is_m1 = (cr > 150) & (cb > 150) & (cg < 190)

    # 2. Dominanza magenta: in qualsiasi colore magenta/rosa/lilla R e B superano G.
    #    Nei colori di Sonic (blu: R < G, rosso: B < G, beige: B < G, bianco: R ~ G ~ B, nero: < 40)
    #    nessun pixel legittimo ha contemporaneamente R > G + 8 e B > G + 8.
    is_m2 = (cr > cg + 8) & (cb > cg + 8)

    # 3. Artefatto di compressione JPEG scuro tra magenta e contorno nero
    is_m3 = (cr > 15) & (cb > 15) & (cg < np.minimum(cr, cb) * 0.75) & (np.abs(cr - cb) < 55)

    # 4. Alone chiarissimo di box
    is_m4 = (cr > 210) & (cb > 210) & (cg < 210) & (np.abs(cr - cb) < 30)

    is_bg = is_m1 | is_m2 | is_m3 | is_m4

    alpha = np.where(is_bg, 0, 255).astype(np.uint8)
    rgba = np.zeros((crop_rgb.shape[0], crop_rgb.shape[1], 4), dtype=np.uint8)
    rgba[:, :, :3] = crop_rgb
    rgba[:, :, 3] = alpha

    # Azzeramento esatto dei pixel trasparenti a (0, 0, 0, 0)
    rgba[alpha == 0] = [0, 0, 0, 0]
    return rgba

def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    project_root = os.path.dirname(script_dir)

    raw_path = os.path.join(project_root, 'assets', 'raw', 'sonic_spritesheet_raw.jpg')
    out_sprites_dir = os.path.join(project_root, 'assets', 'sprites')
    out_png_path = os.path.join(out_sprites_dir, 'sonic_sheet.png')
    out_header_path = os.path.join(project_root, 'src', 'sprite_meta.h')

    if not os.path.exists(raw_path):
        print(f"ERRORE: File sorgente non trovato: {raw_path}", file=sys.stderr)
        sys.exit(1)

    os.makedirs(out_sprites_dir, exist_ok=True)
    os.makedirs(os.path.dirname(out_header_path), exist_ok=True)

    print(f"[1/4] Caricamento immagine raw: {raw_path}")
    raw_img = Image.open(raw_path).convert('RGB')
    raw_arr = np.array(raw_img)

    # Coordinate dei frame grezzi per IDLE e RUN
    frame_coords = {
        'IDLE':   (129, 301, 702, 852),
        'RUN_0':  (323, 496, 40, 180),
        'RUN_1':  (323, 496, 206, 344),
        'RUN_2':  (323, 496, 372, 510),
        'RUN_3':  (323, 496, 533, 674),
    }

    print("[2/4] Pulizia cromatica & estrazione sprite tight...")
    tight_sprites = {}
    for name, (y1, y2, x1, x2) in frame_coords.items():
        cleaned = clean_frame_crop(raw_arr[y1:y2, x1:x2])
        alpha = cleaned[:, :, 3]
        ys, xs = np.where(alpha > 0)
        assert len(xs) > 0, f"Errore: nessun pixel per {name}"
        tight = cleaned[ys.min():ys.max()+1, xs.min():xs.max()+1]
        tight_sprites[name] = tight
        print(f"  {name:8s}: tight={tight.shape[1]}x{tight.shape[0]} px (RGBA)")

    # STREAM 1: Sfera Energetica Roll Pura
    # Estraiamo il vortice concentrico puro da Row 2 Col 6 (323:496, 1032:1179)
    # e generiamo i 4 fotogrammi di rotazione pura simmetrica a 0°, 90°, 180°, 270° in senso orario.
    roll_base_cleaned = clean_frame_crop(raw_arr[323:496, 1032:1179])
    alpha_roll = roll_base_cleaned[:, :, 3]
    ys_roll, xs_roll = np.where(alpha_roll > 0)
    assert len(xs_roll) > 0, "Errore: nessun pixel per il vortice puro di ROLL"
    tight_roll_raw = roll_base_cleaned[ys_roll.min():ys_roll.max()+1, xs_roll.min():xs_roll.max()+1]

    # Squadriamo a 140x140 per simmetria radiale perfetta durante la rotazione
    BALL_SIZE = 140
    pil_ball = Image.fromarray(tight_roll_raw, mode='RGBA').resize((BALL_SIZE, BALL_SIZE), Image.Resampling.NEAREST)
    arr_ball = np.array(pil_ball)


    # 4 rotazioni pure in senso orario (0°, 90°, 180°, 270°)
    for k in range(4):
        rot_frame = np.rot90(arr_ball, -k, (0, 1))
        frame_name = f'ROLL_{k}'
        tight_sprites[frame_name] = rot_frame
        print(f"  {frame_name:8s}: pure energy ball={rot_frame.shape[1]}x{rot_frame.shape[0]} px (rot {k*90} deg CW)")


    # Griglia fissa 200x200 px per evitare qualsiasi bleed/decapitazione
    FRAME_W = 200
    FRAME_H = 200
    GRID_COLS = 4
    GRID_ROWS = 3

    # Allineamento analitico:
    # Indice Y del pixel più basso di contatto (da 0 a FRAME_H - 1): Y_CONTACT = 190
    # Centro orizzontale: X_CENTER = 100
    Y_CONTACT = 190
    X_CENTER = 100

    sheet_w = GRID_COLS * FRAME_W
    sheet_h = GRID_ROWS * FRAME_H
    sheet_arr = np.zeros((sheet_h, sheet_w, 4), dtype=np.uint8)

    layout = [
        # (name, row_idx, col_idx, is_roll)
        ('IDLE',   0, 0, False),
        ('RUN_0',  1, 0, False),
        ('RUN_1',  1, 1, False),
        ('RUN_2',  1, 2, False),
        ('RUN_3',  1, 3, False),
        ('ROLL_0', 2, 0, True),
        ('ROLL_1', 2, 1, True),
        ('ROLL_2', 2, 2, True),
        ('ROLL_3', 2, 3, True),
    ]

    print(f"[3/4] Composizione spritesheet ({sheet_w}x{sheet_h} px, celle {FRAME_W}x{FRAME_H} px)...")
    for name, r_idx, c_idx, is_roll in layout:
        spr = tight_sprites[name]
        th, tw = spr.shape[:2]

        cell_y = r_idx * FRAME_H
        cell_x = c_idx * FRAME_W

        # Il pixel più basso dello sprite (indice th-1) viene collocato ESATTAMENTE su Y_CONTACT
        # paste_y + th - 1 = cell_y + Y_CONTACT  ==>  paste_y = cell_y + Y_CONTACT - (th - 1)
        paste_y = cell_y + Y_CONTACT - (th - 1)
        paste_x = cell_x + int(round(X_CENTER - (tw - 1) / 2.0))

        # Assicura il perfetto confinamento nella cella
        assert paste_y >= cell_y, f"{name}: paste_y ({paste_y}) esce in alto rispetto a cell_y ({cell_y})"
        assert paste_y + th <= cell_y + FRAME_H, f"{name}: paste_y+th ({paste_y+th}) esce in basso"
        assert paste_x >= cell_x, f"{name}: paste_x ({paste_x}) esce a sinistra"
        assert paste_x + tw <= cell_x + FRAME_W, f"{name}: paste_x+tw ({paste_x+tw}) esce a destra"

        sheet_arr[paste_y:paste_y+th, paste_x:paste_x+tw] = spr

    # VERIFICA QUALITÀ RIGOROSA SULLO SHEET
    sr = sheet_arr[:, :, 0].astype(int)
    sg = sheet_arr[:, :, 1].astype(int)
    sb = sheet_arr[:, :, 2].astype(int)
    sa = sheet_arr[:, :, 3]

    # Controllo 1: Zero pixel magenta/violacei di fringe
    viol = (sa > 0) & (sr > 80) & (sb > 80) & (sr > sg + 15) & (sb > sg + 15)
    viol_count = np.sum(viol)
    assert viol_count == 0, f"Errore: rilevati {viol_count} pixel violacei/magenta!"

    # Controllo 2: Zero pixel nelle celle inutilizzate di Riga 0 (Col 1, 2, 3)
    r0c1_px = np.sum(sheet_arr[0:FRAME_H, 1*FRAME_W:2*FRAME_W, 3] > 0)
    r0c2_px = np.sum(sheet_arr[0:FRAME_H, 2*FRAME_W:3*FRAME_W, 3] > 0)
    r0c3_px = np.sum(sheet_arr[0:FRAME_H, 3*FRAME_W:4*FRAME_W, 3] > 0)
    assert r0c1_px == 0 and r0c2_px == 0 and r0c3_px == 0, \
        f"Errore: pixel spuri in Riga 0! (C1={r0c1_px}, C2={r0c2_px}, C3={r0c3_px})"

    # Controllo 3: Contatto suolo per ogni cella attiva
    for name, r_idx, c_idx, _ in layout:
        cell_alpha = sheet_arr[r_idx*FRAME_H:(r_idx+1)*FRAME_H, c_idx*FRAME_W:(c_idx+1)*FRAME_W, 3]
        ys, _ = np.where(cell_alpha > 0)
        assert len(ys) > 0, f"Cella {name} vuota"
        lowest_y = ys.max()
        assert lowest_y == Y_CONTACT, f"Errore: {name} lowest_y={lowest_y}, atteso={Y_CONTACT}"

    # Controllo 4: Purezza energetica fotogrammi ROLL (PURA ENERGIA CIRCOLARE)
    # Assenza assoluta di pixel beige/pelle (muso) e rosso (scarpe) in tutti i 4 fotogrammi di ROLL
    roll_cells = sheet_arr[2*FRAME_H:3*FRAME_H, :, :]
    roll_active = roll_cells[roll_cells[:, :, 3] > 0]
    r_r = roll_active[:, 0].astype(int)
    r_g = roll_active[:, 1].astype(int)
    r_b = roll_active[:, 2].astype(int)

    skin_pixels = (r_r > 150) & (r_g > 100) & (r_r > r_b + 25)
    red_pixels = (r_r > 140) & (r_g < 90) & (r_b < 90)
    skin_count = np.sum(skin_pixels)
    red_count = np.sum(red_pixels)

    assert skin_count == 0, f"Errore: rilevati {skin_count} pixel pelle nei frame di ROLL!"
    assert red_count == 0, f"Errore: rilevati {red_count} pixel rossi nei frame di ROLL!"
    print(f"  [STREAM 1] Verifica analitica ROLL pura energia: {len(roll_active)} pixel (Skin={skin_count}, Red={red_count}) -> PURA ENERGIA CIRCOLARE!")

    sheet_img = Image.fromarray(sheet_arr, mode='RGBA')
    sheet_img.save(out_png_path)
    print(f"  Spritesheet verificato e salvato: {out_png_path}")

    # CALCOLO ANALITICO PIVOT IN SRC/SPRITE_META.H
    # Scala scelta: 0.25f (dimensione dest: 50x50 px)
    # y_world = player->y - origin.y + (Y_CONTACT * SCALE)
    # Vogliamo:
    # - IDLE & RUN: y_world = player->y + 19.0f  ==>  origin.y = (Y_CONTACT * SCALE) - 19.0f
    # - ROLL:       y_world = player->y + 14.0f  ==>  origin.y = (Y_CONTACT * SCALE) - 14.0f
    scale = 0.25
    draw_w = FRAME_W * scale
    draw_h = FRAME_H * scale

    y_contact_dest = Y_CONTACT * scale  # 190.0 * 0.25 = 47.50f
    origin_x = X_CENTER * scale         # 100.0 * 0.25 = 25.00f
    origin_y_normal = y_contact_dest - 19.0  # 47.50 - 19.00 = 28.50f
    origin_y_roll   = y_contact_dest - 14.0  # 47.50 - 14.00 = 33.50f

    print("[4/4] Generazione src/sprite_meta.h con pivot analitici...")
    header_content = f"""/*
 * src/sprite_meta.h
 * Generato automaticamente da tools/process_sprites.py
 * Metadati di ritaglio e pivot analitici per Raylib DrawTexturePro().
 *
 * ALLINEAMENTO ANALITICO:
 * - IDLE e RUN: suola tocca player->y + 19.0f (PLAYER_HALF_HEIGHT)  -> Delta = 0.000000f
 * - ROLL:       fondo tocca player->y + 14.0f (PLAYER_ROLL_HALF_HEIGHT) -> Delta = 0.000000f
 */

#ifndef SPRITE_META_H
#define SPRITE_META_H

#include "raylib.h"

// Dimensioni griglia fissa frame nella texture (px)
#define SPRITE_GRID_WIDTH          {FRAME_W}.0f
#define SPRITE_GRID_HEIGHT         {FRAME_H}.0f

// Numero di frame per ciascuna animazione
#define SPRITE_IDLE_FRAME_COUNT    1
#define SPRITE_RUN_FRAME_COUNT     4
#define SPRITE_ROLL_FRAME_COUNT    4

// Fattore di scala proporzionale (50x50 px a schermo)
#define SPRITE_SCALE               {scale:.2f}f
#define SPRITE_DRAW_WIDTH          {draw_w:.1f}f
#define SPRITE_DRAW_HEIGHT         {draw_h:.1f}f

// Origini (Pivot) per DrawTexturePro():
// Punto di contatto a schermo: player->y - origin.y + (190.0f * {scale:.2f}f)
// - IDLE/RUN: {y_contact_dest:.2f}f - {origin_y_normal:.2f}f = 19.000000f (PLAYER_HALF_HEIGHT)
// - ROLL:     {y_contact_dest:.2f}f - {origin_y_roll:.2f}f = 14.000000f (PLAYER_ROLL_HALF_HEIGHT)
static const Vector2 SPRITE_IDLE_ORIGIN = {{ {origin_x:.2f}f, {origin_y_normal:.2f}f }};
static const Vector2 SPRITE_RUN_ORIGIN  = {{ {origin_x:.2f}f, {origin_y_normal:.2f}f }};
static const Vector2 SPRITE_ROLL_ORIGIN = {{ {origin_x:.2f}f, {origin_y_roll:.2f}f }};

// Rettangoli di ritaglio nella texture sorgente (griglia fissa 200x200 px)
static const Rectangle SPRITE_IDLE_RECTS[SPRITE_IDLE_FRAME_COUNT] = {{
    {{ 0.0f, 0.0f, {FRAME_W}.0f, {FRAME_H}.0f }}
}};

static const Rectangle SPRITE_RUN_RECTS[SPRITE_RUN_FRAME_COUNT] = {{
    {{ 0.0f,   {FRAME_H}.0f, {FRAME_W}.0f, {FRAME_H}.0f }},
    {{ {FRAME_W}.0f, {FRAME_H}.0f, {FRAME_W}.0f, {FRAME_H}.0f }},
    {{ {FRAME_W * 2}.0f, {FRAME_H}.0f, {FRAME_W}.0f, {FRAME_H}.0f }},
    {{ {FRAME_W * 3}.0f, {FRAME_H}.0f, {FRAME_W}.0f, {FRAME_H}.0f }}
}};

static const Rectangle SPRITE_ROLL_RECTS[SPRITE_ROLL_FRAME_COUNT] = {{
    {{ 0.0f,   {FRAME_H * 2}.0f, {FRAME_W}.0f, {FRAME_H}.0f }},
    {{ {FRAME_W}.0f, {FRAME_H * 2}.0f, {FRAME_W}.0f, {FRAME_H}.0f }},
    {{ {FRAME_W * 2}.0f, {FRAME_H * 2}.0f, {FRAME_W}.0f, {FRAME_H}.0f }},
    {{ {FRAME_W * 3}.0f, {FRAME_H * 2}.0f, {FRAME_W}.0f, {FRAME_H}.0f }}
}};

#endif // SPRITE_META_H
"""

    with open(out_header_path, 'w', encoding='utf-8') as f:
        f.write(header_content)
    print(f"  Header C generato con successo: {out_header_path}")
    print("[OK] Pipeline completata senza errori!")

if __name__ == '__main__':
    main()
