#include "player.h"
#include "physics_constants.h"
#include "sonic_math.h"
#include <math.h>

void player_init(Player *player, float x, float y) {
    if (!player) return;
    player->x = x;
    player->y = y;
    player->vx = 0.0f;
    player->vy = 0.0f;
    player->ground_speed = 0.0f;
    player->angle = 0.0f;
    player->grounded = true;
    player->rolling = false;
    player->jumping = false;
    player->spindash = false;
    player->spindash_charge = 0.0f;
    player->collision_layer = 0;
    player->facing_right = true;
    player->on_loop = false;
    player->invuln_timer = 0.0f;
    player->dropdash_charging = false;
    player->dropdash_ready = false;
    player->dropdash_timer = 0;
    player->dropdash_charged_this_frame = false;
    player->dropdash_released_this_frame = false;
    player->uv_surge_timer = 0.0f;
}

float player_get_width(const Player *player) {
    return (player && player->rolling && !player->spindash) ? PLAYER_ROLL_WIDTH : PLAYER_WIDTH;
}

float player_get_height(const Player *player) {
    return (player && player->rolling && !player->spindash) ? PLAYER_ROLL_HEIGHT : PLAYER_HEIGHT;
}

float player_get_half_width(const Player *player) {
    return (player && player->rolling && !player->spindash) ? PLAYER_ROLL_HALF_WIDTH : PLAYER_HALF_WIDTH;
}

float player_get_half_height(const Player *player) {
    return (player && player->rolling && !player->spindash) ? PLAYER_ROLL_HALF_HEIGHT : PLAYER_HALF_HEIGHT;
}

void player_update(Player *player, PlayerInput input, const Terrain *terrain) {
    if (!player) return;

    // Clear per-frame Drop Dash trigger flags and tick timers
    player->dropdash_charged_this_frame = false;
    player->dropdash_released_this_frame = false;
    player->uv_surge_timer -= 1.0f / 60.0f;
    if (player->uv_surge_timer < 0.0f) player->uv_surge_timer = 0.0f;

    // Decrement invulnerability timer
    player->invuln_timer -= 1.0f / 60.0f;
    if (player->invuln_timer < 0.0f) player->invuln_timer = 0.0f;

    if (player->grounded) {
        // --- GROUNDED STATE ---

        // 1. Spin Dash Logic (Sonic 2 Spec)
        if (player->spindash) {
            if (input.down) {
                // Ancora in carica: accumulo impulso al tasto salto
                if (input.jump_pressed) {
                    player->spindash_charge += SPINDASH_CHARGE_STEP;
                    if (player->spindash_charge > SPINDASH_MAX_CHARGE) {
                        player->spindash_charge = SPINDASH_MAX_CHARGE;
                    }
                }
                player->vx = 0.0f;
                player->vy = 0.0f;
                player->ground_speed = 0.0f;
                return;
            } else {
                // Rilascio del tasto DOWN: lancio immediato!
                player->spindash = false;
                player->rolling = true;
                player->ground_speed = (player->facing_right ? 1.0f : -1.0f) * player->spindash_charge;
                player->vx = player->ground_speed * sonic_cos(player->angle);
                player->vy = player->ground_speed * -sonic_sin(player->angle);
                player->spindash_charge = 0.0f;
                return;
            }
        }

        // Innesco Spin Dash: a terra (grounded), fermo (|gsp| < 0.1), DOWN attivo e JUMP appena premuto
        if (input.down && input.jump_pressed && fabsf(player->ground_speed) < 0.1f) {
            player->spindash = true;
            player->spindash_charge = SPINDASH_INITIAL_CHARGE;
            player->rolling = true;
            player->ground_speed = 0.0f;
            player->vx = 0.0f;
            player->vy = 0.0f;
            return;
        }

        // 2. Check for Jump initiation
        if (input.jump_pressed) {
            player->grounded = false;
            player->jumping = true;
            player->rolling = true;
            player->on_loop = false;
            player->dropdash_charging = false;
            player->dropdash_ready = false;
            player->dropdash_timer = 0;


            // Compute jump velocity along ground normal
            player->vx = player->ground_speed * sonic_cos(player->angle) + JUMP_FORCE * sonic_sin(player->angle);
            player->vy = JUMP_FORCE * sonic_cos(player->angle);

            // Variable jump height check if jump released on same frame
            if (!input.jump && player->vy < JUMP_RELEASE_CAP) {
                player->vy = JUMP_RELEASE_CAP;
            }

            // Move position on launch frame (Euler integration)
            player->x += player->vx;
            player->y += player->vy;

            // Apply gravity after position update
            player->vy += GRAVITY;
            if (player->vy > MAX_FALL_SPEED) {
                player->vy = MAX_FALL_SPEED;
            }

            // Wall collision check during jump launch
            float pushback_x;
            if (terrain_check_wall(terrain, player->x, player->y, SENSOR_WALL_OFFSET_X, player->collision_layer, &pushback_x)) {
                player->x = pushback_x;
                player->vx = 0.0f;
                player->ground_speed = 0.0f;
            }
            return;
        }

        // 2. Check for rolling activation (Down pressed while running)
        if (!player->rolling && input.down && fabsf(player->ground_speed) >= MIN_ROLL_SPEED) {
            player->rolling = true;
        }

        // 3. Check for 360-degree loop traversal
        if (player->on_loop) {
            // --- 360-DEGREE LOOP PHYSICS ---

            // Stickiness Check on entry: If speed < 2.5 and angle in [45°, 315°], detach immediately!
            if ((player->angle >= 45.0f && player->angle <= 315.0f) &&
                fabsf(player->ground_speed) < LOOP_DETACH_SPEED) {
                player->grounded = false;
                player->on_loop = false;
                player->jumping = false;

                // Tangential to Cartesian velocity decomposition
                player->vx = player->ground_speed * sonic_cos(player->angle);
                player->vy = player->ground_speed * -sonic_sin(player->angle);

                // Position Euler update
                player->x += player->vx;
                player->y += player->vy;

                // Apply gravity
                player->vy += GRAVITY;
                return;
            }

            // Slope Factor on loop
            float slope_factor;
            if (!player->rolling) {
                slope_factor = SLOPE_FACTOR;
            } else {
                if (player->ground_speed > 0.0f) {
                    slope_factor = (player->angle > 0.0f && player->angle < 180.0f) ? ROLL_SLOPE_UP : ROLL_SLOPE_DOWN;
                } else if (player->ground_speed < 0.0f) {
                    slope_factor = (player->angle > 180.0f && player->angle < 360.0f) ? ROLL_SLOPE_UP : ROLL_SLOPE_DOWN;
                } else {
                    slope_factor = ROLL_SLOPE_DOWN;
                }
            }
            player->ground_speed -= slope_factor * sonic_sin(player->angle);

            // Directional Input & Friction on loop
            if (!player->rolling) {
                if (input.left && !input.right) {
                    player->facing_right = false;
                    if (player->ground_speed > 0.0f) {
                        player->ground_speed -= DEC;
                        if (player->ground_speed < 0.0f) player->ground_speed = 0.0f;
                    } else if (player->ground_speed > -TOP_SPEED) {
                        player->ground_speed -= ACC;
                        if (player->ground_speed < -TOP_SPEED) player->ground_speed = -TOP_SPEED;
                    }
                } else if (input.right && !input.left) {
                    player->facing_right = true;
                    if (player->ground_speed < 0.0f) {
                        player->ground_speed += DEC;
                        if (player->ground_speed > 0.0f) player->ground_speed = 0.0f;
                    } else if (player->ground_speed < TOP_SPEED) {
                        player->ground_speed += ACC;
                        if (player->ground_speed > TOP_SPEED) player->ground_speed = TOP_SPEED;
                    }
                } else {
                    // Neutral friction
                    if (player->ground_speed > 0.0f) {
                        player->ground_speed -= FRC;
                        if (player->ground_speed < 0.0f) player->ground_speed = 0.0f;
                    } else if (player->ground_speed < 0.0f) {
                        player->ground_speed += FRC;
                        if (player->ground_speed > 0.0f) player->ground_speed = 0.0f;
                    }
                }
            } else {
                // Rolling on loop
                if (input.left && !input.right && player->ground_speed > 0.0f) {
                    player->ground_speed -= ROLL_DECEL;
                    if (player->ground_speed < 0.0f) player->ground_speed = 0.0f;
                } else if (input.right && !input.left && player->ground_speed < 0.0f) {
                    player->ground_speed += ROLL_DECEL;
                    if (player->ground_speed > 0.0f) player->ground_speed = 0.0f;
                }

                if (player->ground_speed > 0.0f) {
                    player->ground_speed -= ROLL_FRICTION;
                    if (player->ground_speed < 0.0f) player->ground_speed = 0.0f;
                } else if (player->ground_speed < 0.0f) {
                    player->ground_speed += ROLL_FRICTION;
                    if (player->ground_speed > 0.0f) player->ground_speed = 0.0f;
                }

                if (fabsf(player->ground_speed) < MIN_ROLL_SPEED) {
                    player->rolling = false;
                }
            }

            // Stickiness Check after physics: If speed < 2.5 and angle in [45°, 315°], detach!
            if ((player->angle >= 45.0f && player->angle <= 315.0f) &&
                fabsf(player->ground_speed) < LOOP_DETACH_SPEED) {
                player->grounded = false;
                player->on_loop = false;
                player->jumping = false;

                // Tangential to Cartesian velocity decomposition
                player->vx = player->ground_speed * sonic_cos(player->angle);
                player->vy = player->ground_speed * -sonic_sin(player->angle);

                // Position Euler update
                player->x += player->vx;
                player->y += player->vy;

                // Apply gravity
                player->vy += GRAVITY;
                return;
            }

            // Loop traversal: advance along circle
            float prev_angle = player->angle;
            float radius = (terrain && terrain->loop.active) ? terrain->loop.radius : 128.0f;
            float d_angle = (player->ground_speed / radius) * RAD2DEG_F;
            float new_angle = player->angle + d_angle;

            // Trigger A (45°) and Trigger B (315°) layer switching
            terrain_check_loop_triggers(terrain, prev_angle, new_angle, player->ground_speed, &player->collision_layer);

            // Check for loop exit
            if (player->ground_speed > 0.0f && prev_angle < 360.0f && new_angle >= 360.0f && player->collision_layer == 0) {
                // Completed loop forward
                player->on_loop = false;
                player->angle = 0.0f;
                player->y = terrain->default_floor_y - player_get_half_height(player);
                player->x = terrain->loop.center_x + (new_angle - 360.0f) * (radius / RAD2DEG_F);
                player->vx = player->ground_speed;
                player->vy = 0.0f;
            } else if (player->ground_speed < 0.0f && prev_angle >= 0.0f && new_angle < 0.0f && player->collision_layer == 0) {
                // Exited loop backward
                player->on_loop = false;
                player->angle = 0.0f;
                player->y = terrain->default_floor_y - player_get_half_height(player);
                player->x = terrain->loop.center_x + new_angle * (radius / RAD2DEG_F);
                player->vx = player->ground_speed;
                player->vy = 0.0f;
            } else {
                player->angle = normalize_angle_360(new_angle);
                terrain_get_loop_point(terrain, player->angle, player_get_half_height(player), &player->x, &player->y);
                player->vx = player->ground_speed * sonic_cos(player->angle);
                player->vy = player->ground_speed * -sonic_sin(player->angle);
            }
            return;
        }

        // --- STANDARD TERRAIN PHYSICS ---

        // Check for entering loop from flat ground if loop is present
        if (terrain_has_loop(terrain) && player->collision_layer == 0) {
            float lc_x = terrain->loop.center_x;
            if (player->ground_speed >= LOOP_DETACH_SPEED &&
                player->x >= lc_x - 4.0f && player->x <= lc_x + 8.0f) {
                player->on_loop = true;
                player->angle = 0.0f;
            }
        }

        // 4. Slope Influence on Ground Speed (Normal Terrain)
        if (!player->rolling) {
            player->ground_speed -= SLOPE_FACTOR * sonic_sin(player->angle);
        } else {
            float slope_factor;
            if (player->ground_speed > 0.0f) {
                slope_factor = (player->angle > 0.0f) ? ROLL_SLOPE_UP : ROLL_SLOPE_DOWN;
            } else if (player->ground_speed < 0.0f) {
                slope_factor = (player->angle < 0.0f) ? ROLL_SLOPE_UP : ROLL_SLOPE_DOWN;
            } else {
                slope_factor = ROLL_SLOPE_DOWN;
            }
            player->ground_speed -= slope_factor * sonic_sin(player->angle);
        }

        // 5. Directional Input & Friction
        if (!player->rolling) {
            if (input.left && !input.right) {
                player->facing_right = false;
                if (player->ground_speed > 0.0f) {
                    player->ground_speed -= DEC;
                    if (player->ground_speed < 0.0f) {
                        player->ground_speed = 0.0f;
                    }
                } else if (player->ground_speed > -TOP_SPEED) {
                    player->ground_speed -= ACC;
                    if (player->ground_speed < -TOP_SPEED) {
                        player->ground_speed = -TOP_SPEED;
                    }
                }
            } else if (input.right && !input.left) {
                player->facing_right = true;
                if (player->ground_speed < 0.0f) {
                    player->ground_speed += DEC;
                    if (player->ground_speed > 0.0f) {
                        player->ground_speed = 0.0f;
                    }
                } else if (player->ground_speed < TOP_SPEED) {
                    player->ground_speed += ACC;
                    if (player->ground_speed > TOP_SPEED) {
                        player->ground_speed = TOP_SPEED;
                    }
                }
            } else {
                if (player->ground_speed > 0.0f) {
                    player->ground_speed -= FRC;
                    if (player->ground_speed < 0.0f) {
                        player->ground_speed = 0.0f;
                    }
                } else if (player->ground_speed < 0.0f) {
                    player->ground_speed += FRC;
                    if (player->ground_speed > 0.0f) {
                        player->ground_speed = 0.0f;
                    }
                }
            }
        } else {
            if (input.left && !input.right && player->ground_speed > 0.0f) {
                player->ground_speed -= ROLL_DECEL;
                if (player->ground_speed < 0.0f) player->ground_speed = 0.0f;
            } else if (input.right && !input.left && player->ground_speed < 0.0f) {
                player->ground_speed += ROLL_DECEL;
                if (player->ground_speed > 0.0f) player->ground_speed = 0.0f;
            }

            if (player->ground_speed > 0.0f) {
                player->ground_speed -= ROLL_FRICTION;
                if (player->ground_speed < 0.0f) player->ground_speed = 0.0f;
            } else if (player->ground_speed < 0.0f) {
                player->ground_speed += ROLL_FRICTION;
                if (player->ground_speed > 0.0f) player->ground_speed = 0.0f;
            }

            if (fabsf(player->ground_speed) < MIN_ROLL_SPEED) {
                player->rolling = false;
            }
        }

        // 6. Update Cartesian velocities from ground_speed
        player->vx = player->ground_speed * sonic_cos(player->angle);
        player->vy = player->ground_speed * -sonic_sin(player->angle);

        // 7. Update Position
        player->x += player->vx;
        player->y += player->vy;

        // 8. Wall Collision Check
        float pushback_x;
        if (terrain_check_wall(terrain, player->x, player->y, SENSOR_WALL_OFFSET_X, player->collision_layer, &pushback_x)) {
            player->x = pushback_x;
            player->ground_speed = 0.0f;
            player->vx = 0.0f;
        }

        // 9. Dual Vertical Foot Sensors: Left (-9) and Right (+9)
        float x_left  = player->x + SENSOR_LEFT_X;
        float x_right = player->x + SENSOR_RIGHT_X;

        float angle_left = 0.0f, angle_right = 0.0f;
        float y_left  = terrain_get_ground_height(terrain, x_left, player->y, player->collision_layer, &angle_left);
        float y_right = terrain_get_ground_height(terrain, x_right, player->y, player->collision_layer, &angle_right);

        if (angle_left == angle_right && fabsf(angle_left) > 0.0f) {
            player->angle = angle_left;
        } else {
            float measured_angle = rad_to_deg(atan2f(y_left - y_right, SENSOR_DISTANCE));
            if (fabsf(measured_angle) < 0.0001f) measured_angle = 0.0f;
            player->angle = measured_angle;
        }

        float ground_y = (y_left + y_right) * 0.5f;
        float drop = ground_y - (player->y + player_get_half_height(player));
        if (drop > LEDGE_DETACH_DROP) {
            player->grounded = false;
            player->jumping = false;
            player->dropdash_charging = false;
            player->dropdash_ready = false;
            player->dropdash_timer = 0;
        } else {
            player->y = ground_y - player_get_half_height(player);
        }

    } else {
        // --- AIRBORNE STATE ---

        // 0. Sonic Mania Drop Dash (tap & hold Jump while already in mid-air jump)
        if (player->jumping) {
            if (input.jump_pressed && !player->dropdash_charging) {
                player->dropdash_charging = true;
                player->dropdash_timer = 0;
                player->dropdash_ready = false;
            }
            if (player->dropdash_charging) {
                if (input.jump) {
                    player->dropdash_timer++;
                    if (!player->dropdash_ready && player->dropdash_timer >= DROPDASH_CHARGE_FRAMES) {
                        player->dropdash_ready = true;
                        player->dropdash_charged_this_frame = true;
                    }
                } else {
                    player->dropdash_charging = false;
                    player->dropdash_ready = false;
                    player->dropdash_timer = 0;
                }
            }
        }

        // 1. Variable jump height: cap upward velocity when jump button is released
        if (player->jumping && !input.jump) {
            if (player->vy < JUMP_RELEASE_CAP) {
                player->vy = JUMP_RELEASE_CAP;
            }
        }

        // 2. Air acceleration
        if (input.left && !input.right) {
            player->facing_right = false;
            if (player->vx > -TOP_SPEED) {
                player->vx -= AIR_ACCEL;
                if (player->vx < -TOP_SPEED) {
                    player->vx = -TOP_SPEED;
                }
            }
        } else if (input.right && !input.left) {
            player->facing_right = true;
            if (player->vx < TOP_SPEED) {
                player->vx += AIR_ACCEL;
                if (player->vx > TOP_SPEED) {
                    player->vx = TOP_SPEED;
                }
            }
        }

        // 3. Move player position (Euler integration)
        player->x += player->vx;
        player->y += player->vy;

        // 4. Wall Collision Check in midair
        float pushback_x;
        if (terrain_check_wall(terrain, player->x, player->y, SENSOR_WALL_OFFSET_X, player->collision_layer, &pushback_x)) {
            player->x = pushback_x;
            player->vx = 0.0f;
            player->ground_speed = 0.0f;
        }

        // 5. Apply gravity after position update
        player->vy += GRAVITY;
        if (player->vy > MAX_FALL_SPEED) {
            player->vy = MAX_FALL_SPEED;
        }

        // 6. Check landing against terrain when falling or at apex
        if (player->vy >= 0.0f) {
            float feet_y = player->y + PLAYER_HALF_HEIGHT;

            float x_left  = player->x + SENSOR_LEFT_X;
            float x_right = player->x + SENSOR_RIGHT_X;

            float angle_left = 0.0f, angle_right = 0.0f;
            float y_left  = terrain_get_ground_height(terrain, x_left, player->y, player->collision_layer, &angle_left);
            float y_right = terrain_get_ground_height(terrain, x_right, player->y, player->collision_layer, &angle_right);

            float ground_y = (y_left + y_right) * 0.5f;

            if (feet_y >= ground_y) {
                if (player->dropdash_ready) {
                    // Sonic Mania Drop Dash Launch!
                    player->grounded = true;
                    player->jumping = false;
                    player->rolling = true;
                    player->spindash = false;
                    player->spindash_charge = 0.0f;
                    player->on_loop = false;
                    player->dropdash_charging = false;
                    player->dropdash_ready = false;
                    player->dropdash_timer = 0;
                    player->dropdash_released_this_frame = true;
                    player->vy = 0.0f;

                    if (angle_left == angle_right && fabsf(angle_left) > 0.0f) {
                        player->angle = angle_left;
                    } else {
                        float measured_angle = rad_to_deg(atan2f(y_left - y_right, SENSOR_DISTANCE));
                        if (fabsf(measured_angle) < 0.0001f) measured_angle = 0.0f;
                        player->angle = measured_angle;
                    }

                    if (player->facing_right) {
                        player->ground_speed = (player->vx > DROPDASH_SPEED) ? player->vx : DROPDASH_SPEED;
                    } else {
                        player->ground_speed = (player->vx < -DROPDASH_SPEED) ? player->vx : -DROPDASH_SPEED;
                    }
                    player->vx = player->ground_speed;
                    player->y = ground_y - player_get_half_height(player);
                } else {
                    // Landing on terrain
                    player->grounded = true;
                    player->jumping = false;
                    player->rolling = false;
                    player->spindash = false;
                    player->spindash_charge = 0.0f;
                    player->on_loop = false;
                    player->dropdash_charging = false;
                    player->dropdash_ready = false;
                    player->dropdash_timer = 0;
                    player->vy = 0.0f;

                    if (angle_left == angle_right && fabsf(angle_left) > 0.0f) {
                        player->angle = angle_left;
                    } else {
                        float measured_angle = rad_to_deg(atan2f(y_left - y_right, SENSOR_DISTANCE));
                        if (fabsf(measured_angle) < 0.0001f) measured_angle = 0.0f;
                        player->angle = measured_angle;
                    }

                    player->ground_speed = player->vx;
                    player->y = ground_y - PLAYER_HALF_HEIGHT;
                }
            }
        }
    }
}
