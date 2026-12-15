// Deals a ranked run: picks the songs and the options for each round, keeps the
// right answers in the database, and returns the run to the player. Only runs
// dealt here can be submitted to the leaderboard.

import { admin, corsHeaders, fail, ipHash, json } from '../_shared/http.ts';
import { DealtRound, RANKED } from '../_shared/rules.ts';

const ITUNES_API = 'https://itunes.apple.com/search?term=the+strokes&entity=song&limit=200';
const CATALOG_TTL_MS = 60 * 60 * 1000;
/** Ranked runs one IP can start in RATE_WINDOW. A run takes at least ~20 seconds. */
const RATE_LIMIT = 15;
const RATE_WINDOW = '5 minutes';

interface Song {
  trackId: number;
  trackName: string;
  artistName: string;
  previewUrl: string;
  collectionName: string;
  artworkUrl100: string;
}

let catalog: { songs: Song[]; at: number } | null = null;

/** The same song list the game builds in src/utils/api.ts, cached per instance. */
async function getCatalog(): Promise<Song[]> {
  if (catalog && Date.now() - catalog.at < CATALOG_TTL_MS) return catalog.songs;
  const res = await fetch(ITUNES_API);
  if (!res.ok) throw new Error(`iTunes returned ${res.status}`);
  const data = await res.json();
  const songs: Song[] = data.results
    // deno-lint-ignore no-explicit-any
    .filter((item: any) => item.artistName === 'The Strokes' && item.previewUrl && item.trackName)
    // deno-lint-ignore no-explicit-any
    .map((item: any) => ({
      trackId: item.trackId,
      trackName: item.trackName,
      artistName: item.artistName,
      previewUrl: item.previewUrl,
      collectionName: item.collectionName,
      artworkUrl100: item.artworkUrl100,
    }));
  const unique = Array.from(new Map(songs.map((s) => [s.trackName.toLowerCase(), s])).values());
  catalog = { songs: unique, at: Date.now() };
  return unique;
}

/** Fisher–Yates with crypto randomness: the deal can't be predicted. */
function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail(405, 'Use POST');

  const db = admin();
  const ip = await ipHash(req);

  if (ip) {
    const { count, error } = await db
      .from('runs')
      .select('id', { count: 'exact', head: true })
      .eq('ip_hash', ip)
      .gt('created_at', new Date(Date.now() - 5 * 60 * 1000).toISOString());
    if (error) return fail(500, 'Could not start a run');
    if ((count ?? 0) >= RATE_LIMIT) return fail(429, `Too many runs, try again in ${RATE_WINDOW}`);
  }

  let songs: Song[];
  try {
    songs = await getCatalog();
  } catch (e) {
    console.error('Song catalog unavailable', e);
    return fail(502, 'Could not load songs');
  }
  if (songs.length < RANKED.songCount + RANKED.optionCount - 1) return fail(502, 'Not enough songs');

  const picked = shuffle(songs).slice(0, RANKED.songCount);
  const rounds = picked.map((song) => {
    const distractors = shuffle(songs.filter((s) => s.trackId !== song.trackId)).slice(0, RANKED.optionCount - 1);
    return { song, options: shuffle([song, ...distractors]) };
  });
  const stored: DealtRound[] = rounds.map((r) => ({
    answer: r.song.trackId,
    options: r.options.map((o) => o.trackId),
  }));

  // Timestamps come from this function's clock, the same one submit-score uses.
  const { data, error } = await db
    .from('runs')
    .insert({ ip_hash: ip, rounds: stored, created_at: new Date().toISOString() })
    .select('id')
    .single();
  if (error || !data) {
    console.error('Could not save run', error);
    return fail(500, 'Could not start a run');
  }

  // Housekeeping: runs past their time are no use to anyone.
  await db.from('runs').delete().lt('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

  return json({ runId: data.id, rounds });
});
