import { ScoreEntry } from '../types';

// v2: the points system changed, so old scores aren't comparable.
const STORAGE_KEY = 'the_strokes_game_leaderboard_v2';

export const getLeaderboard = (): ScoreEntry[] => {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) return [];
    try {
        return JSON.parse(data);
    } catch (e) {
        return [];
    }
};

export const saveScore = (entry: ScoreEntry) => {
    const current = getLeaderboard();
    const updated = [...current, entry]
        .sort((a, b) => b.score - a.score) // Sort descending
        .slice(0, 10); // Keep top 10

    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
};
