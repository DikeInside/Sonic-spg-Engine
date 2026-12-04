#ifndef LEVEL_H
#define LEVEL_H

#include <stdbool.h>
#include "terrain.h"
#include "player.h"
#include "enemies.h"

#include "objects.h"
#include "lab_gimmicks.h"

#define MAX_LEVEL_RINGS 256
#define MAX_BUMPERS 32

typedef enum {
    ZONE_1_INDUSTRIAL_LIGHT = 0,
    ZONE_2_GREEN_COAST      = 1,
    ZONE_3_NEON_METRO       = 2,
    ZONE_4_MARBLE_RUINS     = 3,
    ZONE_5_HYDRO_CAVERN     = 4,
    ZONE_6_CASINO_CARNIVAL  = 5,
    ZONE_7_SKY_SANCTUARY    = 6,
    ZONE_8_MAGMA_FOUNDRY    = 7,
    ZONE_9_CYBER_FORTRESS   = 8,
    ZONE_COUNT              = 9
} ZoneId;

// Backward-compatible alias for existing code
typedef ZoneId LevelId;

#define LEVEL_GREEN_COAST_ACT_1 ZONE_2_GREEN_COAST
#define LEVEL_GAUNTLET_ARENA    ZONE_3_NEON_METRO
#define LEVEL_COUNT             ZONE_COUNT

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
    float radius;
    float hit_timer;
} Bumper;

typedef struct {
    float x;
    float y;
    bool triggered;
    float spin_timer;
    float angle;
    bool show_sonic;
} GoalPost;

typedef struct Level {
    ZoneId id;
    const char *name;
    Terrain terrain;
    Ring collectible_rings[MAX_LEVEL_RINGS];
    int ring_count;
    int rings;             // Current rings held by player in run
    int rings_collected;   // Total rings collected in level
    EnemyList enemies;     // Badniks, explosions and scattered rings
    Bumper bumpers[MAX_BUMPERS];
    int bumper_count;
    SpringList springs;    // Yellow and Red bounce springs
    SpikeList spikes;      // Hazard spike beds
    StarpostList starposts;// Checkpoints with spinning lamp
    ScorePopupList popups; // +100, +200, etc. floating popups
    LabGimmickSet lab_gimmicks; // Stark-lab UV lamps, holo platforms, boost strips
    GoalPost goal_post;
    int score;
    float level_time;
    bool completed;
    float finish_timer;
    float start_x;
    float start_y;
    float spawn_x;         // Current respawn point (starpost or start)
    float spawn_y;
    float length;
} Level;

// Inizializza il livello per la zona specificata (geometria, anelli, nemici, bumpers, goal post)
void level_init(Level *lvl, int zone_id);

// Restituisce il nome formale della zona selezionata
const char* level_get_zone_name(int zone_id);

// Aggiorna anelli (collisione con Sonic < 16 px, animazione rotante)
void level_update_rings(Level *lvl, Player *player);

// Aggiorna bumpers per Casino Carnival (rimbalzo ad altissima velocita')
void level_update_bumpers(Level *lvl, Player *player, float dt);

// Aggiorna cartello del traguardo (attivazione e rotazione)
void level_update_goal_post(Level *lvl, const Player *player, float dt);

// Tick complessivo del livello
void level_update(Level *lvl, Player *player, float dt);

#ifndef HEADLESS_TEST
#include "raylib.h"
#include "biomes.h"

// Disegna anelli dorati rotanti
void level_draw_rings(const Level *lvl);

// Disegna bumper rotondi al neon per Casino Carnival
void level_draw_bumpers(const Level *lvl);

// Disegna il Goal Post animato
void level_draw_goal_post(const Level *lvl);

// Disegna oggetti interattivi (molle, spine, starposts, popups)
void level_draw_objects(const Level *lvl);

// Disegna apparati olografici di sfondo e dispositivi UV / ologrammi in primo piano
void level_draw_lab_props_bg(const Level *lvl);
void level_draw_lab_gimmicks_fg(const Level *lvl);

// Disegna l'HUD classico
void level_draw_hud(const Level *lvl, int fps, bool show_debug_panel, const Player *player, const BiomeData *biome);

// Disegna il banner finale di vittoria con prompt NEXT ZONE / TITLE
void level_draw_victory_banner(const Level *lvl);

#endif // HEADLESS_TEST

#endif // LEVEL_H
