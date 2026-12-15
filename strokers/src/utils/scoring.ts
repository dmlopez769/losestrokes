import { GameSettings, RunAnswer } from '../types';

/** The one fixed ruleset the leaderboard ranks. Custom settings play unranked. */
export const RANKED_SETTINGS: GameSettings = {
  songCount: 10,
  timePerSong: 5,
  maxLives: 3,
};

export const isRanked = (s: GameSettings) =>
  s.songCount === RANKED_SETTINGS.songCount &&
  s.timePerSong === RANKED_SETTINGS.timePerSong &&
  s.maxLives === RANKED_SETTINGS.maxLives;

/** An instant answer is worth MAX_PTS; it falls off over SPEED_WINDOW_MS to MIN_PTS. */
const MAX_PTS = 1000;
const MIN_PTS = 100;
/** Fixed, so a longer timer in a custom game doesn't make answers worth more. */
const SPEED_WINDOW_MS = 5000;

/**
 * Points for a correct answer, before the combo multiplier. The curve is
 * squared so snap recognition pays far more than a late guess: 0.5s ≈ 830,
 * 1s ≈ 680, 2.5s ≈ 325.
 */
export function speedPoints(elapsedMs: number): number {
  const left = Math.max(0, 1 - elapsedMs / SPEED_WINDOW_MS);
  return Math.round(MIN_PTS + (MAX_PTS - MIN_PTS) * left * left);
}

/** Combo multiplier for the Nth correct answer in a row (1-based), capped at ×2. */
export function comboMultiplier(streak: number): number {
  return Math.min(2, 1 + Math.max(0, streak - 1) * 0.25);
}

export const formatMultiplier = (m: number) => `×${m % 1 === 0 ? m : m.toFixed(2).replace(/0$/, '')}`;

export const CLEAR_BONUS = 2000;
export const LIFE_BONUS = 1000;
export const PERFECT_BONUS = 3000;

export interface Bonus {
  label: string;
  pts: number;
}

export interface RunResult {
  /** Points from answers, before end-of-run bonuses. */
  base: number;
  bonuses: Bonus[];
  total: number;
  cleared: boolean;
  ranked: boolean;
  /**
   * Set for a ranked run the server dealt: its id and the answer log. The server
   * replays these to work out the score itself (supabase/functions/_shared/rules.ts
   * mirrors this file's formulas: keep them in step).
   */
  proof?: { runId: string; answers: RunAnswer[] };
}

export function finishRun(
  base: number,
  { cleared, livesLeft, misses, settings }: { cleared: boolean; livesLeft: number; misses: number; settings: GameSettings },
): RunResult {
  const bonuses: Bonus[] = [];
  if (cleared) {
    bonuses.push({ label: 'All clear', pts: CLEAR_BONUS });
    if (livesLeft > 0) bonuses.push({ label: `Lives left ×${livesLeft}`, pts: livesLeft * LIFE_BONUS });
    if (misses === 0) bonuses.push({ label: 'Perfect run', pts: PERFECT_BONUS });
  }
  const total = base + bonuses.reduce((sum, b) => sum + b.pts, 0);
  return { base, bonuses, total, cleared, ranked: isRanked(settings) };
}
