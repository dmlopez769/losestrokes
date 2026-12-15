import { createClient, FunctionsHttpError, SupabaseClient } from '@supabase/supabase-js';
import { DealtRun, ScoreEntry } from '../types';
import { RunResult } from './scoring';

/**
 * The high-score table. Scores go to the global Supabase leaderboard when it's
 * configured (REACT_APP_SUPABASE_URL / REACT_APP_SUPABASE_ANON_KEY) and
 * reachable; otherwise they fall back to this browser's localStorage.
 *
 * Ranked scores can't be written to the database directly. A ranked run is
 * dealt by the start-run Edge Function, and submit-score replays its answers
 * to work out and save the score (see supabase/functions).
 */

export const TABLE_SIZE = 10;

const SUPABASE_URL = process.env.REACT_APP_SUPABASE_URL;
const SUPABASE_KEY = process.env.REACT_APP_SUPABASE_ANON_KEY;

const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } }) : null;

/** Whether this build talks to the global leaderboard at all. */
export const hasGlobalBoard = supabase !== null;

interface ScoreRow {
  id: number;
  name: string;
  score: number;
  created_at: string;
}

const fromRow = (r: ScoreRow): ScoreEntry => ({
  id: String(r.id),
  name: r.name,
  score: r.score,
  date: Date.parse(r.created_at),
});

// —— Local fallback ——
// v2: the points system changed, so old scores aren't comparable.
const STORAGE_KEY = 'the_strokes_game_leaderboard_v2';

const getLocal = (): ScoreEntry[] => {
  const data = localStorage.getItem(STORAGE_KEY);
  if (!data) return [];
  try {
    return JSON.parse(data);
  } catch (e) {
    return [];
  }
};

const saveLocal = (name: string, score: number): SubmitResult => {
  const entry: ScoreEntry = { id: `local-${Date.now()}`, name, score, date: Date.now() };
  const all = [...getLocal(), entry].sort((a, b) => b.score - a.score || a.date - b.date);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all.slice(0, TABLE_SIZE)));
  const i = all.indexOf(entry);
  return { entry, rank: i + 1, source: 'local' };
};

/** Would this score make this browser's own top 10? */
export const makesLocalBoard = (score: number) => {
  const local = getLocal();
  return score > 0 && (local.length < TABLE_SIZE || score > local[local.length - 1].score);
};

// —— Public API ——

export type BoardSource = 'global' | 'local';

export interface Board {
  scores: ScoreEntry[];
  source: BoardSource;
}

/** The top 10: global if it can be reached, else this browser's. */
export async function fetchBoard(): Promise<Board> {
  if (supabase) {
    const { data, error } = await supabase
      .from('scores')
      .select('id, name, score, created_at')
      .order('score', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(TABLE_SIZE)
      // Fail fast to the local board rather than retrying while the player waits.
      .retry(false);
    if (!error && data) return { scores: (data as ScoreRow[]).map(fromRow), source: 'global' };
    console.warn('Global leaderboard unavailable, showing local scores', error);
  }
  return { scores: getLocal(), source: 'local' };
}

export interface SubmitResult {
  entry: ScoreEntry;
  /** 1-based position on the board it was saved to. */
  rank: number;
  source: BoardSource;
  /** Set when the global save failed and the score was kept locally instead. */
  error?: string;
}

/** The message an Edge Function sent back with its error, if any. */
async function functionError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const body = await error.context.json();
      if (body?.error) return body.error;
    } catch {}
  }
  return 'Could not reach the leaderboard';
}

/**
 * Asks the server to deal a ranked run. Null when there's no global board or
 * it can't be reached: the run is then played on local songs and saved locally.
 */
export async function startRankedRun(): Promise<DealtRun | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.functions.invoke<DealtRun>('start-run', { method: 'POST' });
  if (!error && data?.runId && Array.isArray(data.rounds)) return data;
  console.warn('Could not start a ranked run online, playing offline', await functionError(error));
  return null;
}

export async function submitScore(name: string, result: RunResult): Promise<SubmitResult> {
  if (supabase && result.proof) {
    const { data, error } = await supabase.functions.invoke<{ entry: ScoreRow; rank: number }>('submit-score', {
      body: { runId: result.proof.runId, name, answers: result.proof.answers },
    });
    if (!error && data?.entry) return { entry: fromRow(data.entry), rank: data.rank, source: 'global' };
    const message = await functionError(error);
    console.warn('Could not save score globally, saving locally', message);
    return { ...saveLocal(name, result.total), error: message };
  }
  if (supabase) {
    // The run was played offline, so the server has nothing to check it against.
    return { ...saveLocal(name, result.total), error: 'Played offline' };
  }
  return saveLocal(name, result.total);
}

/** Calls `onChange` whenever someone, anywhere, posts a new score. Returns an unsubscribe. */
export function subscribeToScores(onChange: () => void): () => void {
  const client = supabase;
  if (!client) return () => {};
  const channel = client
    .channel('scores-live')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'scores' }, () => onChange())
    .subscribe();
  return () => {
    client.removeChannel(channel);
  };
}
