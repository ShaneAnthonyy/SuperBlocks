import { ArrowLeft, Clock, Home, Volume2, VolumeX } from 'lucide-react';
import type { BlockColor, DifficultyTier } from '../../types/game';
import { TOTAL_LEVELS } from '../../engine/levels';
import { BLOCK_COLOR_STYLES, formatDuration } from '../../utils/colors';

interface GameHeaderProps {
  levelNumber: number;
  difficulty: DifficultyTier;
  colorsUsed: readonly BlockColor[];
  filledCells: number;
  totalCells: number;
  progressPercent: number;
  elapsedSeconds: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBackToLevels: () => void;
  onGoHome: () => void;
}

export function GameHeader({
  levelNumber,
  difficulty,
  colorsUsed,
  filledCells,
  totalCells,
  progressPercent,
  elapsedSeconds,
  soundEnabled,
  onToggleSound,
  onBackToLevels,
  onGoHome,
}: GameHeaderProps) {
  return (
    <header className="glass-panel w-full rounded-3xl p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Navigation + Level Identity */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onBackToLevels}
            aria-label="Back to Levels"
            className="glass-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#EEF1F6] transition"
          >
            <ArrowLeft className="h-4 w-4 text-[#8FB4E3]" />
            <span className="hidden sm:inline">Levels</span>
          </button>

          <button
            type="button"
            onClick={onGoHome}
            aria-label="Home"
            title="Home"
            className="glass-btn inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#8FB4E3] transition hover:text-[#EEF1F6]"
          >
            <Home className="h-4 w-4" />
          </button>

          <div className="ml-1">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-[#EEF1F6]">
                Level {levelNumber}
                <span className="text-sm font-medium text-[#8793A8]"> / {TOTAL_LEVELS}</span>
              </h1>
              <span className="glass-subcard rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-[#8FB4E3]">
                {difficulty}
              </span>
            </div>
          </div>
        </div>

        {/* Color Indicators + Timer + Sound */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div
            className="glass-subcard flex items-center gap-1.5 rounded-xl px-2.5 py-1.5"
            title={`${colorsUsed.length} color${colorsUsed.length > 1 ? 's' : ''} active`}
          >
            <span className="text-[11px] font-medium text-[#8793A8]">
              {colorsUsed.length} {colorsUsed.length === 1 ? 'Color' : 'Colors'}
            </span>
            <div className="flex items-center gap-1">
              {colorsUsed.map((color) => {
                const c = BLOCK_COLOR_STYLES[color];
                return (
                  <span
                    key={color}
                    title={c.name}
                    className={`h-3 w-3 rounded-full ${c.badgeBg} ring-2 ring-[#0C1B33]`}
                  />
                );
              })}
            </div>
          </div>

          <div className="glass-subcard inline-flex h-9 items-center gap-1.5 rounded-xl px-3 font-mono text-xs sm:text-sm font-semibold text-[#EEF1F6]">
            <Clock className="h-3.5 w-3.5 text-[#8FB4E3]" />
            <span>{formatDuration(elapsedSeconds)}</span>
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            title={soundEnabled ? 'Sound On' : 'Sound Off'}
            className="glass-btn inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#8FB4E3] transition hover:text-[#EEF1F6]"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#8793A8]" />
            )}
          </button>
        </div>
      </div>

      {/* Target Coverage Progress Bar */}
      <div className="mt-3">
        <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-[#8793A8]">
          <span>Target Coverage</span>
          <span className="font-semibold text-[#EEF1F6]">
            {filledCells} / {totalCells} cells ({progressPercent}%)
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0C1B33]/65 p-0.5 ring-1 ring-[#EEF1F6]/15">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#8FB4E3] to-[#EEF1F6] transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </header>
  );
}
