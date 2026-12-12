let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.08);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25));
  }
  noiseBuffer = buffer;
  return buffer;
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
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationMs / 1000 + 0.03);
}

/** Tactile hardware "thock" transient inspired by mechanical switches & anodized magnets */
function playMechanicalThock(pitchScale = 1, volume = 0.09): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Filtered micro-noise click
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1400 * pitchScale, now);
  filter.Q.setValueAtTime(1.8, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(volume * 0.75, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

  src.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  src.start(now);

  // Low tactile magnetic body impact
  playTone(175 * pitchScale, 68, 'sine', volume * 1.25, 0, 58);
}

// Pentatonic C-major progression for harmonic Flow Combo escalation
const FLOW_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51] as const;

export const soundFx = {
  select(enabled: boolean) {
    if (!enabled) return;
    playTone(580, 38, 'triangle', 0.05, 0, 680);
  },
  rotate(enabled: boolean) {
    if (!enabled) return;
    playMechanicalThock(1.35, 0.045);
    playTone(460, 52, 'triangle', 0.055, 0, 720);
  },
  place(enabled: boolean, flowStreak = 1, lockedMatchCount = 0) {
    if (!enabled) return;
    const idx = Math.max(0, Math.min(FLOW_SCALE.length - 1, flowStreak - 1));
    const rootFreq = FLOW_SCALE[idx];

    // 1. Weighted magnetic hardware thock
    playMechanicalThock(0.95 + idx * 0.04, 0.095);

    // 2. Escalating harmonic ping
    playTone(rootFreq, 180, 'triangle', 0.075, 14);
    playTone(rootFreq * 1.5, 140, 'sine', 0.032, 36);

    // 3. Extra crystalline shimmer when satisfying a Color-Lock LED Node!
    if (lockedMatchCount > 0) {
      playTone(rootFreq * 2, 240, 'sine', 0.055, 55);
      playTone(rootFreq * 2.5, 220, 'triangle', 0.03, 95);
    }
  },
  remove(enabled: boolean) {
    if (!enabled) return;
    playTone(480, 62, 'sine', 0.065, 0, 270);
  },
  invalid(enabled: boolean, isColorMismatch = false) {
    if (!enabled) return;
    if (isColorMismatch) {
      playTone(260, 90, 'sawtooth', 0.048, 0, 195);
      playTone(195, 115, 'sawtooth', 0.045, 85, 155);
    } else {
      playTone(185, 78, 'sawtooth', 0.045, 0, 140);
      playTone(145, 88, 'sawtooth', 0.038, 80, 118);
    }
  },
  hint(enabled: boolean) {
    if (!enabled) return;
    playTone(587.33, 120, 'sine', 0.065, 0);
    playTone(880, 175, 'sine', 0.065, 85);
  },
  win(enabled: boolean) {
    if (!enabled) return;
    playMechanicalThock(1.1, 0.09);
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
    notes.forEach((freq, i) => {
      playTone(freq, 260, 'triangle', 0.075, i * 80);
      playTone(freq * 0.5, 340, 'sine', 0.035, i * 80 + 15);
    });
  },
};
