import { Song } from '../types';

const ITUNES_API = 'https://itunes.apple.com/search?term=the+strokes&entity=song&limit=200';

export const fetchSongs = async (): Promise<Song[]> => {
    try {
        const response = await fetch(ITUNES_API);
        if (!response.ok) {
            throw new Error('Failed to fetch songs');
        }
        const data = await response.json();

        // Filter and map results
        const songs: Song[] = data.results
            .filter((item: any) =>
                item.artistName === 'The Strokes' &&
                item.previewUrl &&
                item.trackName
            )
            .map((item: any) => ({
                trackId: item.trackId,
                trackName: item.trackName,
                artistName: item.artistName,
                previewUrl: item.previewUrl,
                collectionName: item.collectionName,
                artworkUrl100: item.artworkUrl100
            }));

        // Remove duplicates (same song name)
        const uniqueSongs = Array.from(new Map(songs.map(s => [s.trackName.toLowerCase(), s])).values());

        return uniqueSongs;
    } catch (error) {
        console.error('Error fetching songs:', error);
        return [];
    }
};

export const getRandomSongs = (allSongs: Song[], count: number): Song[] => {
    const shuffled = [...allSongs].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, count);
};

export const getDistractors = (allSongs: Song[], correctSong: Song, count: number): Song[] => {
    const otherSongs = allSongs.filter(s => s.trackId !== correctSong.trackId);
    const shuffled = otherSongs.sort(() => 0.5 - Math.random());
    return shuffled.slice(0, count);
};
