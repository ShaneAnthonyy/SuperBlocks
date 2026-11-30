import { Grid, Layers, Play, RotateCw, Shuffle, Sparkles, Trophy } from 'lucide-react';
import type { PlayerProgress } from '../types/game';
import { ALL_COLORS, COLOR_BANDS, TOTAL_LEVELS } from '../engine/levels';
import { BLOCK_COLOR_STYLES } from '../utils/colors';
import { BlockPiece } from '../components/Block/BlockPiece';

interface HomeProps {
  progress: PlayerProgress;
  onPlayNow: () => void;
  onOpenLevels: () => void;
}

export function Home({ progress, onPlayNow, onOpenLevels }: HomeProps) {
  const completionPercent = Math.round((progress.totalCompletedLevels / TOTAL_LEVELS) * 100);
  const nextLevel = progress.highestUnlockedLevel;

  return (
    <div className="glass-backdrop min-h-screen w-full px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        {/* Hero Glass Frame */}
        <section className="glass-frame overflow-hidden rounded-[32px] p-6 sm:p-10">
          {/* Decorative Glass Sheen & Light Orb */}
          <div className="pointer-events-none absolute -top-24 right-0 h-64 w-64 rounded-full bg-[#8FB4E3]/20 blur-3xl" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -left-16 h-56 w-80 -rotate-12 rounded-full bg-gradient-to-br from-[#EEF1F6]/16 via-[#8FB4E3]/8 to-transparent blur-2xl"
          />

          <div className="relative grid grid-cols-1 items-center gap-8 md:grid-cols-[1.2fr_0.8fr]">
            <div>
              <span className="glass-subcard inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-[#8FB4E3]">
                <Sparkles className="h-3.5 w-3.5" />
                Inspired by GiiKER Super Blocks
              </span>

              <h1 className="mt-4 font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#EEF1F6]">
                Super <span className="text-[#8FB4E3]">Blocks</span>
              </h1>

              <p className="mt-3 max-w-lg text-sm sm:text-base leading-relaxed text-[#EEF1F6]/80">
                Fit vibrant polyomino blocks onto the illuminated 8×8 LED target zone. Every new
                game generates a fresh, guaranteed-solvable puzzle across 40 progressive levels.
              </p>

              {/* Primary CTAs */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onPlayNow}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#EEF1F6]/55 bg-[#8FB4E3] px-6 py-3.5 text-sm sm:text-base font-bold text-[#0C1B33] shadow-[0_12px_30px_rgba(143,180,227,0.34),inset_0_1px_0_rgba(238,241,246,0.8)] transition hover:bg-[#EEF1F6] active:scale-[0.99]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>
                    {progress.totalCompletedLevels > 0
                      ? `Continue Level ${nextLevel}`
                      : 'Play Level 1'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onOpenLevels}
                  className="glass-btn inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm sm:text-base font-semibold text-[#EEF1F6] transition"
                >
                  <Grid className="h-4 w-4 text-[#8FB4E3]" />
                  <span>Level Selection</span>
                </button>
              </div>
            </div>

            {/* Tactile Mini Glass Board Showcase */}
            <div className="glass-subcard mx-auto flex w-full max-w-[240px] flex-col items-center rounded-3xl p-5 shadow-[inset_0_4px_18px_rgba(4,10,22,0.55)]">
              <div className="grid grid-cols-2 items-center justify-items-center gap-4">
                <BlockPiece shapeId="tet_l" color="blue" rotation={90} cellSize={20} gap={3} elevated />
                <BlockPiece shapeId="tet_t" color="red" rotation={180} cellSize={20} gap={3} elevated />
                <BlockPiece shapeId="tet_s" color="yellow" rotation={0} cellSize={20} gap={3} elevated />
                <BlockPiece shapeId="pent_u" color="green" rotation={0} cellSize={18} gap={3} elevated />
              </div>
              <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8793A8]">
                20 Polyomino Shapes
              </p>
            </div>
          </div>

          {/* Progress Strip */}
          <div className="glass-subcard relative mt-8 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 font-semibold text-[#EEF1F6]">
                <Trophy className="h-4 w-4 text-[#8FB4E3]" />
                <span>Your Progress</span>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#8793A8]">
                <span>
                  Completed:{' '}
                  <strong className="text-[#EEF1F6]">
                    {progress.totalCompletedLevels} / {TOTAL_LEVELS}
                  </strong>
                </span>
                <span>
                  Unlocked:{' '}
                  <strong className="text-[#8FB4E3]">Level {progress.highestUnlockedLevel}</strong>
                </span>
                <span>
                  Attempts: <strong className="text-[#EEF1F6]">{progress.totalAttempts}</strong>
                </span>
              </div>
            </div>
            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#0C1B33]/65 p-0.5 ring-1 ring-[#EEF1F6]/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#8FB4E3] to-[#EEF1F6] transition-all duration-300"
                style={{ width: `${completionPercent}%` }}
              />
            </div>
          </div>
        </section>

        {/* Highlights + Color Progression Overview */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <section className="glass-panel rounded-3xl p-5">
            <h2 className="font-display text-base font-bold text-[#EEF1F6]">How to Play</h2>
            <ul className="mt-3 space-y-2.5 text-xs sm:text-sm text-[#EEF1F6]/80">
              <li className="flex items-start gap-2.5">
                <span className="glass-subcard mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[#8FB4E3]">
                  <Layers className="h-3.5 w-3.5" />
                </span>
                <span>
                  Fill <strong className="text-[#EEF1F6]">every glowing target cell</strong> on the
                  8×8 board using all blocks in your tray with zero overlaps.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="glass-subcard mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[#8FB4E3]">
                  <RotateCw className="h-3.5 w-3.5" />
                </span>
                <span>
                  Drag blocks onto the grid or select & tap cells. Rotate pieces 90° clockwise
                  anytime using the button or{' '}
                  <kbd className="glass-subcard rounded px-1.5 py-0.5 font-mono text-[11px] text-[#8FB4E3]">
                    R
                  </kbd>
                  .
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="glass-subcard mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[#8FB4E3]">
                  <Shuffle className="h-3.5 w-3.5" />
                </span>
                <span>
                  Each new game dynamically creates a brand-new solvable target shape, position, and
                  block set.
                </span>
              </li>
            </ul>
          </section>

          <section className="glass-panel rounded-3xl p-5">
            <h2 className="font-display text-base font-bold text-[#EEF1F6]">4-Color Progression</h2>
            <div className="mt-3 space-y-2">
              {COLOR_BANDS.map((band) => {
                const colors = ALL_COLORS.slice(0, band.colorCount);
                return (
                  <div
                    key={band.id}
                    className="glass-subcard flex items-center justify-between rounded-xl px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-md bg-[#8FB4E3]/15 px-1.5 py-0.5 font-mono text-xs font-bold text-[#8FB4E3]">
                        L{band.range[0]}–{band.range[1]}
                      </span>
                      <span className="text-xs text-[#8793A8]">{band.difficulty}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-medium text-[#EEF1F6]">{band.label}</span>
                      <div className="flex items-center gap-1">
                        {colors.map((c) => (
                          <span
                            key={c}
                            className={`h-2.5 w-2.5 rounded-full ${BLOCK_COLOR_STYLES[c].badgeBg}`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
