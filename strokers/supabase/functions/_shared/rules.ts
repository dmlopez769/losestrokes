/**
 * The ranked rules, as the server enforces them. A ranked score is never taken
 * on the client's word: the server replays the run's answer log against the
 * songs it dealt and works the score out itself.
 *
 * The scoring formulas mirror src/utils/scoring.ts and the timings mirror
 * src/components/Game.tsx. Keep them in step: a mismatch makes honest scores
 * come out different here.
 */

export const RANKED = { songCount: 10, timePerSong: 5, maxLives: 3, optionCount: 4 };

/** The count-in before the first song (sum of COUNT_IN in Game.tsx). */
export const COUNT_IN_MS = 860 * 2 + 430 * 4 + 650;
/** The pause after each answer before the next song or the end screen. */
export const FEEDBACK_MS = 1600;
/** Slack for timers and clocks that run a little fast. */
const WALL_CLOCK_TOLERANCE_MS = 1500;
/** A click can land a frame or two after the timer runs out. */
const LATE_CLICK_MS = 250;

/** How long a dealt run can wait before it is submitted. */
export const RUN_TTL_MS = 30 * 60 * 1000;

const MAX_PTS = 1000;
const MIN_PTS = 100;
const SPEED_WINDOW_MS = 5000;
const CLEAR_BONUS = 2000;
const LIFE_BONUS = 1000;
const PERFECT_BONUS = 3000;

export function speedPoints(elapsedMs: number): number {
  const left = Math.max(0, 1 - elapsedMs / SPEED_WINDOW_MS);
  return Math.round(MIN_PTS + (MAX_PTS - MIN_PTS) * left * left);
}

export function comboMultiplier(streak: number): number {
  return Math.min(2, 1 + Math.max(0, streak - 1) * 0.25);
}

/** One round as the server stores it: the right track and the four on offer. */
export interface DealtRound {
  answer: number;
  options: number[];
}

/** One answer as the client reports it: the track picked (-1 = time ran out) and when. */
export interface Answer {
  choice: number;
  ms: number;
}

export type Verdict = { ok: true; score: number; cleared: boolean } | { ok: false; reason: string };

/**
 * Replays a run. `wallMs` is how long passed, by the server's clock, between
 * dealing the run and its submission: the answer times claimed can't add up to
 * more than that.
 */
export function scoreRun(rounds: DealtRound[], answers: unknown, wallMs: number): Verdict {
  if (!Array.isArray(answers) || answers.length === 0 || answers.length > rounds.length) {
    return { ok: false, reason: 'Bad answer log' };
  }
  const limit = RANKED.timePerSong * 1000;

  let lives = RANKED.maxLives;
  let streak = 0;
  let misses = 0;
  let base = 0;
  let claimedMs = 0;

  for (let i = 0; i < answers.length; i++) {
    if (lives <= 0) return { ok: false, reason: 'Answers after the game ended' };
    const a = answers[i] as Partial<Answer> | null;
    const round = rounds[i];
    if (
      !a ||
      !Number.isInteger(a.choice) ||
      !Number.isInteger(a.ms) ||
      a.ms! < 0 ||
      a.ms! > limit + 60_000 ||
      (a.choice !== -1 && !round.options.includes(a.choice!))
    ) {
      return { ok: false, reason: `Bad answer for song ${i + 1}` };
    }
    const { choice, ms } = a as Answer;
    claimedMs += Math.min(ms, limit);

    if (choice === round.answer) {
      if (ms > limit + LATE_CLICK_MS) return { ok: false, reason: `Song ${i + 1} answered after time ran out` };
      streak += 1;
      base += Math.round(speedPoints(ms) * comboMultiplier(streak));
    } else {
      lives -= 1;
      streak = 0;
      misses += 1;
    }
  }

  const cleared = lives > 0;
  if (cleared && answers.length < rounds.length) return { ok: false, reason: 'Run not finished' };

  // The count-in, every answer, and the pause after each one all took real time.
  const minWall = COUNT_IN_MS + claimedMs + answers.length * FEEDBACK_MS - WALL_CLOCK_TOLERANCE_MS;
  if (wallMs < minWall) return { ok: false, reason: 'Run was faster than it could have been played' };
  if (wallMs > RUN_TTL_MS) return { ok: false, reason: 'Run expired' };

  let score = base;
  if (cleared) {
    score += CLEAR_BONUS + lives * LIFE_BONUS;
    if (misses === 0) score += PERFECT_BONUS;
  }
  return { ok: true, score, cleared };
}
