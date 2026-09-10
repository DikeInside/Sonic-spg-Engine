#ifndef ENEMIES_H
#define ENEMIES_H

#include <stdbool.h>
#include "player.h"

// Forward declaration of Level struct to prevent cyclic dependency
typedef struct Level Level;

typedef enum {
    ENEMY_MOTOBUG = 0,
    ENEMY_BUZZ_BOMBER = 1,
    ENEMY_CHOPPER = 2,
    ENEMY_TYPE_COUNT = 3
} EnemyType;

typedef struct {
    float x;
    float y;
    float vx;
    float vy;
    float min_x;
    float max_x;
    float base_y;
    float timer;
    bool alive;
    bool facing_right;
    EnemyType type;
    float anim_timer;
    int anim_frame;
} Enemy;

#define MAX_ENEMIES 24

typedef struct {
    float x;
    float y;
    float timer;
    float max_time;
    bool active;
} ExplosionEffect;

#define MAX_EXPLOSIONS 16

typedef struct {
    float x;
    float y;
    float vx;
    float vy;
    float timer;
    bool active;
} ScatteredRing;

#define MAX_SCATTERED_RINGS 32

typedef struct {
    Enemy enemies[MAX_ENEMIES];
    int enemy_count;
    ExplosionEffect explosions[MAX_EXPLOSIONS];
    int explosion_count;
    ScatteredRing rings[MAX_SCATTERED_RINGS];
    int ring_count;
} EnemyList;

// Initialization
void enemies_init(EnemyList *list);
void enemies_init_for_zone(EnemyList *list, int zone_id);

// Spawning effects
void enemies_spawn_explosion(EnemyList *list, float x, float y);
void enemies_scatter_rings(EnemyList *list, float x, float y, int count);

// Simulation tick (dt in seconds, approx 1/60)
void enemies_update(EnemyList *list, Player *player, Level *level, float dt);

#ifndef HEADLESS_TEST
#include "raylib.h"
// Detailed pixel art rendering for enemies, explosions, and scattered rings
void enemies_draw(const EnemyList *list);
#endif // HEADLESS_TEST

#endif // ENEMIES_H
