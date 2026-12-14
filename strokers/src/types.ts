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
