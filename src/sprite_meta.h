/*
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
#define SPRITE_GRID_WIDTH          200.0f
#define SPRITE_GRID_HEIGHT         200.0f

// Numero di frame per ciascuna animazione
#define SPRITE_IDLE_FRAME_COUNT    1
#define SPRITE_RUN_FRAME_COUNT     4
#define SPRITE_ROLL_FRAME_COUNT    4

// Fattore di scala proporzionale (50x50 px a schermo)
#define SPRITE_SCALE               0.25f
#define SPRITE_DRAW_WIDTH          50.0f
#define SPRITE_DRAW_HEIGHT         50.0f

// Origini (Pivot) per DrawTexturePro():
// Punto di contatto a schermo: player->y - origin.y + (190.0f * 0.25f)
// - IDLE/RUN: 47.50f - 28.50f = 19.000000f (PLAYER_HALF_HEIGHT)
// - ROLL:     47.50f - 33.50f = 14.000000f (PLAYER_ROLL_HALF_HEIGHT)
static const Vector2 SPRITE_IDLE_ORIGIN = { 25.00f, 28.50f };
static const Vector2 SPRITE_RUN_ORIGIN  = { 25.00f, 28.50f };
static const Vector2 SPRITE_ROLL_ORIGIN = { 25.00f, 33.50f };

// Rettangoli di ritaglio nella texture sorgente (griglia fissa 200x200 px)
static const Rectangle SPRITE_IDLE_RECTS[SPRITE_IDLE_FRAME_COUNT] = {
    { 0.0f, 0.0f, 200.0f, 200.0f }
};

static const Rectangle SPRITE_RUN_RECTS[SPRITE_RUN_FRAME_COUNT] = {
    { 0.0f,   200.0f, 200.0f, 200.0f },
    { 200.0f, 200.0f, 200.0f, 200.0f },
    { 400.0f, 200.0f, 200.0f, 200.0f },
    { 600.0f, 200.0f, 200.0f, 200.0f }
};

static const Rectangle SPRITE_ROLL_RECTS[SPRITE_ROLL_FRAME_COUNT] = {
    { 0.0f,   400.0f, 200.0f, 200.0f },
    { 200.0f, 400.0f, 200.0f, 200.0f },
    { 400.0f, 400.0f, 200.0f, 200.0f },
    { 600.0f, 400.0f, 200.0f, 200.0f }
};

#endif // SPRITE_META_H
