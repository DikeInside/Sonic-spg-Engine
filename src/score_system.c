#include "score_system.h"
#include <stdio.h>

static HighScoreData s_data;
static const char *SAVE_FILENAME = "save_data.dat";

void score_system_init(void) {
    for (int i = 0; i < MAX_ZONES; i++) {
        s_data.high_score[i] = 10000;
        s_data.best_time[i] = 180.0f;
    }

    FILE *f = fopen(SAVE_FILENAME, "rb");
    if (f) {
        if (fread(&s_data, sizeof(HighScoreData), 1, f) != 1) {
            // Keep default values if read is partial
        }
        fclose(f);
    }
}

int score_calc_time_bonus(float time_seconds) {
    if (time_seconds < 60.0f)  return 50000;
    if (time_seconds < 90.0f)  return 10000;
    if (time_seconds < 120.0f) return 5000;
    if (time_seconds < 150.0f) return 4000;
    if (time_seconds < 180.0f) return 3000;
    if (time_seconds < 240.0f) return 2000;
    if (time_seconds < 300.0f) return 1000;
    return 0;
}

int score_calc_ring_bonus(int rings) {
    if (rings <= 0) return 0;
    return rings * 100;
}

int score_get_combo_points(int combo_index) {
    if (combo_index <= 1) return 200;
    if (combo_index == 2) return 500;
    if (combo_index == 3) return 1000;
    return 2000;
}

void score_save_record(int zone_id, int score, float time_seconds) {
    if (zone_id < 0 || zone_id >= MAX_ZONES) return;

    bool changed = false;
    if (score > s_data.high_score[zone_id]) {
        s_data.high_score[zone_id] = score;
        changed = true;
    }
    if (time_seconds > 0.0f && (time_seconds < s_data.best_time[zone_id] || s_data.best_time[zone_id] == 0.0f)) {
        s_data.best_time[zone_id] = time_seconds;
        changed = true;
    }

    if (changed) {
        FILE *f = fopen(SAVE_FILENAME, "wb");
        if (f) {
            fwrite(&s_data, sizeof(HighScoreData), 1, f);
            fclose(f);
        }
    }
}

void score_get_record(int zone_id, int *out_score, float *out_time) {
    if (zone_id < 0 || zone_id >= MAX_ZONES) {
        if (out_score) *out_score = 0;
        if (out_time) *out_time = 0.0f;
        return;
    }
    if (out_score) *out_score = s_data.high_score[zone_id];
    if (out_time) *out_time = s_data.best_time[zone_id];
}
