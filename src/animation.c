#include "animation.h"
#include <math.h>

void animation_init(PlayerAnimator *anim) {
    if (!anim) return;
    anim->state = ANIM_IDLE;
    anim->current_frame = 0;
    anim->timer = 0.0f;
}

void animation_update(PlayerAnimator *anim, const Player *player) {
    if (!anim || !player) return;

    AnimationState next_state;

    // 1. Selezione dello stato di animazione
    // Quando player->rolling || player->spindash, viene visualizzato esclusivamente lo stato ANIM_ROLL
    if (player->rolling || player->spindash || player->jumping) {
        next_state = ANIM_ROLL;
    } else if (player->grounded) {
        if (fabsf(player->ground_speed) > 0.05f) {
            next_state = ANIM_RUN;
        } else {
            next_state = ANIM_IDLE;
        }
    } else {
        // Airborne ma non rolling (es. scivolamento da bordo)
        float horiz_spd = fabsf(player->vx);
        if (horiz_spd > 0.5f) {
            next_state = ANIM_RUN;
        } else {
            next_state = ANIM_IDLE;
        }
    }

    // 2. Reset su transizione di stato
    if (anim->state != next_state) {
        anim->state = next_state;
        anim->current_frame = 0;
        anim->timer = 0.0f;
    }

    // 3. Avanzamento del timer del frame scalato su |ground_speed|
    float speed = fabsf(player->ground_speed);
    if (!player->grounded) {
        speed = sqrtf(player->vx * player->vx + player->vy * player->vy);
    }

    if (anim->state == ANIM_IDLE) {
        anim->current_frame = 0;
        anim->timer = 0.0f;
    } else if (anim->state == ANIM_RUN) {
        // Corsa più veloce = animazione più rapida
        // Velocità minima di passo 4 Hz, scalata fino a 30+ Hz a velocità massima
        float frame_rate = 4.0f + speed * 2.5f;
        anim->timer += (1.0f / 60.0f) * frame_rate;

        if (anim->timer >= 1.0f) {
            anim->timer -= 1.0f;
            anim->current_frame = (anim->current_frame + 1) % SPRITE_RUN_FRAME_COUNT;
        }
    } else if (anim->state == ANIM_ROLL) {
        // Roll / Ball Spin scalato dinamicamente (rotazione molto rapida)
        // Se in carica Spin Dash, la rotazione scala direttamente sulla carica accumulata
        float roll_speed = player->spindash ? player->spindash_charge : speed;
        float roll_rate = 12.0f + roll_speed * 3.5f;
        anim->timer += (1.0f / 60.0f) * roll_rate;

        if (anim->timer >= 1.0f) {
            anim->timer -= 1.0f;
            anim->current_frame = (anim->current_frame + 1) % SPRITE_ROLL_FRAME_COUNT;
        }
    }
}

void animation_draw_player(Texture2D texture, const Player *player, const PlayerAnimator *anim) {
    if (!player || !anim) return;

    Rectangle src_rec;
    Vector2 origin;
    int f = anim->current_frame;

    switch (anim->state) {
        case ANIM_IDLE:
            src_rec = SPRITE_IDLE_RECTS[0];
            origin = SPRITE_IDLE_ORIGIN;
            break;

        case ANIM_RUN:
            if (f < 0 || f >= SPRITE_RUN_FRAME_COUNT) f = 0;
            src_rec = SPRITE_RUN_RECTS[f];
            origin = SPRITE_RUN_ORIGIN;
            break;

        case ANIM_ROLL:
            if (f < 0 || f >= SPRITE_ROLL_FRAME_COUNT) f = 0;
            src_rec = SPRITE_ROLL_RECTS[f];
            origin = SPRITE_ROLL_ORIGIN;
            break;

        default:
            src_rec = SPRITE_IDLE_RECTS[0];
            origin = SPRITE_IDLE_ORIGIN;
            break;
    }

    // Flip orizzontale se Sonic guarda a sinistra
    if (!player->facing_right) {
        src_rec.width = -src_rec.width;
    }

    Rectangle dest_rec = {
        player->x,
        player->y,
        SPRITE_DRAW_WIDTH,
        SPRITE_DRAW_HEIGHT
    };

    // Angolo di superficie per orientare Sonic lungo il terreno e il loop 360°
    // La sfera pura rotante (ANIM_ROLL) ruota già attraverso i fotogrammi della sequenza di spin,
    // quindi si imposta rotation = 0.0f per evitare oscillazioni o rotazioni anomale asimmetriche.
    float rotation = (anim->state == ANIM_ROLL) ? 0.0f : -player->angle;

    DrawTexturePro(texture, src_rec, dest_rec, origin, rotation, WHITE);
}

