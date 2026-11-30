import { ArrowRight, Clock, Grid, Layers, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { TOTAL_LEVELS } from '../../engine/levels';
import { formatDuration } from '../../utils/colors';

interface LevelCompletedModalProps {
  levelNumber: number;
  elapsedSeconds: number;
  bestTimeSeconds: number | null;
  movesCount: number;
  hintsUsed: number;
  onNextLevel: () => void;
  onReplay: () => void;
  onBackToLevels: () => void;
}

export function LevelCompletedModal({
  levelNumber,
  elapsedSeconds,
  bestTimeSeconds,
  movesCount,
  hintsUsed,
  onNextLevel,
  onReplay,
  onBackToLevels,
}: LevelCompletedModalProps) {
  const hasNextLevel = levelNumber < TOTAL_LEVELS;
  const isNewBest = bestTimeSeconds !== null && elapsedSeconds <= bestTimeSeconds;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C1B33]/70 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-complete-title"
    >
      <div className="glass-frame animate-modal-enter w-full max-w-md overflow-hidden rounded-3xl p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -left-16 h-44 w-64 -rotate-12 rounded-full bg-gradient-to-br from-[#EEF1F6]/16 via-[#8FB4E3]/10 to-transparent blur-xl"
        />
        <div className="relative flex flex-col items-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#EEF1F6]/25 bg-[#8FB4E3]/20 shadow-[0_0_32px_rgba(143,180,227,0.3)]">
            <Trophy className="h-8 w-8 text-[#8FB4E3]" />
          </div>

          <span className="inline-flex items-center gap-1 rounded-full border border-[#8FB4E3]/35 bg-[#8FB4E3]/18 px-3 py-1 text-xs font-semibold text-[#EEF1F6]">
            <Sparkles className="h-3.5 w-3.5 text-[#8FB4E3]" />
            {hasNextLevel ? `Level ${levelNumber + 1} Unlocked` : 'All 40 Levels Mastered!'}
          </span>

          <h2
            id="level-complete-title"
            className="mt-3 font-display text-2xl font-bold text-[#EEF1F6]"
          >
            Level {levelNumber} Completed!
          </h2>
          <p className="mt-1 text-sm text-[#8793A8]">
            Every target cell covered cleanly with zero overlaps.
          </p>
        </div>

        {/* Summary Stats */}
        <div className="relative mt-5 grid grid-cols-3 gap-2.5">
          <div className="glass-subcard rounded-2xl p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-[11px] font-medium text-[#8793A8]">
              <Clock className="h-3.5 w-3.5 text-[#8FB4E3]" />
              Time
            </div>
            <p className="mt-1 font-mono text-lg font-bold text-[#EEF1F6]">
              {formatDuration(elapsedSeconds)}
            </p>
            {isNewBest && (
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[#8FB4E3]">
                Best!
              </span>
            )}
          </div>

          <div className="glass-subcard rounded-2xl p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-[11px] font-medium text-[#8793A8]">
              <Layers className="h-3.5 w-3.5 text-[#8FB4E3]" />
              Moves
            </div>
            <p className="mt-1 font-mono text-lg font-bold text-[#EEF1F6]">{movesCount}</p>
          </div>

          <div className="glass-subcard rounded-2xl p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-[11px] font-medium text-[#8793A8]">
              <Sparkles className="h-3.5 w-3.5 text-[#8FB4E3]" />
              Hints
            </div>
            <p className="mt-1 font-mono text-lg font-bold text-[#EEF1F6]">{hintsUsed}</p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="relative mt-6 flex flex-col gap-2.5">
          {hasNextLevel && (
            <button
              type="button"
              onClick={onNextLevel}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#8FB4E3] px-5 py-3 text-sm font-bold text-[#0C1B33] shadow-[0_10px_25px_rgba(143,180,227,0.3)] transition hover:bg-[#EEF1F6] active:scale-[0.99]"
            >
              <span>Next Level (Level {levelNumber + 1})</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onReplay}
              className="glass-btn inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm font-semibold text-[#EEF1F6] transition"
            >
              <RotateCcw className="h-4 w-4 text-[#8FB4E3]" />
              <span>Replay New</span>
            </button>

            <button
              type="button"
              onClick={onBackToLevels}
              className="glass-btn inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm font-semibold text-[#EEF1F6] transition"
            >
              <Grid className="h-4 w-4 text-[#8FB4E3]" />
              <span>Levels</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
