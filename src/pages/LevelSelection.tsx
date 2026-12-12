import { useState } from 'react';
import { ArrowLeft, LockKeyhole, RotateCcw } from 'lucide-react';
import type { PlayerProgress } from '../types/game';
import { ALL_COLORS, COLOR_BANDS, LEVELS, TOTAL_LEVELS } from '../engine/levels';
import { BLOCK_COLOR_STYLES } from '../utils/colors';
import { LevelCard } from '../components/LevelCard/LevelCard';

interface LevelSelectionProps {
  progress: PlayerProgress;
  savedLevelProgress: Record<number, number>;
  onSelectLevel: (levelNumber: number) => void;
  onStartColorLockLab: (sampleLevel: number) => void;
  onBackHome: () => void;
  onResetProgress: () => void;
}

export function LevelSelection({
  progress,
  savedLevelProgress,
  onSelectLevel,
  onStartColorLockLab,
  onBackHome,
  onResetProgress,
}: LevelSelectionProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-[#052131]/76 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-5 sm:px-6 sm:py-8">
        {/* Minimalist Hardware Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackHome}
              aria-label="Back to Home"
              className="hw-key inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-[#EEF7FB]"
            >
              <ArrowLeft className="h-4 w-4 text-[#C9DFEA]" />
              <span>Stage</span>
            </button>

            <div>
              <p className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C9DFEA]/80">
                SB-08 // CAMPAIGN MATRIX
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#EEF7FB]">
                40 Levels
                <span className="font-mono-tech ml-2.5 text-sm font-medium text-[#C9DFEA]/65">
                  {progress.totalCompletedLevels}/{TOTAL_LEVELS}
                </span>
              </h1>
            </div>
          </div>

          {progress.totalAttempts > 0 &&
            (confirmReset ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                  }}
                  className="rounded-xl bg-[#FF4F31] px-3 py-2 text-xs font-bold text-[#EEF7FB] hover:brightness-110"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="hw-key rounded-xl px-3 py-2 text-xs font-semibold text-[#EEF7FB]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                aria-label="Reset progress"
                className="hw-key inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#C9DFEA]/70 hover:text-[#FF4F31]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            ))}
        </header>

        {/* Instant Color-Lock Lab Quick-Try Strip */}
        <section className="hud-capsule flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF4F31]/15 text-[#FF4F31] ring-1 ring-[#FF4F31]/35">
              <LockKeyhole className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-[#EEF7FB]">Color-Lock Lab</p>
              <p className="text-[11px] text-[#C9DFEA]/70">
                Jump straight into Color-Lock LED puzzles at any color tier
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: '2-Color', sampleLevel: 14, count: 2 },
              { label: '3-Color', sampleLevel: 24, count: 3 },
              { label: '4-Color', sampleLevel: 35, count: 4 },
            ].map((tier) => (
              <button
                key={tier.label}
                type="button"
                onClick={() => onStartColorLockLab(tier.sampleLevel)}
                className="hw-key inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#EEF7FB]"
              >
                <span className="flex items-center gap-0.5">
                  {ALL_COLORS.slice(0, tier.count).map((c) => (
                    <span
                      key={c}
                      className={`h-2 w-2 rounded-full ${BLOCK_COLOR_STYLES[c].badgeBg}`}
                    />
                  ))}
                </span>
                <span>{tier.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* 4 Color Progression Bands */}
        <div className="flex flex-col gap-4 pb-6">
          {COLOR_BANDS.map((band) => {
            const [start, end] = band.range;
            const bandLevels = LEVELS.slice(start - 1, end);
            const bandCompletedCount = bandLevels.filter(
              (lvl) => progress.levelStats[lvl.levelNumber]?.completed
            ).length;
            const bandPreviewColors = ALL_COLORS.slice(0, band.colorCount);

            return (
              <section key={band.id} className="hud-capsule rounded-3xl p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono-tech text-xs font-bold text-[#EEF7FB]">
                      {String(start).padStart(2, '0')}–{String(end).padStart(2, '0')}
                    </span>
                    <span className="flex items-center gap-1">
                      {bandPreviewColors.map((color) => (
                        <span
                          key={color}
                          className={`h-2 w-2 rounded-full ${BLOCK_COLOR_STYLES[color].badgeBg}`}
                        />
                      ))}
                    </span>
                    <span className="text-xs font-semibold text-[#C9DFEA]">{band.label}</span>
                    <span className="hidden sm:inline text-xs text-[#C9DFEA]/60">
                      · {band.difficulty}
                    </span>
                  </div>

                  <span className="font-mono-tech text-[11px] font-semibold text-[#C9DFEA]/65">
                    {bandCompletedCount}/{bandLevels.length}
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {bandLevels.map((config) => {
                    const unlocked = config.levelNumber <= progress.highestUnlockedLevel;
                    const stats = progress.levelStats[config.levelNumber];
                    const isActive =
                      config.levelNumber === progress.highestUnlockedLevel && !stats?.completed;
                    const savedPct =
                      unlocked && Object.prototype.hasOwnProperty.call(savedLevelProgress, config.levelNumber)
                        ? savedLevelProgress[config.levelNumber]
                        : null;

                    return (
                      <LevelCard
                        key={config.levelNumber}
                        config={config}
                        stats={stats}
                        unlocked={unlocked}
                        isActive={isActive}
                        savedProgressPercent={savedPct}
                        onSelect={onSelectLevel}
                      />
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
