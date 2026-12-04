#!/usr/bin/env python3
"""
tools/build_industrial_light_assets.py
Processes generated raw 32-bit pixel-art images into game-ready textures for
Sonic Mania Clone - Zone 1: Industrial Light Zone.

Outputs:
- assets/backgrounds/industrial_light_bg.png       (1376x768 RGB, seamless parallax far)
- assets/backgrounds/industrial_light_bg_mid.png   (1376x768 RGBA, transparent + hologram unmix)
- assets/tiles/industrial_light_tiles.png          (1024x1024 RGBA, matching src/tile_meta.h)
- assets/sprites/mania_sonic_sheet.png             (800x600 RGBA, 200x200 cells matching src/sprite_meta.h)
- assets/sprites/industrial_light_props.png        (384x256 RGBA, 3x2 128x128 prop/Badnik cells)
"""

import os
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(ROOT, "assets", "raw", "industrial_light")


def make_seamless_horizontal(arr, blend_w=96):
    """Crossfades left and right vertical strips so horizontal parallax wraps seamlessly."""
    out = arr.copy().astype(np.float32)
    h, w = arr.shape[:2]
    bw = min(blend_w, w // 6)
    left_orig = arr[:, :bw].astype(np.float32)
    right_orig = arr[:, w - bw:].astype(np.float32)
    for x in range(bw):
        # At x=0 -> 50/50 blend; at x=bw-1 -> 100% original
        t = (x / float(bw)) * 0.5 + 0.5
        out[:, x] = left_orig[:, x] * t + right_orig[:, x] * (1.0 - t)
        rx = w - bw + x
        tr = 1.0 - ((x / float(bw)) * 0.5)
        # Keep symmetric continuity at rx = w - 1 -> 50/50
        t_right = ((bw - 1 - x) / float(bw)) * 0.5 + 0.5
        out[:, rx] = right_orig[:, x] * t_right + left_orig[:, x] * (1.0 - t_right)
    return np.clip(out, 0, 255).astype(np.uint8)


def build_far_background():
    src_path = os.path.join(RAW_DIR, "bg_far_raw.png")
    out_path = os.path.join(ROOT, "assets", "backgrounds", "industrial_light_bg.png")
    img = Image.open(src_path).convert("RGB").resize((1376, 768), Image.Resampling.NEAREST)
    arr = make_seamless_horizontal(np.array(img), blend_w=64)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    Image.fromarray(arr, mode="RGB").save(out_path)
    print(f"[OK] Saved far background: {out_path} {arr.shape[1]}x{arr.shape[0]}")


def build_mid_background():
    src_path = os.path.join(RAW_DIR, "bg_mid_raw.png")
    out_path = os.path.join(ROOT, "assets", "backgrounds", "industrial_light_bg_mid.png")
    img = Image.open(src_path).convert("RGB").resize((1376, 768), Image.Resampling.NEAREST)
    rgb = np.array(img).astype(np.float32)
    h, w, _ = rgb.shape
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]

    # Pure magenta background detection
    pure_mag = (r > 185.0) & (b > 185.0) & (g < 70.0) & (np.abs(r - b) < 48.0)

    # Flood fill exterior pure-magenta region starting from borders & open sky
    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, 10, 200, 300):
            if pure_mag[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if pure_mag[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx]:
                # Allow flood across pure magenta or soft magenta fringes (excluding bright UV tubes)
                pr, pg, pb = r[ny, nx], g[ny, nx], b[ny, nx]
                is_mag_fringe = (pr > pg + 25.0) and (pb > pg + 25.0) and (abs(pr - pb) < 60.0) and (pr > 120.0)
                if pure_mag[ny, nx] or is_mag_fringe:
                    visited[ny, nx] = True
                    q.append((ny, nx))

    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    rgba[:, :, 3] = 255

    # Transparent for flood-filled pure magenta
    rgba[visited] = [0, 0, 0, 0]

    # Also clear isolated interior pure-magenta pockets inside trusses/catwalks
    interior_mag = pure_mag & (~visited)
    rgba[interior_mag] = [0, 0, 0, 0]

    # Unmix cyan hologram cones that were anti-aliased/blended over #FF00FF in lower half (y > 380)
    # In RGB over magenta (252, 0, 252): R = 252 * (1 - alpha), B > R + 12, G > 12
    yy = np.arange(h)[:, None]
    holo_blend = (
        (yy > 370)
        & (~visited)
        & (~interior_mag)
        & (r > 70.0)
        & (b > 175.0)
        & (b > r + 10.0)
        & (g > 10.0)
        & (r > g * 0.85)
    )
    alpha_h = np.clip(1.0 - (r / 252.0), 0.14, 0.92)
    fg_r = np.zeros_like(r)
    fg_g = np.clip(g / np.maximum(alpha_h, 0.1), 0.0, 255.0)
    fg_b = np.clip((b - 252.0 * (1.0 - alpha_h)) / np.maximum(alpha_h, 0.1), 0.0, 255.0)

    rgba[holo_blend, 0] = fg_r[holo_blend].astype(np.uint8)
    rgba[holo_blend, 1] = fg_g[holo_blend].astype(np.uint8)
    rgba[holo_blend, 2] = fg_b[holo_blend].astype(np.uint8)
    rgba[holo_blend, 3] = np.clip(alpha_h[holo_blend] * 225.0, 28, 220).astype(np.uint8)

    # Despill residual magenta edge pixels touching transparent pixels
    alpha_mask = rgba[:, :, 3] > 0
    padded = np.pad(alpha_mask, 1, mode="constant", constant_values=False)
    touches_bg = (
        (~padded[:-2, 1:-1])
        | (~padded[2:, 1:-1])
        | (~padded[1:-1, :-2])
        | (~padded[1:-1, 2:])
    )
    edge_fringe = alpha_mask & touches_bg & (r > g + 22.0) & (b > g + 22.0) & (np.abs(r - b) < 70.0)
    rgba[edge_fringe] = [0, 0, 0, 0]

    # Seamless horizontal edge blend only when both sides have solid alpha (avoids ghost fades)
    bw = 24
    for x in range(bw):
        rx = w - bw + x
        a_l = rgba[:, x, 3]
        a_r = rgba[:, rx, 3]
        both = (a_l > 200) & (a_r > 200)
        if np.any(both):
            t = (x / float(bw)) * 0.5 + 0.5
            rgba[both, x, :3] = np.clip(
                rgba[both, x, :3].astype(np.float32) * t + rgba[both, rx, :3].astype(np.float32) * (1.0 - t),
                0, 255,
            ).astype(np.uint8)
            rgba[both, rx, :3] = np.clip(
                rgba[both, rx, :3].astype(np.float32) * t + rgba[both, x, :3].astype(np.float32) * (1.0 - t),
                0, 255,
            ).astype(np.uint8)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    Image.fromarray(rgba, mode="RGBA").save(out_path)
    print(f"[OK] Saved mid background: {out_path} {w}x{h} RGBA")


def clean_magenta_sprite(crop_rgb, keep_uv_glow=False):
    """
    Flood-fill + chroma-key magenta removal with edge despill.
    Preserves bright cyan/violet accents inside dark outlines.
    """
    rgb = crop_rgb.astype(np.float32)
    h, w, _ = rgb.shape
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]

    # Pure magenta or JPEG-compressed magenta
    is_mag = (r > 155.0) & (b > 155.0) & (g < 120.0) & (np.abs(r - b) < 70.0)
    is_dark_mag = (r > 95.0) & (b > 95.0) & (g < 45.0) & (np.abs(r - b) < 45.0) & (r > g + 50.0)

    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if (is_mag[y, x] or is_dark_mag[y, x]) and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if (is_mag[y, x] or is_dark_mag[y, x]) and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx]:
                if is_mag[ny, nx] or is_dark_mag[ny, nx]:
                    visited[ny, nx] = True
                    q.append((ny, nx))

    # Also clear enclosed magenta pockets (e.g. between Sonic's legs or crab legs)
    enclosed_mag = (r > 175.0) & (b > 175.0) & (g < 75.0) & (np.abs(r - b) < 55.0)
    bg = visited | enclosed_mag

    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    rgba[:, :, 3] = np.where(bg, 0, 255).astype(np.uint8)
    rgba[bg] = [0, 0, 0, 0]

    # Single-pixel fringe clean for pixels adjacent to transparent background
    fg = ~bg
    padded_bg = np.pad(bg, 1, mode="constant", constant_values=True)
    adj_bg = (
        padded_bg[:-2, 1:-1]
        | padded_bg[2:, 1:-1]
        | padded_bg[1:-1, :-2]
        | padded_bg[1:-1, 2:]
    )
    fringe = fg & adj_bg & (r > g + 16.0) & (b > g + 16.0) & (np.abs(r - b) < 75.0)
    if keep_uv_glow:
        # Don't eat true saturated purple/violet accents when they have B significantly > R
        fringe = fringe & (np.abs(r - b) < 42.0)
    rgba[fringe] = [0, 0, 0, 0]

    # Despill slight magenta tint on remaining border pixels
    fg2 = rgba[:, :, 3] > 0
    padded_bg2 = np.pad(~fg2, 1, mode="constant", constant_values=True)
    adj_bg2 = (
        padded_bg2[:-2, 1:-1]
        | padded_bg2[2:, 1:-1]
        | padded_bg2[1:-1, :-2]
        | padded_bg2[1:-1, 2:]
    )
    tint = fg2 & adj_bg2 & (r > g + 12.0) & (b > g + 12.0) & (r > 80.0)
    if np.any(tint):
        # Clamp R and B toward neutral dark/blue depending on dominant channel
        rgba[tint, 0] = np.minimum(rgba[tint, 0], rgba[tint, 1] + 8).astype(np.uint8)
        if not keep_uv_glow:
            rgba[tint, 2] = np.minimum(rgba[tint, 2], np.maximum(rgba[tint, 1] + 20, rgba[tint, 0] + 10)).astype(np.uint8)

    return rgba


def build_tileset():
    """
    Composes 1024x1024 RGBA tileset matching src/tile_meta.h UV coordinates:
    - TILE_GRASS_FLAT[0..3]: (0,128), (128,128), (256,128), (384,128)
    - TILE_SLOPE_UP:         (128,256)
    - TILE_SLOPE_DOWN:       (640,256)
    - TILE_CURVE_CONVEX:     (0,512)
    - TILE_CURVE_CONCAVE:    (512,512)
    - TILE_DIRT_FILL[0..3]:  (0,640), (128,640), (256,640), (384,640)
    - TILE_WALL_VERTICAL:    (896,640)
    """
    src_path = os.path.join(RAW_DIR, "tiles_texture_raw.png")
    out_path = os.path.join(ROOT, "assets", "tiles", "industrial_light_tiles.png")
    tex = Image.open(src_path).convert("RGBA")
    tw, th = tex.size

    # Helper to sample a square block from the 4x4 grid in tiles_texture_raw (1024x1024)
    def sample_panel(col, row, size=128):
        x0 = col * (tw // 4)
        y0 = row * (th // 4)
        crop = tex.crop((x0, y0, x0 + (tw // 4), y0 + (th // 4)))
        return crop.resize((size, size), Image.Resampling.NEAREST)

    sheet = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    draw = ImageDraw.Draw(sheet)

    # Extract rich textures from the generated Stark-lab sheet
    p_titanium_cyan = sample_panel(0, 0, 128)
    p_titanium_clean = sample_panel(0, 1, 128)
    p_violet_trim = sample_panel(1, 0, 128)
    p_riveted_plate = sample_panel(1, 1, 128)
    p_uv_tubes = sample_panel(2, 0, 128)
    p_truss = sample_panel(0, 2, 128)
    p_chamfer = sample_panel(2, 2, 128)
    p_holo_server = sample_panel(3, 2, 128)
    p_vent_cyan = sample_panel(3, 0, 128)

    # Palette constants
    CYAN_BRIGHT = (160, 250, 255, 255)
    CYAN_MAIN = (0, 225, 255, 255)
    CYAN_DARK = (0, 115, 165, 255)
    UV_MAIN = (165, 85, 245, 255)
    UV_DARK = (85, 35, 145, 255)
    STEEL_DARK = (16, 20, 34, 255)
    STEEL_EDGE = (42, 52, 76, 255)

    # 1. TILE_GRASS_FLAT[0..3] at y=128, x=0,128,256,384
    flat_bases = [p_titanium_clean, p_riveted_plate, p_titanium_cyan, p_chamfer]
    for col, base in enumerate(flat_bases):
        x0, y0 = col * 128, 128
        sheet.paste(base, (x0, y0))
        # Crisp Stark-lab top deck rail (top 26 px)
        draw.rectangle([x0, y0, x0 + 127, y0 + 26], fill=(24, 30, 48, 255))
        draw.rectangle([x0, y0, x0 + 127, y0 + 4], fill=CYAN_BRIGHT)
        draw.rectangle([x0, y0 + 5, x0 + 127, y0 + 10], fill=CYAN_MAIN)
        draw.rectangle([x0, y0 + 11, x0 + 127, y0 + 14], fill=CYAN_DARK)
        # UV accent groove & rivets
        draw.rectangle([x0, y0 + 15, x0 + 127, y0 + 22], fill=(32, 38, 60, 255))
        draw.rectangle([x0, y0 + 23, x0 + 127, y0 + 26], fill=UV_MAIN)
        draw.rectangle([x0, y0 + 27, x0 + 127, y0 + 29], fill=STEEL_DARK)
        # Segmented LED brackets along deck edge
        for seg_x in range(0, 128, 32):
            draw.rectangle([x0 + seg_x + 4, y0 + 17, x0 + seg_x + 26, y0 + 20], fill=(0, 180, 230, 255))
            draw.rectangle([x0 + seg_x, y0 + 27, x0 + seg_x + 2, y0 + 36], fill=STEEL_EDGE)
            if ((seg_x // 32) + col) % 2 == 0:
                draw.rectangle([x0 + seg_x + 10, y0 + 28, x0 + seg_x + 20, y0 + 34], fill=UV_DARK)

    # 2. TILE_DIRT_FILL[0..3] at y=640, x=0,128,256,384
    fill_bases = [p_chamfer, p_uv_tubes, p_truss, p_holo_server]
    for col, base in enumerate(fill_bases):
        x0, y0 = col * 128, 640
        sheet.paste(base, (x0, y0))
        # Subtle consistent structural border for clean adjacency
        draw.rectangle([x0, y0, x0 + 127, y0 + 127], outline=STEEL_DARK, width=2)
        draw.line([(x0 + 2, y0 + 2), (x0 + 125, y0 + 2)], fill=STEEL_EDGE, width=1)

    # 3. TILE_SLOPE_UP (x=128, y=256) and TILE_SLOPE_DOWN (x=640, y=256)
    def build_slope_tile(x0, y0, uphill=True):
        mask = Image.new("L", (128, 128), 0)
        mdraw = ImageDraw.Draw(mask)
        if uphill:
            poly = [(0, 127), (127, 0), (127, 127)]
            line_pts = [(0, 127), (127, 0)]
        else:
            poly = [(0, 0), (127, 127), (0, 127)]
            line_pts = [(0, 0), (127, 127)]
        mdraw.polygon(poly, fill=255)
        tile = p_chamfer.copy()
        tile.putalpha(mask)
        tdraw = ImageDraw.Draw(tile)
        tdraw.line(line_pts, fill=UV_MAIN, width=16)
        tdraw.line(line_pts, fill=CYAN_MAIN, width=10)
        tdraw.line(line_pts, fill=CYAN_BRIGHT, width=4)
        sheet.paste(tile, (x0, y0), tile)

    build_slope_tile(128, 256, uphill=True)
    build_slope_tile(640, 256, uphill=False)

    # 4. TILE_CURVE_CONVEX (x=0, y=512) & TILE_CURVE_CONCAVE (x=512, y=512)
    mask_cvx = Image.new("L", (128, 128), 0)
    ImageDraw.Draw(mask_cvx).chord([0, 0, 255, 255], 180, 270, fill=255)
    cvx = p_titanium_clean.copy()
    cvx.putalpha(mask_cvx)
    ImageDraw.Draw(cvx).arc([0, 0, 255, 255], 180, 270, fill=CYAN_MAIN, width=6)
    sheet.paste(cvx, (0, 512), cvx)

    mask_ccv = Image.new("L", (128, 128), 255)
    ImageDraw.Draw(mask_ccv).chord([-128, 0, 128, 255], 270, 360, fill=0)
    ccv = p_titanium_clean.copy()
    ccv.putalpha(mask_ccv)
    ImageDraw.Draw(ccv).arc([-128, 0, 128, 255], 270, 360, fill=CYAN_MAIN, width=6)
    sheet.paste(ccv, (512, 512), ccv)

    # 5. TILE_WALL_VERTICAL (x=896, y=640)
    sheet.paste(p_vent_cyan, (896, 640))
    draw.rectangle([896, 640, 1023, 767], outline=STEEL_DARK, width=3)
    draw.line([(902, 644), (902, 763)], fill=CYAN_MAIN, width=3)
    draw.line([(1017, 644), (1017, 763)], fill=UV_MAIN, width=3)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    sheet.save(out_path)
    print(f"[OK] Saved tileset: {out_path} 1024x1024 RGBA")


def build_mania_sonic_sheet():
    src_path = os.path.join(RAW_DIR, "mania_sonic_raw.png")
    out_path = os.path.join(ROOT, "assets", "sprites", "mania_sonic_sheet.png")
    raw = np.array(Image.open(src_path).convert("RGB"))
    rh, rw = raw.shape[:2]
    cw, ch = rw // 4, rh // 3

    FRAME_W, FRAME_H = 200, 200
    Y_CONTACT = 190
    X_CENTER = 100
    sheet = np.zeros((3 * FRAME_H, 4 * FRAME_W, 4), dtype=np.uint8)

    # First extract and clean standing & running frames
    cells = [
        (0, 0, "IDLE"),
        (1, 0, "RUN_0"),
        (1, 1, "RUN_1"),
        (1, 2, "RUN_2"),
        (1, 3, "RUN_3"),
    ]
    # Compute unified scale for standing/running sprites so height ~166px
    cleaned_stand = {}
    max_raw_h = 0
    for ry, cx, name in cells:
        crop = raw[ry * ch:(ry + 1) * ch, cx * cw:(cx + 1) * cw]
        rgba = clean_magenta_sprite(crop, keep_uv_glow=False)
        ys, xs = np.where(rgba[:, :, 3] > 0)
        tight = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        cleaned_stand[name] = (ry, cx, tight)
        if tight.shape[0] > max_raw_h:
            max_raw_h = tight.shape[0]

    stand_scale = 166.0 / float(max_raw_h)
    for name, (ry, cx, tight) in cleaned_stand.items():
        th, tw = tight.shape[:2]
        nw = max(1, int(round(tw * stand_scale)))
        nh = max(1, int(round(th * stand_scale)))
        if nw > 190:
            s2 = 190.0 / nw
            nw = 190
            nh = max(1, int(round(nh * s2)))
        pil = Image.fromarray(tight, mode="RGBA").resize((nw, nh), Image.Resampling.NEAREST)
        spr = np.array(pil)
        cell_y = ry * FRAME_H
        cell_x = cx * FRAME_W
        paste_y = cell_y + Y_CONTACT - (nh - 1)
        paste_x = cell_x + int(round(X_CENTER - (nw - 1) / 2.0))
        sheet[paste_y:paste_y + nh, paste_x:paste_x + nw] = spr
        print(f"  {name:8s}: {tw}x{th} -> {nw}x{nh} placed at ({paste_x - cell_x}, {paste_y - cell_y})")

    # Extract 4 Roll frames (Row 2, Col 0..3) keeping sphere core at exact same Y across all 4 frames
    # Core sphere in raw 300x298 cell spans y=42..264 (223px). Scale to ~134px diameter so bottom spikes fit <200.
    roll_scale = 134.0 / 224.0
    sphere_top_target = 54
    for cx in range(4):
        crop = raw[2 * ch:3 * ch, cx * cw:(cx + 1) * cw]
        rgba = clean_magenta_sprite(crop, keep_uv_glow=False)
        ys, xs = np.where(rgba[:, :, 3] > 0)
        tight = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        th, tw = tight.shape[:2]
        nw = max(1, int(round(tw * roll_scale)))
        nh = max(1, int(round(th * roll_scale)))
        pil = Image.fromarray(tight, mode="RGBA").resize((nw, nh), Image.Resampling.NEAREST)
        spr = np.array(pil)

        cell_y = 2 * FRAME_H
        cell_x = cx * FRAME_W
        # Anchor top of sphere (raw y=42) consistently at sphere_top_target (y=54)
        top_spike_px = max(0, int(round((42 - ys.min()) * roll_scale)))
        paste_y = cell_y + sphere_top_target - top_spike_px
        # Center sphere horizontally (raw sphere x center ~149 -> offset relative to xs.min())
        sphere_cx_rel = int(round((149 - xs.min()) * roll_scale))
        paste_x = cell_x + X_CENTER - sphere_cx_rel
        # Clamp strictly inside 200x200 cell
        paste_y = max(cell_y, min(cell_y + FRAME_H - nh, paste_y))
        paste_x = max(cell_x, min(cell_x + FRAME_W - nw, paste_x))
        sheet[paste_y:paste_y + nh, paste_x:paste_x + nw] = spr
        print(f"  ROLL_{cx}  : {tw}x{th} -> {nw}x{nh} placed at ({paste_x - cell_x}, {paste_y - cell_y})")

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    Image.fromarray(sheet, mode="RGBA").save(out_path)
    print(f"[OK] Saved Mania Sonic spritesheet: {out_path} {sheet.shape[1]}x{sheet.shape[0]} RGBA")


def build_lab_props_sheet():
    src_path = os.path.join(RAW_DIR, "lab_props_raw.png")
    out_path = os.path.join(ROOT, "assets", "sprites", "industrial_light_props.png")
    raw = np.array(Image.open(src_path).convert("RGB"))
    rh, rw = raw.shape[:2]
    cw, ch = rw // 3, rh // 2

    CELL = 128
    sheet = np.zeros((2 * CELL, 3 * CELL, 4), dtype=np.uint8)

    for ry in range(2):
        for cx in range(3):
            crop = raw[ry * ch:(ry + 1) * ch, cx * cw:(cx + 1) * cw]
            rgba = clean_magenta_sprite(crop, keep_uv_glow=True)
            ys, xs = np.where(rgba[:, :, 3] > 0)
            tight = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
            th, tw = tight.shape[:2]
            scale = min(114.0 / tw, 114.0 / th)
            nw = max(1, int(round(tw * scale)))
            nh = max(1, int(round(th * scale)))
            pil = Image.fromarray(tight, mode="RGBA").resize((nw, nh), Image.Resampling.NEAREST)
            spr = np.array(pil)

            ox = cx * CELL + (CELL - nw) // 2
            oy = ry * CELL + (CELL - nh) // 2
            sheet[oy:oy + nh, ox:ox + nw] = spr
            print(f"  PROP ({ry},{cx}): {tw}x{th} -> {nw}x{nh}")

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    Image.fromarray(sheet, mode="RGBA").save(out_path)
    print(f"[OK] Saved Lab Props & Badniks sheet: {out_path} {sheet.shape[1]}x{sheet.shape[0]} RGBA")


def main():
    print("=== [INDUSTRIAL LIGHT] PROCESSING VISUAL ASSETS ===")
    build_far_background()
    build_mid_background()
    build_tileset()
    build_mania_sonic_sheet()
    build_lab_props_sheet()
    print("=== ALL INDUSTRIAL LIGHT VISUAL ASSETS READY ===")


if __name__ == "__main__":
    main()
