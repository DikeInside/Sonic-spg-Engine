#ifndef ANIMATION_H
#define ANIMATION_H

#include <stdbool.h>
#include "raylib.h"
#include "player.h"
#include "sprite_meta.h"

typedef enum {
    ANIM_IDLE,
    ANIM_RUN,
    ANIM_ROLL
} AnimationState;

typedef struct {
    AnimationState state;
    int current_frame;
    float timer;
} PlayerAnimator;

// Inizializza l'animatore con lo stato IDLE
void animation_init(PlayerAnimator *anim);

// Aggiorna lo stato di animazione e il timer frame scalato dinamicamente su |ground_speed|
void animation_update(PlayerAnimator *anim, const Player *player);

// Disegna lo sprite del player tramite Raylib DrawTexturePro():
// - Centrato sul centro di massa / hitbox (player->x, player->y)
// - Ruotato dell'angolo esatto di superficie (player->angle) per aderenza loop 360°
// - Specchiato orizzontalmente in base alla direzione (player->facing_right)
void animation_draw_player(Texture2D texture, const Player *player, const PlayerAnimator *anim);

#endif // ANIMATION_H
