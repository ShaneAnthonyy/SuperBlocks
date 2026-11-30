import type { BlockColor } from '../types/game';

export interface ColorStyleTokens {
  name: string;
  /** Primary glossy cell background */
  cellBg: string;
  /** Subtle top/left highlight bevel */
  cellHighlight: string;
  /** Bottom/right shadow bevel */
  cellBorder: string;
  /** Inner tactile LED/stud accent */
  innerDot: string;
  /** Glow shadow for selected or freshly placed pieces */
  glowShadow: string;
  /** Compact dot/badge color */
  badgeBg: string;
  badgeText: string;
  badgeRing: string;
  /** Ghost preview tint */
  ghostBg: string;
  ghostBorder: string;
}

export const BLOCK_COLOR_STYLES: Record<BlockColor, ColorStyleTokens> = {
  blue: {
    name: 'Blue',
    cellBg: 'bg-gradient-to-br from-sky-400 via-blue-500 to-blue-600',
    cellHighlight: 'border-t-sky-200/85 border-l-sky-200/65',
    cellBorder: 'border-b-blue-900/90 border-r-blue-900/80',
    innerDot: 'bg-sky-100/40',
    glowShadow: 'shadow-[0_0_16px_rgba(59,130,246,0.55)]',
    badgeBg: 'bg-blue-500',
    badgeText: 'text-sky-200',
    badgeRing: 'ring-blue-400/50',
    ghostBg: 'bg-blue-500/35',
    ghostBorder: 'border-sky-300/90',
  },
  red: {
    name: 'Red',
    cellBg: 'bg-gradient-to-br from-rose-400 via-rose-500 to-red-600',
    cellHighlight: 'border-t-rose-200/85 border-l-rose-200/65',
    cellBorder: 'border-b-red-900/90 border-r-red-900/80',
    innerDot: 'bg-rose-100/40',
    glowShadow: 'shadow-[0_0_16px_rgba(244,63,94,0.55)]',
    badgeBg: 'bg-rose-500',
    badgeText: 'text-rose-200',
    badgeRing: 'ring-rose-400/50',
    ghostBg: 'bg-rose-500/35',
    ghostBorder: 'border-rose-300/90',
  },
  yellow: {
    name: 'Yellow',
    cellBg: 'bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-500',
    cellHighlight: 'border-t-yellow-100/90 border-l-yellow-100/70',
    cellBorder: 'border-b-amber-700/90 border-r-amber-700/80',
    innerDot: 'bg-yellow-50/45',
    glowShadow: 'shadow-[0_0_16px_rgba(250,204,21,0.55)]',
    badgeBg: 'bg-amber-400',
    badgeText: 'text-amber-200',
    badgeRing: 'ring-amber-300/50',
    ghostBg: 'bg-amber-400/35',
    ghostBorder: 'border-yellow-200/90',
  },
  green: {
    name: 'Green',
    cellBg: 'bg-gradient-to-br from-emerald-400 via-emerald-500 to-green-600',
    cellHighlight: 'border-t-emerald-200/85 border-l-emerald-200/65',
    cellBorder: 'border-b-emerald-900/90 border-r-emerald-900/80',
    innerDot: 'bg-emerald-100/40',
    glowShadow: 'shadow-[0_0_16px_rgba(16,185,129,0.55)]',
    badgeBg: 'bg-emerald-500',
    badgeText: 'text-emerald-200',
    badgeRing: 'ring-emerald-400/50',
    ghostBg: 'bg-emerald-500/35',
    ghostBorder: 'border-emerald-300/90',
  },
};

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
