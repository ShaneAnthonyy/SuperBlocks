import { Check, Clock, Lock, Play } from 'lucide-react';
import type { LevelConfig, LevelStats } from '../../types/game';
import { ALL_COLORS } from '../../engine/levels';
import { BLOCK_COLOR_STYLES, formatDuration } from '../../utils/colors';

interface LevelCardProps {
  config: LevelConfig;
  stats?: LevelStats;
  unlocked: boolean;
  isActive: boolean;
  onSelect: (levelNumber: number) => void;
}

export function LevelCard({
  config,
  stats,
  unlocked,
  isActive,
  onSelect,
}: LevelCardProps) {
  const completed = Boolean(stats?.completed);
  const previewColors = ALL_COLORS.slice(0, config.colorCount);

  return (
    <button
      type="button"
      disabled={!unlocked}
      onClick={() => unlocked && onSelect(config.levelNumber)}
      aria-label={`Level ${config.levelNumber}, ${
        completed ? 'completed' : isActive ? 'current level' : unlocked ? 'unlocked' : 'locked'
      }, ${config.colorCount} ${config.colorCount === 1 ? 'color' : 'colors'}`}
      className={`group relative flex flex-col justify-between rounded-2xl border p-3 text-left transition-all duration-150 ${
        !unlocked
          ? 'cursor-not-allowed border-[#EEF1F6]/8 bg-[#0C1B33]/35 opacity-55'
          : isActive
            ? 'cursor-pointer border-[#EEF1F6]/70 bg-gradient-to-br from-[#8FB4E3] to-[#A6C4EB] text-[#0C1B33] shadow-[0_0_26px_rgba(143,180,227,0.35),inset_0_1px_0_rgba(238,241,246,0.75)] hover:-translate-y-0.5 hover:from-[#EEF1F6] hover:to-[#C8DBF4]'
            : completed
              ? 'cursor-pointer border-[#8FB4E3]/45 bg-gradient-to-br from-[#8FB4E3]/22 via-[#16294A]/65 to-[#0C1B33]/55 shadow-[inset_0_1px_0_rgba(238,241,246,0.22)] hover:-translate-y-0.5 hover:border-[#8FB4E3]'
              : 'glass-subcard cursor-pointer hover:-translate-y-0.5 hover:border-[#8FB4E3]/65 hover:bg-[#16294A]/65'
      }`}
    >
      {/* Top row: Level Number + Status Icon */}
      <div className="flex items-start justify-between gap-2">
        <span
          className={`font-display text-lg font-bold leading-none ${
            !unlocked
              ? 'text-[#8793A8]/55'
              : isActive
                ? 'text-[#0C1B33]'
                : 'text-[#EEF1F6]'
          }`}
        >
          {config.levelNumber}
        </span>

        {!unlocked ? (
          <Lock className="h-4 w-4 text-[#8793A8]/50" />
        ) : completed ? (
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#8FB4E3]/25 text-[#8FB4E3]">
            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
          </span>
        ) : isActive ? (
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0C1B33] text-[#EEF1F6]">
            <Play className="h-3 w-3 fill-current" />
          </span>
        ) : null}
      </div>

      {/* Bottom row: Color indicator dots + best time / status */}
      <div className="mt-3 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1" aria-hidden="true">
          {previewColors.map((color) => (
            <span
              key={color}
              className={`h-2 w-2 rounded-full ${
                unlocked
                  ? `${BLOCK_COLOR_STYLES[color].badgeBg} ${
                      isActive ? 'ring-1 ring-[#0C1B33]/40' : ''
                    }`
                  : 'bg-[#8793A8]/30'
              }`}
            />
          ))}
        </div>

        {completed && stats?.bestTimeSeconds !== null && stats?.bestTimeSeconds !== undefined ? (
          <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold text-[#8FB4E3]">
            <Clock className="h-2.5 w-2.5" />
            {formatDuration(stats.bestTimeSeconds)}
          </span>
        ) : isActive ? (
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#0C1B33]">
            Play
          </span>
        ) : !unlocked ? (
          <span className="text-[10px] font-medium text-[#8793A8]/55">Locked</span>
        ) : (
          <span className="text-[10px] font-medium text-[#8793A8]">Open</span>
        )}
      </div>
    </button>
  );
}
