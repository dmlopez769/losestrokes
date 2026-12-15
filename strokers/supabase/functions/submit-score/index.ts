// Takes a finished ranked run and the player's initials, replays the run's
// answers against the songs start-run dealt, and saves the score the server
// works out. The client never sends a score.

import { admin, corsHeaders, fail, json } from '../_shared/http.ts';
import { DealtRound, scoreRun } from '../_shared/rules.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail(405, 'Use POST');

  let body: { runId?: unknown; name?: unknown; answers?: unknown };
  try {
    body = await req.json();
  } catch {
    return fail(400, 'Bad request');
  }
  const { runId, name, answers } = body;
  if (typeof runId !== 'string' || !UUID.test(runId)) return fail(400, 'Bad run');
  if (typeof name !== 'string' || !/^[A-Z]{3}$/.test(name)) return fail(400, 'Initials must be three letters');

  const db = admin();

  // Initials on the blocklist would burn the run below, so check them first.
  const { data: allowed, error: nameError } = await db.rpc('scores_name_allowed', { n: name });
  if (nameError) return fail(500, 'Could not save the score');
  if (!allowed) return fail(400, "Those initials aren't allowed");

  // Claim the run. Only one request can flip submitted_at, so a run counts once,
  // and a rejected run can't be retried with a tweaked log.
  const submittedAt = new Date();
  const { data: run, error: claimError } = await db
    .from('runs')
    .update({ submitted_at: submittedAt.toISOString() })
    .eq('id', runId)
    .is('submitted_at', null)
    .select('rounds, created_at')
    .maybeSingle();
  if (claimError) return fail(500, 'Could not save the score');
  if (!run) return fail(409, 'This run was already submitted or has expired');

  const wallMs = submittedAt.getTime() - Date.parse(run.created_at);
  const verdict = scoreRun(run.rounds as DealtRound[], answers, wallMs);
  if (!verdict.ok) {
    console.warn('Rejected run', runId, verdict.reason);
    return fail(422, `Score not verified: ${verdict.reason}`);
  }
  if (verdict.score <= 0) return fail(422, 'No points to save');

  const { data: entry, error: insertError } = await db
    .from('scores')
    .insert({ name, score: verdict.score })
    .select('id, name, score, created_at')
    .single();
  if (insertError || !entry) {
    console.error('Could not save score', insertError);
    return fail(500, 'Could not save the score');
  }

  // Rank = everyone strictly ahead, plus earlier ties, plus one.
  const [ahead, earlierTies] = await Promise.all([
    db.from('scores').select('id', { count: 'exact', head: true }).gt('score', entry.score),
    db
      .from('scores')
      .select('id', { count: 'exact', head: true })
      .eq('score', entry.score)
      .lt('created_at', entry.created_at),
  ]);
  const rank = (ahead.count ?? 0) + (earlierTies.count ?? 0) + 1;

  return json({ entry, rank });
});
