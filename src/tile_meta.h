/*
 * src/tile_meta.h
 * Generato automaticamente da tools/process_tiles.py
 * Rettangoli UV Raylib per tileset Green Hill Zone e Neon Metro (1024x1024 px, tile 128x128 px).
 */

#ifndef TILE_META_H
#define TILE_META_H

#ifndef HEADLESS_TEST
#include "raylib.h"

#define TILE_NATIVE_SIZE       128.0f
#define TILE_WORLD_SIZE        32.0f
#define TILE_SCALE             (TILE_WORLD_SIZE / TILE_NATIVE_SIZE)

// Tile piatti con erba / superficie metallica in cima (Row 1, Col 0..3)
static const Rectangle TILE_GRASS_FLAT[4] = {
    {   0.0f, 128.0f, 128.0f, 128.0f },
    { 128.0f, 128.0f, 128.0f, 128.0f },
    { 256.0f, 128.0f, 128.0f, 128.0f },
    { 384.0f, 128.0f, 128.0f, 128.0f }
};

// Tile di riempimento scacchiera / pannelli metallici scuri (Row 5/6, Col 0..3)
static const Rectangle TILE_DIRT_FILL[4] = {
    {   0.0f, 640.0f, 128.0f, 128.0f },
    { 128.0f, 640.0f, 128.0f, 128.0f },
    { 256.0f, 640.0f, 128.0f, 128.0f },
    { 384.0f, 640.0f, 128.0f, 128.0f }
};

// Tile rampa salita 30°
static const Rectangle TILE_SLOPE_UP = { 128.0f, 256.0f, 128.0f, 128.0f };

// Tile rampa discesa 30°
static const Rectangle TILE_SLOPE_DOWN = { 640.0f, 256.0f, 128.0f, 128.0f };

// Tile parete verticale (Row 5, Col 7)
static const Rectangle TILE_WALL_VERTICAL = { 896.0f, 640.0f, 128.0f, 128.0f };

// Tile arco / curva concava e convessa
static const Rectangle TILE_CURVE_CONVEX  = {   0.0f, 512.0f, 128.0f, 128.0f };
static const Rectangle TILE_CURVE_CONCAVE = { 512.0f, 512.0f, 128.0f, 128.0f };

#endif // HEADLESS_TEST

#endif // TILE_META_H
