#ifndef SCORE_SYSTEM_H
#define SCORE_SYSTEM_H

#include <stdbool.h>

#define MAX_ZONES 8

typedef struct {
    int high_score[MAX_ZONES];
    float best_time[MAX_ZONES];
} HighScoreData;

void score_system_init(void);
int score_calc_time_bonus(float time_seconds);
int score_calc_ring_bonus(int rings);
int score_get_combo_points(int combo_index);

void score_save_record(int zone_id, int score, float time_seconds);
void score_get_record(int zone_id, int *out_score, float *out_time);

#endif // SCORE_SYSTEM_H
