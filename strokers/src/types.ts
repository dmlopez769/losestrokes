export interface Song {
  trackId: number;
  trackName: string;
  artistName: string;
  previewUrl: string;
  collectionName: string;
  artworkUrl100: string;
}

export interface GameSettings {
  songCount: number;
  timePerSong: number; // in seconds
  maxLives: number;
}

export interface ScoreEntry {
  id: string;
  name: string; // 3 chars
  score: number;
  date: number; // timestamp
}

export type GameState = 'menu' | 'playing' | 'gameover' | 'leaderboard';

/** One round of a ranked run, as the server dealt it. `options` includes `song`. */
export interface DealtRound {
  song: Song;
  options: Song[];
}

/** A ranked run dealt by the start-run Edge Function. */
export interface DealtRun {
  runId: string;
  rounds: DealtRound[];
}

/** One answer in a run's log: the track picked (-1 = time ran out) and how long it took. */
export interface RunAnswer {
  choice: number;
  ms: number;
}
