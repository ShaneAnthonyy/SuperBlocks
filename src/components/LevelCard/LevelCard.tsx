import { Lock, Play } from 'lucide-react';
import type { LevelConfig, LevelStats } from '../../types/game';
import { ALL_COLORS } from '../../engine/levels';
import { BLOCK_COLOR_STYLES, formatDuration } from '../../utils/colors';

interface LevelCardProps {
  config: LevelConfig;
  stats?: LevelStats;
  unlocked: boolean;
  isActive: boolean;
  savedProgressPercent?: number | null;
  onSelect: (levelNumber: number) => void;
}

export function LevelCard({
  config,
  stats,
  unlocked,
  isActive,
  savedProgressPercent = null,
  onSelect,
}: LevelCardProps) {
  const completed = Boolean(stats?.completed);
  const hasSavedSession = unlocked && savedProgressPercent !== null;
  const stars = stats?.bestStars ?? 0;
  const previewColors = ALL_COLORS.slice(0, config.colorCount);

  return (
    <button
      type="button"
      disabled={!unlocked}
      onClick={() => unlocked && onSelect(config.levelNumber)}
      aria-label={`Level ${config.levelNumber}, ${
        hasSavedSession
          ? `saved in progress ${savedProgressPercent}%`
          : completed
            ? 'completed'
            : isActive
              ? 'current level'
              : unlocked
                ? 'unlocked'
                : 'locked'
      }, ${config.colorCount} ${config.colorCount === 1 ? 'color' : 'colors'}`}
      className={`group relative flex flex-col justify-between rounded-2xl border p-3 text-left transition-all duration-150 ${
        !unlocked
          ? 'cursor-not-allowed border-[#C9DFEA]/8 bg-[#052131]/45 opacity-45'
          : isActive
            ? 'hw-key-primary cursor-pointer hover:-translate-y-0.5'
            : completed
              ? 'cursor-pointer border-[#C9DFEA]/40 bg-[#082E43]/85 shadow-[inset_0_1px_0_rgba(201,223,234,0.18)] hover:-translate-y-0.5 hover:border-[#C9DFEA]'
              : 'cursor-pointer border-[#C9DFEA]/16 bg-[#052131]/75 hover:-translate-y-0.5 hover:border-[#C9DFEA]/60'
      }`}
    >
      {/* Top row: Level index + status */}
      <div className="flex items-start justify-between gap-2">
        <span
          className={`font-mono-tech text-base font-bold leading-none ${
            !unlocked
              ? 'text-[#C9DFEA]/35'
              : isActive
                ? 'text-[#082E43]'
                : 'text-[#EEF7FB]'
          }`}
        >
          {String(config.levelNumber).padStart(2, '0')}
        </span>

        {!unlocked ? (
          <Lock className="h-3.5 w-3.5 text-[#C9DFEA]/35" />
        ) : completed ? (
          /* 3 micro hardware mastery LEDs */
          <div className="flex items-center gap-1" aria-label={`${stars} stars`}>
            {[1, 2, 3].map((i) => (
              <span
                key={i}
                className={`h-1.5 w-1.5 rounded-full ${
                  i <= stars
                    ? 'bg-[#FF4F31] shadow-[0_0_6px_rgba(255,79,49,0.95)]'
                    : 'bg-[#C9DFEA]/25'
                }`}
              />
            ))}
          </div>
        ) : isActive ? (
          <Play className="h-3.5 w-3.5 fill-current text-[#082E43]" />
        ) : null}
      </div>

      {/* Bottom row: color pips + best time */}
      <div className="mt-3 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1" aria-hidden="true">
          {previewColors.map((color) => (
            <span
              key={color}
              className={`h-1.5 w-1.5 rounded-full ${
                unlocked ? BLOCK_COLOR_STYLES[color].badgeBg : 'bg-[#C9DFEA]/25'
              }`}
            />
          ))}
        </div>

        {hasSavedSession ? (
          <span
            className={`font-mono-tech inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider ${
              isActive ? 'text-[#082E43]' : 'text-[#FF4F31]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isActive ? 'bg-[#082E43]' : 'bg-[#FF4F31] shadow-[0_0_6px_rgba(255,79,49,0.9)]'
              }`}
            />
            {savedProgressPercent! > 0 ? `${savedProgressPercent}%` : 'SAVED'}
          </span>
        ) : completed && stats?.bestTimeSeconds !== null && stats?.bestTimeSeconds !== undefined ? (
          <span className="font-mono-tech text-[10px] font-semibold text-[#C9DFEA]">
            {formatDuration(stats.bestTimeSeconds)}
          </span>
        ) : isActive ? (
          <span className="font-mono-tech text-[9px] font-bold uppercase tracking-wider text-[#082E43]">
            NEXT
          </span>
        ) : !unlocked ? (
          <span className="font-mono-tech text-[9px] uppercase text-[#C9DFEA]/35">—</span>
        ) : (
          <span className="font-mono-tech text-[9px] uppercase text-[#C9DFEA]/65">OPEN</span>
        )}
      </div>
    </button>
  );
}
