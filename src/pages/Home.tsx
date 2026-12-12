import { Grid, LockKeyhole, Music, Play, Volume2, VolumeX } from 'lucide-react';
import type { PlayerProgress } from '../types/game';
import { TOTAL_LEVELS } from '../engine/levels';

interface HomeProps {
  progress: PlayerProgress;
  resumeLevel: number | null;
  resumeFilledPercent: number | null;
  hasSavedPractice: boolean;
  onPlayNow: () => void;
  onOpenLevels: () => void;
  onTryColorLock: () => void;
  onToggleMusic: () => void;
  onToggleSound: () => void;
}

export function Home({
  progress,
  resumeLevel,
  resumeFilledPercent,
  hasSavedPractice,
  onPlayNow,
  onOpenLevels,
  onTryColorLock,
  onToggleMusic,
  onToggleSound,
}: HomeProps) {
  const nextLevel = progress.highestUnlockedLevel;
  const primaryLabel =
    resumeLevel !== null
      ? `Resume LV.${String(resumeLevel).padStart(2, '0')}`
      : progress.totalCompletedLevels > 0
        ? `Continue LV.${String(nextLevel).padStart(2, '0')}`
        : 'Play Level 01';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8">
      {/* Subtle oceanic edge vignette — leaves the top-right underwater sunbeams radiant & unobstructed */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-gradient-to-t from-[#041824]/88 via-transparent to-[#052131]/35"
      />

      {/* Top Industrial Hardware Serial Bar */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-[#FF4F31] shadow-[0_0_10px_rgba(255,79,49,0.95)]" />
          <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.22em] text-[#EEF7FB]/90">
            SB-08 // SUBMERGED MATRIX
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMusic}
            title={progress.musicEnabled ? 'Ambient Backsound: ON' : 'Ambient Backsound: OFF'}
            aria-label={progress.musicEnabled ? 'Mute ambient music' : 'Enable ambient music'}
            className={`hw-key inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[11px] font-bold ${
              progress.musicEnabled ? 'text-[#C9DFEA]' : 'text-[#C9DFEA]/45'
            }`}
          >
            <Music className="h-3.5 w-3.5" />
            <span className="font-mono-tech hidden sm:inline">
              {progress.musicEnabled ? 'BGM ON' : 'BGM OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            title={progress.soundEnabled ? 'Sound FX: ON' : 'Sound FX: OFF'}
            aria-label={progress.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className="hw-key inline-flex h-9 w-9 items-center justify-center rounded-full text-[#C9DFEA] hover:text-[#EEF7FB]"
          >
            {progress.soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#C9DFEA]/45" />
            )}
          </button>

          <div className="hud-capsule flex h-9 items-center gap-2 rounded-full px-3.5">
            <span className="font-mono-tech hidden sm:inline text-[11px] font-semibold text-[#C9DFEA]/65">
              PROGRESS
            </span>
            <span className="font-mono-tech text-xs font-bold text-[#EEF7FB]">
              {String(progress.totalCompletedLevels).padStart(2, '0')}
              <span className="text-[#C9DFEA]/60">/{TOTAL_LEVELS}</span>
            </span>
          </div>
        </div>
      </header>

      {/* Bottom Architectural Title & Sculpted Hardware Controls */}
      <footer className="mx-auto flex w-full max-w-5xl flex-col items-start justify-between gap-5 pb-2 lg:flex-row lg:items-end">
        <div>
          <p className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.24em] text-[#C9DFEA]">
            40 LEVELS · COLOR-LOCK LED EDITION
          </p>
          <h1 className="mt-1.5 font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#EEF7FB] drop-shadow-[0_6px_26px_rgba(3,18,28,0.9)]">
            SUPER <span className="text-[#C9DFEA]">BLOCKS</span>
          </h1>
          <p className="mt-1.5 text-xs text-[#C9DFEA]/70">
            Sweep cursor across the submerged board or click any floating block.
          </p>
        </div>

        <div className="pointer-events-auto flex w-full flex-wrap items-center gap-2.5 lg:w-auto lg:flex-nowrap lg:justify-end">
          <button
            type="button"
            onClick={onPlayNow}
            className="hw-key-primary inline-flex flex-1 items-center justify-center gap-2.5 whitespace-nowrap rounded-2xl px-6 py-3.5 text-sm sm:flex-none sm:text-base font-bold"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>{primaryLabel}</span>
            {resumeLevel !== null && resumeFilledPercent !== null && resumeFilledPercent > 0 && (
              <span className="font-mono-tech rounded-full bg-[#082E43]/18 px-2 py-0.5 text-[11px] font-bold text-[#082E43]">
                {resumeFilledPercent}%
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenLevels}
            className="hw-key inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-4 py-3.5 text-sm font-semibold text-[#EEF7FB]"
          >
            <Grid className="h-4 w-4 text-[#C9DFEA]" />
            <span>Levels</span>
          </button>

          <button
            type="button"
            onClick={onTryColorLock}
            title={
              hasSavedPractice
                ? 'Resume your saved Color-Lock Lab puzzle'
                : 'Jump into a live 3-Color Color-Lock LED puzzle'
            }
            className="hw-key inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-4 py-3.5 text-sm font-semibold text-[#EEF7FB]"
          >
            <LockKeyhole className="h-4 w-4 text-[#FF4F31]" />
            <span>Color-Lock Lab</span>
            {hasSavedPractice && (
              <span
                aria-label="Saved Color-Lock Lab session"
                className="h-1.5 w-1.5 rounded-full bg-[#FF4F31] shadow-[0_0_6px_rgba(255,79,49,0.95)]"
              />
            )}
          </button>
        </div>
      </footer>
    </div>
  );
}
