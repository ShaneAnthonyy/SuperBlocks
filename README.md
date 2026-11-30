# Super Blocks

A tactile 2D web puzzle game inspired by **GiiKER Super Blocks**, built with React, TypeScript, Vite, and Tailwind CSS.

Fit vibrant polyomino blocks onto an illuminated 8×8 LED target matrix across 40 progressive levels. Every new game dynamically generates a fresh, guaranteed-solvable puzzle configuration.

## Features

- **8×8 LED Puzzle Board**: Fill every glowing target cell using all provided blocks with zero overlaps and real-time placement validation.
- **20 Polyomino Shapes**: Includes monomino, domino, trominoes, all 7 one-sided tetrominoes, and 9 pentominoes with 90° clockwise rotation.
- **Solution-First Random Puzzle Generator**:
  - Generates a connected target shape, randomizes its position inside the 8×8 grid, selects shapes and colors for the level tier, and shuffles tray order and starting rotations.
  - Seeded PRNG (`Mulberry32`) for reproducibility plus session fingerprint tracking to avoid repeating puzzles.
  - Validated before rendering so every puzzle has at least one valid solution.
- **40 Progressive Levels & 4-Color Progression**:

| Levels | Active Colors | Difficulty |
| --- | :---: | --- |
| 1–10 | 1 Color | Beginner |
| 11–20 | 2 Colors | Easy – Medium |
| 21–30 | 3 Colors | Medium – Hard |
| 31–40 | 4 Colors | Hard |

- **Smart Hint Engine**: Uses an exact-cover 64-bit bitmask backtracking solver (`MRV` heuristic) to suggest a valid next placement from your current board state—or highlight conflicting blocks if you hit a dead end.
- **Desktop & Mobile Controls**:
  - Unified Pointer Events drag-and-drop (with touch lift offset on mobile).
  - Click/tap-to-place with smart anchor snapping and live ghost preview.
  - Rotate (`R` / `Space`), Undo (`Z` / `Ctrl+Z`), Hint (`H`), Reset, and New Game.
  - Right-click, tap twice, or drag off the board to return a placed block to the tray.
- **Persistent Progress**: Unlocks levels progressively and saves completions, best times, attempts, and sound preference in `localStorage`.
- **Frosted Glass UI**: Midnight navy & ice-blue glassmorphism theme (`#0C1B33`, `#16294A`, `#EEF1F6`, `#8FB4E3`, `#8793A8`) with subtle Web Audio API tactile sound effects.

## Tech Stack

- **React 19** + **TypeScript**
- **Vite**
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Lucide React** (icons)
- **Vitest** (unit tests for puzzle generation, rotation, validation, and solver)

## Getting Started

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Run unit tests
npm test

# Typecheck & build for production
npm run build

# Preview production build
npm run preview
```

## Project Structure

```text
src/
├── components/
│   ├── Block/          # Tactile polyomino block renderer
│   ├── BlockTray/      # Interactive tray & drop zone
│   ├── Board/          # 8x8 frosted-glass LED matrix board
│   ├── GameHeader/     # Level info, color pills, timer, coverage bar
│   ├── GameModal/      # Level completed summary modal
│   └── LevelCard/      # Individual level tile with state indicators
├── engine/
│   ├── gameLogic.ts        # Placement validation, win check, pure state transitions
│   ├── levels.ts           # 40-level config & 1-4 color tier progression
│   ├── puzzleGenerator.ts  # Solution-first connected puzzle generator
│   ├── puzzleValidator.ts  # Structural validator, 64-bit solver & smart hints
│   ├── random.ts           # Seeded Mulberry32 PRNG utilities
│   ├── shapeLibrary.ts     # 20 polyomino shapes & 90° rotation math
│   └── __tests__/          # Vitest engine test suite
├── hooks/
│   ├── useGame.ts      # Gameplay state, timer, hints & session deduplication
│   └── useProgress.ts  # Campaign unlocks & stats persistence
├── pages/
│   ├── Home.tsx
│   ├── LevelSelection.tsx
│   └── Game.tsx
├── types/
│   └── game.ts
└── utils/
    ├── colors.ts       # 4 primary block palettes & duration formatter
    ├── sound.ts        # Web Audio API tactile sound effects
    └── storage.ts      # Safe localStorage persistence helpers
```

## License

MIT
