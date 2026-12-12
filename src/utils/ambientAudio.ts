/**
 * Procedural Midnight Studio Ambient Backsound (Web Audio API).
 * Synthesizes warm Maj9/Add9 filtered synth pads, gentle feedback echo,
 * and sparse pentatonic Rhodes-like bell motifs that evolve smoothly
 * without repetitive loop fatigue or external audio files.
 */

type AmbientMood = 'showcase' | 'game';

// Lush, calm Midnight Ambient chord progression (Hz): Cmaj9 -> Am9 -> Fmaj9 -> G6sus4
const CHORD_PROGRESSION: readonly (readonly number[])[] = [
  [130.81, 196.0, 246.94, 293.66, 329.63], // Cmaj9
  [110.0, 164.81, 220.0, 246.94, 329.63],  // Am9
  [87.31, 174.61, 220.0, 261.63, 329.63],  // Fmaj9
  [98.0, 196.0, 261.63, 293.66, 329.63],   // G6sus4
];

// Upper pentatonic sparkle notes aligned with our harmonic placement SFX scale
const ARP_NOTES: readonly number[] = [
  329.63, // E4
  392.0,  // G4
  440.0,  // A4
  493.88, // B4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
];

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private delaySend: GainNode | null = null;

  private enabled = false;
  private started = false;
  private mood: AmbientMood = 'showcase';
  private flowIntensity = 0;

  private chordIndex = 0;
  private stepCount = 0;
  private chordTimer: number | null = null;
  private arpTimer: number | null = null;
  private gestureAttached = false;

  private initGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;

    if (!this.ctx) {
      const ctx = new Ctx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.connect(ctx.destination);
      this.masterGain = master;

      // Warm studio low-pass filter so pads feel cozy & velvet-smooth
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(560, ctx.currentTime);
      filter.Q.setValueAtTime(0.8, ctx.currentTime);
      filter.connect(master);
      this.padFilter = filter;

      // Subtle tape-style stereo feedback delay for dreamy depth
      const delay = ctx.createDelay(1.0);
      delay.delayTime.setValueAtTime(0.42, ctx.currentTime);

      const feedback = ctx.createGain();
      feedback.gain.setValueAtTime(0.32, ctx.currentTime);

      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.setValueAtTime(1100, ctx.currentTime);

      const delayWet = ctx.createGain();
      delayWet.gain.setValueAtTime(0.34, ctx.currentTime);

      delay.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(delay);
      delayFilter.connect(delayWet);
      delayWet.connect(master);

      const send = ctx.createGain();
      send.gain.setValueAtTime(0.42, ctx.currentTime);
      send.connect(delay);
      this.delaySend = send;
    }

    return this.ctx;
  }

  /** Attaches one-time user gesture unlockers so ambient BGM starts cleanly upon first interaction */
  public attachAutoUnlock() {
    if (typeof window === 'undefined' || this.gestureAttached) return;
    this.gestureAttached = true;

    const unlock = () => {
      if (this.enabled) {
        this.startInternal();
      }
      if (this.ctx && this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (enabled) {
      this.attachAutoUnlock();
      this.startInternal();
    } else {
      this.stopInternal();
    }
  }

  public setMood(mood: AmbientMood, flowStreak = 0) {
    this.mood = mood;
    this.flowIntensity = Math.min(1, Math.max(0, flowStreak / 5));

    if (this.ctx && this.padFilter) {
      const targetCutoff =
        mood === 'game' ? 680 + this.flowIntensity * 420 : 500;
      this.padFilter.frequency.setTargetAtTime(targetCutoff, this.ctx.currentTime, 0.8);
    }
  }

  private startInternal() {
    const ctx = this.initGraph();
    if (!ctx || !this.masterGain) return;

    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (this.enabled && !this.started) {
          this.beginScheduling();
        }
      });
    }

    if (ctx.state === 'running' && !this.started) {
      this.beginScheduling();
    } else if (this.started) {
      this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(0.24, ctx.currentTime, 0.7);
    }
  }

  private beginScheduling() {
    if (!this.ctx || !this.masterGain || this.started) return;
    this.started = true;

    // Gentle 1.4s velvet fade-in
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.linearRampToValueAtTime(0.24, now + 1.4);

    this.playPadChord();
    this.chordTimer = window.setInterval(() => {
      if (!this.enabled) return;
      this.playPadChord();
    }, 6400);

    this.arpTimer = window.setInterval(() => {
      if (!this.enabled) return;
      this.playGentleSparkle();
    }, 840);
  }

  private stopInternal() {
    if (this.chordTimer !== null) {
      window.clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
    if (this.arpTimer !== null) {
      window.clearInterval(this.arpTimer);
      this.arpTimer = null;
    }
    this.started = false;

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.35);
    }
  }

  private playPadChord() {
    if (!this.ctx || !this.padFilter || !this.delaySend) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = CHORD_PROGRESSION[this.chordIndex % CHORD_PROGRESSION.length];
    this.chordIndex += 1;

    const duration = 7.2;

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      // Mix warm sine root with softly detuned triangle harmonics
      osc.type = idx === 0 ? 'sine' : 'triangle';
      const detune = idx === 0 ? 0 : (idx % 2 === 0 ? 1 : -1) * (3.5 + idx * 0.9);
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(detune, now);

      const peak = idx === 0 ? 0.14 : 0.055;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 1.9);
      gain.gain.setValueAtTime(peak, now + duration - 2.4);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.padFilter!);
      if (idx >= 2) {
        gain.connect(this.delaySend!);
      }

      osc.start(now);
      osc.stop(now + duration + 0.08);
    });
  }

  private playGentleSparkle() {
    if (!this.ctx || !this.masterGain || !this.delaySend) return;
    this.stepCount += 1;

    // Sparse breathing rhythm — denser slightly during high Flow Streak
    const playChance = this.mood === 'game' ? 0.48 + this.flowIntensity * 0.24 : 0.36;
    if (Math.random() > playChance) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const noteIdx = (this.stepCount * 3 + Math.floor(Math.random() * 4)) % ARP_NOTES.length;
    const freq = ARP_NOTES[noteIdx];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);

    const peak = 0.055 + this.flowIntensity * 0.025;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    gain.connect(this.delaySend);

    osc.start(now);
    osc.stop(now + 1.5);
  }
}

export const ambientAudio = new AmbientAudioEngine();
