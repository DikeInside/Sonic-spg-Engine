#!/usr/bin/env python3
"""
tools/generate_zone_visuals.py
Generates distinct retro 16/32-bit pixel-art tilesets (1024x1024) and parallax
backgrounds (1376x768) for all 8 zones of the Sonic commercial release.
"""

import os
import math
import numpy as np
from PIL import Image, ImageDraw

TILE_SIZE = 128
TEX_W, TEX_H = 1024, 1024
BG_W, BG_H = 1376, 768

def create_tileset(top_colors, sub_colors, slope_colors, style="checker"):
    """
    Creates a 1024x1024 RGBA tileset matching tile_meta.h UV coordinates:
    - Row 1 (y=128): TILE_GRASS_FLAT[4] (top surface tiles x=0, 128, 256, 384)
    - Row 2 (y=256): TILE_SLOPE_UP (x=128), TILE_SLOPE_DOWN (x=640)
    - Row 4 (y=512): TILE_CURVE_CONVEX (x=0), TILE_CURVE_CONCAVE (x=512)
    - Row 5 (y=640): TILE_DIRT_FILL[4] (x=0, 128, 256, 384), TILE_WALL_VERTICAL (x=896)
    """
    img = Image.new("RGBA", (TEX_W, TEX_H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    c_top_main, c_top_hi, c_top_dark = top_colors
    c_sub_1, c_sub_2, c_sub_dark, c_sub_hi = sub_colors
    c_rim, c_acc = slope_colors

    # 1. Flat Surface Tiles (Row 1: y=128..255)
    for col in range(4):
        x0 = col * TILE_SIZE
        y0 = 128
        # Fill subsurface base
        draw.rectangle([x0, y0, x0 + TILE_SIZE - 1, y0 + TILE_SIZE - 1], fill=c_sub_1)
        # Checker / Brick pattern in subsurface
        for by in range(0, TILE_SIZE, 32):
            for bx in range(0, TILE_SIZE, 32):
                if ((bx + by) // 32 + col) % 2 == 1:
                    draw.rectangle([x0 + bx, y0 + by, x0 + bx + 31, y0 + by + 31], fill=c_sub_2)
                    draw.rectangle([x0 + bx, y0 + by, x0 + bx + 31, y0 + by + 31], outline=c_sub_dark, width=1)
                else:
                    draw.rectangle([x0 + bx, y0 + by, x0 + bx + 31, y0 + by + 31], outline=c_sub_hi, width=1)

        # Top Grass / Trim band (top 28 px)
        draw.rectangle([x0, y0, x0 + TILE_SIZE - 1, y0 + 24], fill=c_top_main)
        draw.rectangle([x0, y0, x0 + TILE_SIZE - 1, y0 + 6], fill=c_top_hi)
        draw.rectangle([x0, y0 + 20, x0 + TILE_SIZE - 1, y0 + 24], fill=c_top_dark)

        # Grass fronds / teeth hanging down
        for f in range(0, TILE_SIZE, 16):
            fh = 8 + ((f * 7 + col * 13) % 10)
            pts = [
                (x0 + f, y0 + 24),
                (x0 + f + 8, y0 + 24 + fh),
                (x0 + f + 16, y0 + 24)
            ]
            draw.polygon(pts, fill=c_top_main, outline=c_top_dark)

    # 2. Dirt / Subsurface Fill Tiles (Row 5: y=640..767)
    for col in range(4):
        x0 = col * TILE_SIZE
        y0 = 640
        draw.rectangle([x0, y0, x0 + TILE_SIZE - 1, y0 + TILE_SIZE - 1], fill=c_sub_1)
        for by in range(0, TILE_SIZE, 32):
            for bx in range(0, TILE_SIZE, 32):
                parity = ((bx + by) // 32 + col) % 2
                bcol = c_sub_2 if parity == 1 else c_sub_1
                draw.rectangle([x0 + bx, y0 + by, x0 + bx + 31, y0 + by + 31], fill=bcol)
                # Tech/Brick rivets or bevel
                draw.line([(x0 + bx, y0 + by), (x0 + bx + 31, y0 + by)], fill=c_sub_hi)
                draw.line([(x0 + bx, y0 + by), (x0 + bx, y0 + by + 31)], fill=c_sub_hi)
                draw.line([(x0 + bx + 31, y0 + by), (x0 + bx + 31, y0 + by + 31)], fill=c_sub_dark)
                draw.line([(x0 + bx, y0 + by + 31), (x0 + bx + 31, y0 + by + 31)], fill=c_sub_dark)

    # 3. Slope Up 30 deg (Row 2, Col 1: x=128, y=256)
    x0, y0 = 128, 256
    poly_up = [
        (x0, y0 + TILE_SIZE - 1),
        (x0 + TILE_SIZE - 1, y0),
        (x0 + TILE_SIZE - 1, y0 + TILE_SIZE - 1)
    ]
    draw.polygon(poly_up, fill=c_sub_1)
    draw.line([(x0, y0 + TILE_SIZE - 1), (x0 + TILE_SIZE - 1, y0)], fill=c_top_main, width=12)
    draw.line([(x0, y0 + TILE_SIZE - 1), (x0 + TILE_SIZE - 1, y0)], fill=c_top_hi, width=4)

    # 4. Slope Down 30 deg (Row 2, Col 5: x=640, y=256)
    x0, y0 = 640, 256
    poly_down = [
        (x0, y0),
        (x0 + TILE_SIZE - 1, y0 + TILE_SIZE - 1),
        (x0, y0 + TILE_SIZE - 1)
    ]
    draw.polygon(poly_down, fill=c_sub_1)
    draw.line([(x0, y0), (x0 + TILE_SIZE - 1, y0 + TILE_SIZE - 1)], fill=c_top_main, width=12)
    draw.line([(x0, y0), (x0 + TILE_SIZE - 1, y0 + TILE_SIZE - 1)], fill=c_top_hi, width=4)

    # 5. Wall Vertical (Row 5, Col 7: x=896, y=640)
    x0, y0 = 896, 640
    draw.rectangle([x0, y0, x0 + TILE_SIZE - 1, y0 + TILE_SIZE - 1], fill=c_sub_2)
    for by in range(0, TILE_SIZE, 32):
        draw.rectangle([x0, y0 + by, x0 + TILE_SIZE - 1, y0 + by + 31], outline=c_sub_dark, width=2)
        draw.line([(x0 + 4, y0 + by + 2), (x0 + TILE_SIZE - 5, y0 + by + 2)], fill=c_sub_hi, width=2)

    # 6. Convex & Concave Curves (Row 4: y=512)
    # Convex (x=0, y=512)
    draw.chord([0, 512, 255, 767], 180, 270, fill=c_sub_1, outline=c_top_main)
    # Concave (x=512, y=512)
    draw.rectangle([512, 512, 639, 639], fill=c_sub_1)
    draw.chord([512 - 128, 512, 512 + 128, 512 + 256], 270, 360, fill=(0, 0, 0, 0), outline=c_top_main)

    return img

def create_parallax_bg(sky_top, sky_bot, mid_hills, f_structures, theme_elements):
    """
    Creates a 1376x768 24-bit RGB parallax background with retro Megadrive dithering
    and multi-plane depth (Sky gradient, distant mountains/clouds, city/temple silhouettes).
    """
    img = Image.new("RGB", (BG_W, BG_H), sky_bot)
    draw = ImageDraw.Draw(img)

    # 1. Sky Gradient with horizontal scanlines
    r1, g1, b1 = sky_top
    r2, g2, b2 = sky_bot
    for y in range(BG_H):
        t = y / float(BG_H)
        r = int(r1 * (1.0 - t) + r2 * t)
        g = int(g1 * (1.0 - t) + g2 * t)
        b = int(b1 * (1.0 - t) + b2 * t)
        draw.line([(0, y), (BG_W, y)], fill=(r, g, b))

    # 2. Celestial / atmospheric backdrop (Sun, Moon, or Cyber Grid)
    theme_type = theme_elements.get("type", "sun")
    if theme_type == "sun":
        sx, sy, sr = theme_elements.get("pos", (250, 180, 80))
        scol = theme_elements.get("color", (255, 230, 100))
        for r_step in range(sr + 40, sr, -6):
            draw.ellipse([sx - r_step, sy - r_step, sx + r_step, sy + r_step], outline=(255, 255, 180), width=2)
        draw.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=scol)
    elif theme_type == "moon":
        sx, sy, sr = theme_elements.get("pos", (BG_W - 280, 160, 65))
        draw.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(230, 240, 255))
        draw.ellipse([sx - sr + 25, sy - sr - 5, sx + sr + 25, sy + sr - 5], fill=sky_top)
    elif theme_type == "cyber_sun":
        sx, sy, sr = 688, 260, 110
        draw.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(255, 40, 120))
        for line_y in range(sy, sy + sr, 12):
            lh = (line_y - sy) // 8 + 2
            draw.rectangle([sx - sr - 10, line_y, sx + sr + 10, line_y + lh], fill=sky_top)

    # 3. Distant Mountains / Clouds Layer (Mid Hills)
    m_col1, m_col2, m_base_y = mid_hills
    pts = [(0, BG_H)]
    for x in range(0, BG_W + 80, 80):
        h = math.sin(x * 0.008) * 85.0 + math.cos(x * 0.02) * 45.0
        pts.append((x, int(m_base_y - h)))
    pts.append((BG_W, BG_H))
    draw.polygon(pts, fill=m_col1)

    # 4. Foreground silhouettes / Architecture
    f_col, f_style = f_structures
    if f_style == "columns":
        for x in range(60, BG_W, 180):
            ch = 220 + (x % 5) * 35
            draw.rectangle([x, BG_H - ch, x + 36, BG_H], fill=f_col)
            draw.rectangle([x - 8, BG_H - ch - 12, x + 44, BG_H - ch], fill=f_col)
            draw.rectangle([x - 6, BG_H - 14, x + 42, BG_H], fill=f_col)
            if (x // 180) % 2 == 0:
                draw.rectangle([x - 12, BG_H - ch - 26, x + 192, BG_H - ch - 12], fill=f_col)
    elif f_style == "crystals":
        for x in range(40, BG_W, 110):
            cw = 28 + (x % 4) * 8
            ch = 180 + (x % 7) * 40
            draw.polygon([(x, BG_H), (x + cw // 2, BG_H - ch), (x + cw, BG_H)], fill=f_col)
            draw.polygon([(x + 50, 0), (x + 50 + cw // 2, ch // 2), (x + 50 + cw, 0)], fill=f_col)
    elif f_style == "neon_skyscrapers":
        for x in range(0, BG_W, 64):
            sh = 160 + (x * 37) % 240
            draw.rectangle([x, BG_H - sh, x + 58, BG_H], fill=f_col)
            for wy in range(BG_H - sh + 15, BG_H - 20, 22):
                for wx in range(x + 6, x + 52, 14):
                    wcol = (255, 240, 100) if (wx + wy) % 3 == 0 else (0, 240, 255)
                    draw.rectangle([wx, wy, wx + 6, wy + 10], fill=wcol)
    elif f_style == "temple_domes":
        for x in range(80, BG_W, 260):
            tw = 140
            th = 190
            draw.rectangle([x, BG_H - th, x + tw, BG_H], fill=f_col)
            draw.chord([x, BG_H - th - 70, x + tw, BG_H - th + 70], 180, 360, fill=(240, 200, 60))
            draw.ellipse([x - 30, BG_H - 40, x + tw + 30, BG_H + 20], fill=(245, 250, 255))
    elif f_style == "industrial_smokestacks":
        for x in range(50, BG_W, 140):
            sh = 240 + (x % 5) * 40
            draw.rectangle([x, BG_H - sh, x + 45, BG_H], fill=f_col)
            draw.rectangle([x - 6, BG_H - sh, x + 51, BG_H - sh + 16], fill=(180, 60, 40))
            # Lava smoke puffs
            draw.ellipse([x + 22 - 24, BG_H - sh - 25 - 24, x + 22 + 24, BG_H - sh - 25 + 24], fill=(120, 50, 30))
            draw.ellipse([x + 35 - 32, BG_H - sh - 55 - 32, x + 35 + 32, BG_H - sh - 55 + 32], fill=(80, 40, 30))
    elif f_style == "cyber_death_egg":
        for x in range(0, BG_W, 120):
            hh = 200 + (x % 3) * 60
            draw.rectangle([x, BG_H - hh, x + 110, BG_H], fill=f_col)
            draw.line([(x + 10, BG_H - hh + 30), (x + 100, BG_H - hh + 30)], fill=(255, 30, 50), width=4)
            draw.line([(x + 10, BG_H - hh + 60), (x + 100, BG_H - hh + 60)], fill=(0, 220, 255), width=3)

    return img

def main():
    print("=== [SONIC EXPANSION] GENERATING COMPLETE 8-ZONE PIXEL ART SUITE ===")
    os.makedirs("assets/tiles", exist_ok=True)
    os.makedirs("assets/backgrounds", exist_ok=True)

    # 1. ZONE 1: Green Coast
    print("-> Zone 1: Green Coast (Emerald Grass & Coastal Tropics)")
    ts1 = create_tileset(
        top_colors=((48, 180, 40), (120, 240, 80), (20, 110, 20)),
        sub_colors=((184, 104, 40), (144, 72, 24), (90, 40, 10), (220, 140, 70)),
        slope_colors=((48, 180, 40), (144, 72, 24))
    )
    ts1.save("assets/tiles/green_hill_tiles.png")
    bg1 = create_parallax_bg(
        sky_top=(60, 140, 245), sky_bot=(175, 225, 255),
        mid_hills=((40, 120, 190), (30, 90, 160), 540),
        f_structures=((35, 140, 60), "columns"),
        theme_elements={"type": "sun", "pos": (240, 150, 75), "color": (255, 235, 90)}
    )
    bg1.save("assets/backgrounds/green_hill_bg.png")

    # 2. ZONE 2: Neon Metro
    print("-> Zone 2: Neon Metro (Cyber City & Synthwave Skyline)")
    ts2 = create_tileset(
        top_colors=((0, 240, 255), (180, 255, 255), (0, 140, 190)),
        sub_colors=((24, 24, 48), (14, 14, 28), (8, 8, 18), (60, 60, 110)),
        slope_colors=((0, 240, 255), (220, 30, 240))
    )
    ts2.save("assets/tiles/neon_tiles.png")
    bg2 = create_parallax_bg(
        sky_top=(15, 8, 35), sky_bot=(75, 20, 95),
        mid_hills=((45, 15, 65), (30, 10, 45), 520),
        f_structures=((20, 12, 40), "neon_skyscrapers"),
        theme_elements={"type": "cyber_sun"}
    )
    bg2.save("assets/backgrounds/neon_bg.png")

    # 3. ZONE 3: Marble Ruins
    print("-> Zone 3: Marble Ruins (Ancient Greco-Roman Pillars & Ivy)")
    ts3 = create_tileset(
        top_colors=((160, 90, 190), (220, 160, 245), (110, 50, 140)),
        sub_colors=((95, 60, 125), (70, 40, 95), (45, 25, 65), (140, 100, 180)),
        slope_colors=((160, 90, 190), (240, 200, 60))
    )
    ts3.save("assets/tiles/marble_ruins_tiles.png")
    bg3 = create_parallax_bg(
        sky_top=(80, 30, 90), sky_bot=(190, 110, 140),
        mid_hills=((90, 45, 85), (60, 30, 60), 500),
        f_structures=((65, 35, 70), "columns"),
        theme_elements={"type": "moon"}
    )
    bg3.save("assets/backgrounds/marble_ruins_bg.png")

    # 4. ZONE 4: Hydro Cavern
    print("-> Zone 4: Hydro Cavern (Crystalline Abyss & Coral)")
    ts4 = create_tileset(
        top_colors=((0, 220, 200), (140, 255, 245), (0, 130, 120)),
        sub_colors=((16, 50, 85), (10, 35, 60), (6, 20, 40), (40, 100, 150)),
        slope_colors=((0, 220, 200), (0, 150, 230))
    )
    ts4.save("assets/tiles/hydro_cavern_tiles.png")
    bg4 = create_parallax_bg(
        sky_top=(5, 20, 45), sky_bot=(15, 65, 110),
        mid_hills=((10, 40, 75), (8, 28, 55), 530),
        f_structures=((12, 45, 80), "crystals"),
        theme_elements={"type": "sun", "pos": (1100, 220, 60), "color": (100, 230, 255)}
    )
    bg4.save("assets/backgrounds/hydro_cavern_bg.png")

    # 5. ZONE 5: Casino Carnival
    print("-> Zone 5: Casino Carnival (Glittering Dice & Pinball Borders)")
    ts5 = create_tileset(
        top_colors=((255, 215, 0), (255, 245, 160), (190, 140, 0)),
        sub_colors=((180, 20, 40), (130, 10, 25), (80, 5, 15), (230, 70, 90)),
        slope_colors=((255, 215, 0), (255, 40, 100))
    )
    ts5.save("assets/tiles/casino_carnival_tiles.png")
    bg5 = create_parallax_bg(
        sky_top=(25, 5, 45), sky_bot=(110, 25, 75),
        mid_hills=((70, 15, 50), (45, 10, 35), 510),
        f_structures=((50, 10, 35), "neon_skyscrapers"),
        theme_elements={"type": "sun", "pos": (200, 180, 70), "color": (255, 210, 40)}
    )
    bg5.save("assets/backgrounds/casino_carnival_bg.png")

    # 6. ZONE 6: Sky Sanctuary
    print("-> Zone 6: Sky Sanctuary (Cloud Shrines & Heavenly Domes)")
    ts6 = create_tileset(
        top_colors=((240, 240, 250), (255, 255, 255), (190, 195, 215)),
        sub_colors=((195, 175, 130), (160, 140, 95), (110, 95, 60), (230, 210, 165)),
        slope_colors=((240, 240, 250), (255, 215, 0))
    )
    ts6.save("assets/tiles/sky_sanctuary_tiles.png")
    bg6 = create_parallax_bg(
        sky_top=(70, 160, 255), sky_bot=(210, 240, 255),
        mid_hills=((140, 195, 245), (110, 170, 225), 560),
        f_structures=((180, 160, 120), "temple_domes"),
        theme_elements={"type": "sun", "pos": (688, 140, 85), "color": (255, 245, 180)}
    )
    bg6.save("assets/backgrounds/sky_sanctuary_bg.png")

    # 7. ZONE 7: Magma Foundry
    print("-> Zone 7: Magma Foundry (Molten Steel Vats & Smelting Works)")
    ts7 = create_tileset(
        top_colors=((255, 90, 20), (255, 170, 60), (180, 45, 10)),
        sub_colors=((65, 55, 55), (45, 38, 38), (28, 22, 22), (105, 90, 90)),
        slope_colors=((255, 90, 20), (255, 200, 30))
    )
    ts7.save("assets/tiles/magma_foundry_tiles.png")
    bg7 = create_parallax_bg(
        sky_top=(40, 10, 10), sky_bot=(160, 50, 20),
        mid_hills=((100, 30, 15), (70, 20, 10), 490),
        f_structures=((40, 25, 25), "industrial_smokestacks"),
        theme_elements={"type": "sun", "pos": (450, 190, 90), "color": (255, 120, 30)}
    )
    bg7.save("assets/backgrounds/magma_foundry_bg.png")

    # 8. ZONE 8: Cyber Fortress
    print("-> Zone 8: Cyber Fortress (Titanium Hull & Hologram Matrices)")
    ts8 = create_tileset(
        top_colors=((255, 40, 60), (255, 130, 140), (170, 15, 30)),
        sub_colors=((40, 48, 60), (25, 30, 40), (15, 18, 25), (80, 95, 120)),
        slope_colors=((255, 40, 60), (0, 240, 255))
    )
    ts8.save("assets/tiles/cyber_fortress_tiles.png")
    bg8 = create_parallax_bg(
        sky_top=(8, 10, 20), sky_bot=(35, 40, 65),
        mid_hills=((25, 30, 45), (15, 20, 30), 500),
        f_structures=((20, 25, 35), "cyber_death_egg"),
        theme_elements={"type": "moon", "pos": (300, 150, 75)}
    )
    bg8.save("assets/backgrounds/cyber_fortress_bg.png")

    print("[SUCCESS] All 8 Zone Tilesets and Parallax Backgrounds successfully generated!")

if __name__ == "__main__":
    main()
