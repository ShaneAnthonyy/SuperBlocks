import { useState } from 'react';
import { ArrowLeft, CheckCircle2, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProgress } from '../types/game';
import { ALL_COLORS, COLOR_BANDS, LEVELS, TOTAL_LEVELS } from '../engine/levels';
import { BLOCK_COLOR_STYLES } from '../utils/colors';
import { LevelCard } from '../components/LevelCard/LevelCard';

interface LevelSelectionProps {
  progress: PlayerProgress;
  onSelectLevel: (levelNumber: number) => void;
  onBackHome: () => void;
  onResetProgress: () => void;
}

export function LevelSelection({
  progress,
  onSelectLevel,
  onBackHome,
  onResetProgress,
}: LevelSelectionProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const overallPercent = Math.round((progress.totalCompletedLevels / TOTAL_LEVELS) * 100);

  return (
    <div className="glass-backdrop min-h-screen w-full px-3 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        {/* Top Bar */}
        <header className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackHome}
              className="glass-btn inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs sm:text-sm font-semibold text-[#EEF1F6] transition"
            >
              <ArrowLeft className="h-4 w-4 text-[#8FB4E3]" />
              <span>Home</span>
            </button>

            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#EEF1F6]">
                Select Level
              </h1>
              <p className="text-xs text-[#8793A8]">
                40 progressive levels across 4 color tiers — every run generates a fresh puzzle.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="glass-subcard flex items-center gap-2 rounded-2xl px-3.5 py-2">
              <Trophy className="h-4 w-4 text-[#8FB4E3]" />
              <span className="text-xs sm:text-sm font-bold text-[#EEF1F6]">
                {progress.totalCompletedLevels}
                <span className="font-medium text-[#8793A8]"> / {TOTAL_LEVELS}</span>
              </span>
            </div>

            {progress.totalAttempts > 0 && (
              confirmReset ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onResetProgress();
                      setConfirmReset(false);
                    }}
                    className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-500"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="glass-btn rounded-xl px-2.5 py-2 text-xs font-semibold text-[#EEF1F6]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  title="Reset saved progress"
                  aria-label="Reset saved progress"
                  className="glass-btn inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#8793A8] transition hover:!border-rose-400/50 hover:text-rose-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Reset</span>
                </button>
              )
            )}
          </div>
        </header>

        {/* Overall Progress Card */}
        <section className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <div className="flex items-center gap-2 font-semibold text-[#EEF1F6]">
              <CheckCircle2 className="h-4 w-4 text-[#8FB4E3]" />
              <span>Overall Campaign Progress</span>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#8793A8]">
              <span>
                Highest Unlocked:{' '}
                <strong className="text-[#8FB4E3]">Level {progress.highestUnlockedLevel}</strong>
              </span>
              <span>
                Attempts: <strong className="text-[#EEF1F6]">{progress.totalAttempts}</strong>
              </span>
              <span className="font-bold text-[#EEF1F6]">{overallPercent}%</span>
            </div>
          </div>

          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#0C1B33]/65 p-0.5 ring-1 ring-[#EEF1F6]/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#8FB4E3] to-[#EEF1F6] transition-all duration-300"
              style={{ width: `${overallPercent}%` }}
            />
          </div>
        </section>

        {/* 4 Color Progression Bands */}
        <div className="flex flex-col gap-5">
          {COLOR_BANDS.map((band) => {
            const [start, end] = band.range;
            const bandLevels = LEVELS.slice(start - 1, end);
            const bandCompletedCount = bandLevels.filter(
              (lvl) => progress.levelStats[lvl.levelNumber]?.completed
            ).length;
            const bandPreviewColors = ALL_COLORS.slice(0, band.colorCount);

            return (
              <section
                key={band.id}
                className="glass-panel rounded-3xl p-4 sm:p-5"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base sm:text-lg font-bold text-[#EEF1F6]">
                        Levels {start}–{end}
                      </h2>
                      <span className="glass-subcard inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold text-[#EEF1F6]">
                        <span className="flex items-center gap-1">
                          {bandPreviewColors.map((color) => (
                            <span
                              key={color}
                              className={`h-2.5 w-2.5 rounded-full ${BLOCK_COLOR_STYLES[color].badgeBg}`}
                            />
                          ))}
                        </span>
                        <span>{band.label}</span>
                      </span>
                      <span className="rounded-full border border-[#8FB4E3]/30 bg-[#8FB4E3]/15 px-2.5 py-0.5 text-xs font-semibold text-[#8FB4E3]">
                        {band.difficulty}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#8793A8]">{band.description}</p>
                  </div>

                  <span className="glass-subcard rounded-xl px-3 py-1.5 text-xs font-semibold text-[#EEF1F6]">
                    {bandCompletedCount} / {bandLevels.length} done
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {bandLevels.map((config) => {
                    const unlocked = config.levelNumber <= progress.highestUnlockedLevel;
                    const stats = progress.levelStats[config.levelNumber];
                    const isActive =
                      config.levelNumber === progress.highestUnlockedLevel && !stats?.completed;

                    return (
                      <LevelCard
                        key={config.levelNumber}
                        config={config}
                        stats={stats}
                        unlocked={unlocked}
                        isActive={isActive}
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
