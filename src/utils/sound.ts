let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(
  frequency: number,
  durationMs: number,
  type: OscillatorType = 'sine',
  volume = 0.08,
  delayMs = 0,
  endFrequency?: number
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delayMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);
  if (endFrequency !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(endFrequency, now + durationMs / 1000);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationMs / 1000 + 0.02);
}

export const soundFx = {
  select(enabled: boolean) {
    if (!enabled) return;
    playTone(540, 45, 'triangle', 0.06, 0, 620);
  },
  rotate(enabled: boolean) {
    if (!enabled) return;
    playTone(440, 55, 'triangle', 0.07, 0, 680);
  },
  place(enabled: boolean) {
    if (!enabled) return;
    playTone(320, 75, 'sine', 0.11, 0, 480);
    playTone(640, 60, 'triangle', 0.05, 20, 760);
  },
  remove(enabled: boolean) {
    if (!enabled) return;
    playTone(460, 65, 'sine', 0.07, 0, 290);
  },
  invalid(enabled: boolean) {
    if (!enabled) return;
    playTone(190, 80, 'sawtooth', 0.05, 0, 145);
    playTone(155, 90, 'sawtooth', 0.04, 85, 125);
  },
  hint(enabled: boolean) {
    if (!enabled) return;
    playTone(587.33, 120, 'sine', 0.07, 0);
    playTone(880, 160, 'sine', 0.07, 90);
  },
  win(enabled: boolean) {
    if (!enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      playTone(freq, 180, 'triangle', 0.09, i * 95);
    });
  },
};
