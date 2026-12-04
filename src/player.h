#ifndef PLAYER_H
#define PLAYER_H

#include <stdbool.h>
#include "terrain.h"

typedef struct {
    float x;                // Cartesian X position (px)
    float y;                // Cartesian Y position (px)
    float vx;               // Cartesian horizontal velocity (px/frame)
    float vy;               // Cartesian vertical velocity (px/frame)
    float ground_speed;     // Tangential velocity along terrain surface (px/frame)
    float angle;            // Surface angle in degrees (0 = flat horizontal)
    bool grounded;          // True if in contact with terrain
    bool rolling;           // True if rolling (or in jump ball)
    bool jumping;           // True if in active jump
    bool spindash;          // True if in active Spin Dash charging state
    float spindash_charge;  // Accumulated spin dash launch speed (px/frame)
    int collision_layer;    // 0 or 1
    bool facing_right;      // True if facing right, false if facing left
    bool on_loop;           // True if currently traversing circular loop
    float invuln_timer;     // Invulnerability timer after damage (seconds)

    // Sonic Mania Drop Dash & Industrial Light UV Boost state
    bool dropdash_charging;
    bool dropdash_ready;
    int dropdash_timer;
    bool dropdash_charged_this_frame;
    bool dropdash_released_this_frame;
    float uv_surge_timer;
} Player;


typedef struct {
    bool left;
    bool right;
    bool up;
    bool down;
    bool jump;              // Jump button held
    bool jump_pressed;      // Jump button pressed on current frame (edge trigger)
} PlayerInput;

void player_init(Player *player, float x, float y);
void player_update(Player *player, PlayerInput input, const Terrain *terrain);

float player_get_width(const Player *player);
float player_get_height(const Player *player);
float player_get_half_width(const Player *player);
float player_get_half_height(const Player *player);

#endif // PLAYER_H
