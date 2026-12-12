import { ArrowRight, Clock, Flame, Grid, Layers, RotateCcw, Star } from 'lucide-react';
import { TOTAL_LEVELS } from '../../engine/levels';
import { formatDuration } from '../../utils/colors';

interface LevelCompletedModalProps {
  levelNumber: number;
  isPracticeMode?: boolean;
  elapsedSeconds: number;
  bestTimeSeconds: number | null;
  movesCount: number;
  maxFlowStreak: number;
  earnedStars: 1 | 2 | 3;
  onNextLevel: () => void;
  onReplay: () => void;
  onBackToLevels: () => void;
}

export function LevelCompletedModal({
  levelNumber,
  isPracticeMode = false,
  elapsedSeconds,
  bestTimeSeconds,
  movesCount,
  maxFlowStreak,
  earnedStars,
  onNextLevel,
  onReplay,
  onBackToLevels,
}: LevelCompletedModalProps) {
  const hasNextLevel = !isPracticeMode && levelNumber < TOTAL_LEVELS;
  const isNewBest = !isPracticeMode && bestTimeSeconds !== null && elapsedSeconds <= bestTimeSeconds;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#041824]/58 p-4 backdrop-blur-[6px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-complete-title"
    >
      <div className="hud-capsule animate-modal-enter w-full max-w-sm rounded-[28px] p-6">
        {/* Hardware Mastery Stars */}
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex items-center gap-2" aria-label={`${earnedStars} out of 3 stars`}>
            {[1, 2, 3].map((idx) => {
              const lit = idx <= earnedStars;
              return (
                <div
                  key={idx}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-all ${
                    lit
                      ? 'border-[#FF4F31]/70 bg-[#FF4F31]/20 text-[#EEF7FB] shadow-[0_0_20px_rgba(255,79,49,0.42)]'
                      : 'border-[#C9DFEA]/16 bg-[#052131]/65 text-[#C9DFEA]/30'
                  }`}
                >
                  <Star className={`h-5 w-5 ${lit ? 'fill-[#FF4F31] text-[#FF4F31]' : ''}`} />
                </div>
              );
            })}
          </div>

          <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C9DFEA]">
            {isPracticeMode
              ? 'Color-Lock Lab Clear'
              : hasNextLevel
                ? `Level ${String(levelNumber + 1).padStart(2, '0')} Unlocked`
                : 'Campaign Complete'}
          </span>

          <h2
            id="level-complete-title"
            className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#EEF7FB]"
          >
            {isPracticeMode ? 'Pattern Locked' : `Level ${String(levelNumber).padStart(2, '0')} Clear`}
          </h2>
        </div>

        {/* Minimal Telemetry Strip */}
        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-[#C9DFEA]/15 bg-[#052131]/80 px-2.5 py-3 text-center">
            <div className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#C9DFEA]/65">
              <Clock className="h-3 w-3 text-[#C9DFEA]" />
              Time
            </div>
            <p className="font-mono-tech mt-1 text-base font-bold text-[#EEF7FB]">
              {formatDuration(elapsedSeconds)}
            </p>
            {isNewBest && (
              <span className="font-mono-tech text-[9px] font-bold uppercase tracking-widest text-[#FF4F31]">
                PB
              </span>
            )}
          </div>

          <div className="rounded-2xl border border-[#C9DFEA]/15 bg-[#052131]/80 px-2.5 py-3 text-center">
            <div className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#C9DFEA]/65">
              <Layers className="h-3 w-3 text-[#C9DFEA]" />
              Moves
            </div>
            <p className="font-mono-tech mt-1 text-base font-bold text-[#EEF7FB]">{movesCount}</p>
          </div>

          <div className="rounded-2xl border border-[#C9DFEA]/15 bg-[#052131]/80 px-2.5 py-3 text-center">
            <div className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#C9DFEA]/65">
              <Flame className="h-3 w-3 text-[#FF4F31]" />
              Flow
            </div>
            <p className="font-mono-tech mt-1 text-base font-bold text-[#EEF7FB]">
              ×{Math.max(1, maxFlowStreak)}
            </p>
          </div>
        </div>

        {/* Hardware Action Keys */}
        <div className="mt-5 flex flex-col gap-2.5">
          {hasNextLevel ? (
            <button
              type="button"
              onClick={onNextLevel}
              className="hw-key-primary inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold"
            >
              <span>Next Level ({String(levelNumber + 1).padStart(2, '0')})</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onReplay}
              className="hw-key-primary inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Generate Next Puzzle</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onReplay}
              className="hw-key inline-flex items-center justify-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-[#EEF7FB]"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#C9DFEA]" />
              <span>New Seed</span>
            </button>

            <button
              type="button"
              onClick={onBackToLevels}
              className="hw-key inline-flex items-center justify-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-[#EEF7FB]"
            >
              <Grid className="h-3.5 w-3.5 text-[#C9DFEA]" />
              <span>Levels</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
