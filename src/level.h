#ifndef LEVEL_H
#define LEVEL_H

#include <stdbool.h>
#include "terrain.h"
#include "player.h"

#define MAX_LEVEL_RINGS 64

typedef enum {
    LEVEL_GREEN_COAST_ACT_1 = 0,
    LEVEL_GAUNTLET_ARENA    = 1,
    LEVEL_COUNT             = 2
} LevelId;

typedef struct {
    float x;
    float y;
    bool collected;
    float anim_timer;
    int anim_frame;
} Ring;

typedef struct {
    float x;
    float y;
    bool triggered;
    float spin_timer;
    float angle;
    bool show_sonic;
} GoalPost;

typedef struct {
    LevelId id;
    const char *name;
    Terrain terrain;
    Ring rings[MAX_LEVEL_RINGS];
    int ring_count;
    GoalPost goal_post;
    int rings_collected;
    int score;
    float level_time;
    bool completed;
    float finish_timer;
    float start_x;
    float start_y;
} Level;

// Inizializza il livello con geometria, tracciato, anelli e goal post
void level_init(Level *lvl, LevelId id);

// Aggiorna anelli (collisione con Sonic < 16 px, animazione rotante)
void level_update_rings(Level *lvl, Player *player);

// Aggiorna cartello del traguardo (attivazione a X=3600, rotazione frenetica)
void level_update_goal_post(Level *lvl, const Player *player, float dt);

// Tick complessivo del livello
void level_update(Level *lvl, Player *player, float dt);

#ifndef HEADLESS_TEST
#include "raylib.h"
#include "biomes.h"

// Disegna anelli dorati rotanti scintillanti (4 frame procedurali)
void level_draw_rings(const Level *lvl);

// Disegna il Goal Post animato (Palo + Cartello rotante Sonic/Eggman)
void level_draw_goal_post(const Level *lvl);

// Disegna l'HUD classico in alto a sinistra (SCORE, TIME, RINGS con lampeggio)
void level_draw_hud(const Level *lvl, int fps, bool show_debug_panel, const Player *player, const BiomeData *biome);

// Disegna il banner finale celebrativo quando il livello e' completato
void level_draw_victory_banner(const Level *lvl);

#endif // HEADLESS_TEST

#endif // LEVEL_H
