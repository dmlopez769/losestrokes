import React, { useState, useEffect, useRef } from 'react';
import { Song, GameSettings } from '../types';
import { getRandomSongs, getDistractors } from '../utils/api';

interface GameProps {
    allSongs: Song[];
    settings: GameSettings;
    onGameOver: (score: number) => void;
    onExit: () => void;
}

export const Game: React.FC<GameProps> = ({ allSongs, settings, onGameOver, onExit }) => {
    const [gameSongs, setGameSongs] = useState<Song[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [score, setScore] = useState(0);
    const [lives, setLives] = useState(settings.maxLives);

    // Visual state for timer
    const [displayTime, setDisplayTime] = useState(settings.timePerSong);
    const [progress, setProgress] = useState(100);

    const [options, setOptions] = useState<Song[]>([]);
    const [gameState, setGameState] = useState<'loading' | 'countdown' | 'playing' | 'feedback'>('loading');
    const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const [startCountdown, setStartCountdown] = useState(3);

    const audioRef = useRef<HTMLAudioElement | null>(null);
    const rafRef = useRef<number | null>(null);
    const startTimeRef = useRef<number | null>(null);
    const durationRef = useRef(settings.timePerSong * 1000);

    // Initialize game
    useEffect(() => {
        if (allSongs.length > 0) {
            const selected = getRandomSongs(allSongs, settings.songCount);
            setGameSongs(selected);
            setGameState('countdown');
        }
    }, [allSongs, settings.songCount]);

    // Start Countdown Logic
    useEffect(() => {
        if (gameState === 'countdown') {
            if (startCountdown > 0) {
                const timer = setTimeout(() => setStartCountdown(c => c - 1), 1000);
                return () => clearTimeout(timer);
            } else {
                setGameState('playing');
            }
        }
    }, [gameState, startCountdown]);

    // Setup current round options
    useEffect(() => {
        if (gameSongs.length > 0 && currentIndex < gameSongs.length) {
            const current = gameSongs[currentIndex];
            const distractors = getDistractors(allSongs, current, 3);
            const allOptions = [...distractors, current].sort(() => 0.5 - Math.random());
            setOptions(allOptions);

            // Reset timer visuals
            setDisplayTime(settings.timePerSong);
            setProgress(100);
            setFeedback(null);
            setSelectedId(null);

            // Reset refs
            startTimeRef.current = null;
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
        }
    }, [currentIndex, gameSongs, allSongs, settings.timePerSong]);

    // Audio & Timer Logic
    useEffect(() => {
        const audio = audioRef.current;
        if (!audio) return;

        const handlePlay = () => {
            if (gameState !== 'playing') return;

            startTimeRef.current = Date.now();
            durationRef.current = settings.timePerSong * 1000;

            const tick = () => {
                if (!startTimeRef.current) return;

                const elapsed = Date.now() - startTimeRef.current;
                const remaining = Math.max(0, durationRef.current - elapsed);

                // Update visuals
                setDisplayTime(Math.ceil(remaining / 1000));
                setProgress((remaining / durationRef.current) * 100);

                if (remaining <= 0) {
                    handleGuess(-1); // Time's up
                } else {
                    rafRef.current = requestAnimationFrame(tick);
                }
            };

            rafRef.current = requestAnimationFrame(tick);
        };

        if (gameState === 'playing' && gameSongs[currentIndex]) {
            audio.src = gameSongs[currentIndex].previewUrl;
            audio.addEventListener('play', handlePlay);
            audio.play().catch(e => console.log('Audio play failed', e));
        } else {
            audio.pause();
            audio.removeEventListener('play', handlePlay);
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
        }

        return () => {
            audio.removeEventListener('play', handlePlay);
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gameState, currentIndex, gameSongs, settings.timePerSong]);

    const handleGuess = (trackId: number) => {
        if (gameState !== 'playing') return;

        // Stop timer immediately
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        if (audioRef.current) audioRef.current.pause();

        const current = gameSongs[currentIndex];
        const isCorrect = trackId === current.trackId;

        setSelectedId(trackId);
        setGameState('feedback');

        if (isCorrect) {
            // Calculate score based on precise remaining time ratio
            const remainingRatio = progress / 100;
            const timeBonus = Math.floor(remainingRatio * settings.timePerSong * 10);
            setScore(s => s + timeBonus + 100);
            setFeedback('correct');
        } else {
            setLives(l => l - 1);
            setFeedback('wrong');
        }

        // Buffer before next song
        setTimeout(() => {
            if (!isCorrect && lives <= 1) {
                onGameOver(score);
            } else if (currentIndex >= gameSongs.length - 1) {
                // Add score for last round if correct
                // (Already added above, just passing total score)
                onGameOver(score + (isCorrect ? Math.floor((progress / 100) * settings.timePerSong * 10) + 100 : 0));
            } else {
                setCurrentIndex(i => i + 1);
                setGameState('playing');
            }
        }, 2000);
    };

    if (gameState === 'loading') {
        return <div className="container">LOADING...</div>;
    }

    if (gameState === 'countdown') {
        return (
            <div className="container">
                <div className="retro-box" style={{ fontSize: '120px', border: 'none' }}>
                    {startCountdown > 0 ? startCountdown : 'GO!'}
                </div>
            </div>
        );
    }

    const currentSong = gameSongs[currentIndex];

    return (
        <div className="container" style={{ position: 'relative' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', maxWidth: '600px', marginBottom: '20px' }}>
                <div>SCORE: {score}</div>
                <div>LIVES: {'♥'.repeat(lives)}</div>
            </div>

            <div className="retro-box" style={{ position: 'relative' }}>
                <div style={{ fontSize: '48px', marginBottom: '10px' }}>
                    {displayTime}
                </div>
                <div style={{ height: '20px', background: '#333', width: '100%' }}>
                    <div
                        style={{
                            height: '100%',
                            background: '#fff',
                            width: `${progress}%`,
                            // Removed transition for smooth RAF updates
                        }}
                    />
                </div>
                <div style={{ marginTop: '10px' }}>
                    SONG {currentIndex + 1} / {gameSongs.length}
                </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', width: '100%', maxWidth: '800px' }}>
                {options.map(song => (
                    <button
                        key={song.trackId}
                        onClick={() => handleGuess(song.trackId)}
                        disabled={gameState !== 'playing'}
                        style={{
                            background:
                                gameState === 'feedback' && song.trackId === currentSong.trackId ? '#fff' :
                                    selectedId === song.trackId && feedback === 'wrong' ? '#333' : 'transparent',
                            color:
                                gameState === 'feedback' && song.trackId === currentSong.trackId ? '#000' :
                                    selectedId === song.trackId && feedback === 'wrong' ? '#fff' : 'inherit',
                            borderColor:
                                gameState === 'feedback' && song.trackId === currentSong.trackId ? '#fff' : 'inherit',
                            minHeight: '80px'
                        }}
                    >
                        {song.trackName}
                    </button>
                ))}
            </div>

            {/* Centered Popup */}
            {gameState === 'feedback' && feedback && (
                <div style={{
                    position: 'fixed',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    background: '#000',
                    border: '4px solid #fff',
                    padding: '40px',
                    zIndex: 100,
                    textAlign: 'center',
                    minWidth: '300px'
                }}>
                    <div style={{
                        fontSize: '48px',
                        marginBottom: '10px',
                        color: feedback === 'correct' ? '#fff' : '#888'
                    }}>
                        {feedback === 'correct' ? 'CORRECT!' : 'WRONG!'}
                    </div>
                    {feedback === 'correct' && (
                        <div style={{ fontSize: '24px' }}>
                            +{Math.floor((progress / 100) * settings.timePerSong * 10) + 100} PTS
                        </div>
                    )}
                </div>
            )}

            <audio ref={audioRef} />

            <button
                onClick={onExit}
                style={{ marginTop: '40px', fontSize: '16px', border: 'none', textDecoration: 'underline' }}
            >
                QUIT GAME
            </button>
        </div>
    );
};
