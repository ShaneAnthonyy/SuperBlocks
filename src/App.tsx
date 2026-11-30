import { useState } from 'react';
import type { AppScreen } from './types/game';
import { useProgress } from './hooks/useProgress';
import { Home } from './pages/Home';
import { LevelSelection } from './pages/LevelSelection';
import { GamePage } from './pages/Game';

export default function App() {
  const {
    progress,
    recordAttempt,
    recordCompletion,
    toggleSound,
    resetAllProgress,
    isLevelUnlocked,
  } = useProgress();

  const [screen, setScreen] = useState<AppScreen>('home');
  const [activeLevel, setActiveLevel] = useState<number>(() => progress.highestUnlockedLevel);

  const openLevel = (levelNumber: number) => {
    if (!isLevelUnlocked(levelNumber)) return;
    setActiveLevel(levelNumber);
    setScreen('game');
  };

  const handlePlayNow = () => {
    openLevel(progress.highestUnlockedLevel);
  };

  if (screen === 'home') {
    return (
      <Home
        progress={progress}
        onPlayNow={handlePlayNow}
        onOpenLevels={() => setScreen('levels')}
      />
    );
  }

  if (screen === 'levels') {
    return (
      <LevelSelection
        progress={progress}
        onSelectLevel={openLevel}
        onBackHome={() => setScreen('home')}
        onResetProgress={resetAllProgress}
      />
    );
  }

  return (
    <GamePage
      key={activeLevel}
      levelNumber={activeLevel}
      soundEnabled={progress.soundEnabled}
      levelStats={progress.levelStats[activeLevel]}
      onToggleSound={toggleSound}
      onAttemptStart={recordAttempt}
      onLevelComplete={recordCompletion}
      onSelectLevel={openLevel}
      onBackToLevels={() => setScreen('levels')}
      onGoHome={() => setScreen('home')}
    />
  );
}
