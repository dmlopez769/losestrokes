import { assertEquals } from 'jsr:@std/assert@1';
import { Answer, COUNT_IN_MS, DealtRound, FEEDBACK_MS, RANKED, RUN_TTL_MS, scoreRun } from './rules.ts';

// Ten rounds; the right answer is always 100 + i, with three wrong ones beside it.
const rounds: DealtRound[] = Array.from({ length: RANKED.songCount }, (_, i) => ({
  answer: 100 + i,
  options: [100 + i, 200 + i, 300 + i, 400 + i],
}));
const right = (ms: number) => (_: unknown, i: number): Answer => ({ choice: 100 + i, ms });
const plenty = 10 * 60 * 1000;

Deno.test('a perfect instant run scores the 25,500 maximum', () => {
  const answers = rounds.map(right(0));
  assertEquals(scoreRun(rounds, answers, plenty), { ok: true, score: 25_500, cleared: true });
});

Deno.test('matches the client formula for a mixed run', () => {
  // 1s answers (676 pts) with one miss on song 3 that resets the combo.
  const answers = rounds.map(right(1000));
  answers[2] = { choice: 200 + 2, ms: 1500 };
  // Combo: 1, 1.25 | miss | 1, 1.25, 1.5, 1.75, 2, 2, 2
  const mults = [1, 1.25, 1, 1.25, 1.5, 1.75, 2, 2, 2];
  const base = mults.reduce((s, m) => s + Math.round(676 * m), 0);
  assertEquals(scoreRun(rounds, answers, plenty), { ok: true, score: base + 2000 + 2 * 1000, cleared: true });
});

Deno.test('a run that loses all lives ends there', () => {
  const answers: Answer[] = [
    { choice: 100, ms: 500 }, // right
    { choice: -1, ms: 5016 }, // time ran out
    { choice: 202, ms: 900 }, // wrong
    { choice: 303, ms: 700 }, // wrong: last life gone
  ];
  const v = scoreRun(rounds, answers, plenty);
  assertEquals(v.ok, true);
  if (v.ok) assertEquals(v.cleared, false);
  // One answer more after the last life is lost is rejected.
  assertEquals(scoreRun(rounds, [...answers, { choice: 104, ms: 100 }], plenty).ok, false);
});

Deno.test('rejects unfinished runs, bad choices and late answers', () => {
  assertEquals(scoreRun(rounds, rounds.slice(0, 5).map(right(500)), plenty).ok, false);
  assertEquals(scoreRun(rounds, [], plenty).ok, false);
  assertEquals(scoreRun(rounds, 'nope', plenty).ok, false);
  const bad = rounds.map(right(500));
  bad[4] = { choice: 999, ms: 500 };
  assertEquals(scoreRun(rounds, bad, plenty).ok, false);
  const late = rounds.map(right(500));
  late[4] = { choice: 104, ms: 6000 };
  assertEquals(scoreRun(rounds, late, plenty).ok, false);
  const fractional = rounds.map(right(500.5));
  assertEquals(scoreRun(rounds, fractional, plenty).ok, false);
});

Deno.test('rejects runs submitted faster than they could be played', () => {
  const answers = rounds.map(right(2000));
  const minimum = COUNT_IN_MS + 10 * 2000 + 10 * FEEDBACK_MS;
  assertEquals(scoreRun(rounds, answers, minimum).ok, true);
  assertEquals(scoreRun(rounds, answers, 5000).ok, false);
  assertEquals(scoreRun(rounds, answers, RUN_TTL_MS + 1).ok, false);
});
