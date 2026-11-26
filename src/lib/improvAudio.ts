import type { ImprovChord, ImprovFrame, ImprovGroove } from '../types/improv';

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** A shuffle moves each offbeat eighth to the last triplet of its beat: two-thirds of a sixteenth late. */
const SHUFFLE_DELAY = 2 / 3;

const MAX_DRIVE = 2.4;
const PEAK_LIMIT = 10 ** (-1 / 20);
const SOFT_KNEE = 2 * PEAK_LIMIT - 1;
const limiterCurve = new Float32Array(2049);
for (let i = 0; i < limiterCurve.length; i++) {
  const sample = 2 * i / (limiterCurve.length - 1) - 1;
  const excess = Math.max(0, Math.abs(sample) - SOFT_KNEE);
  limiterCurve[i] = sample - Math.sign(sample) * excess * excess / (4 * (PEAK_LIMIT - SOFT_KNEE));
}

function outputGain(volume: number) {
  const level = Math.max(0, Math.min(1, volume));
  return MAX_DRIVE * level * level;
}

interface Voices {
  bus: GainNode;
  sources: Map<AudioScheduledSourceNode, number>;
}

/** An independent Web Audio graph with a separate bus for each uninterrupted run. */
export class ImprovAudio {
  readonly context: AudioContext;
  private readonly output: GainNode;
  private readonly noise: AudioBuffer;
  private voices: Voices;

  constructor(context: AudioContext, volume: number) {
    this.context = context;
    this.output = context.createGain();
    this.output.gain.value = outputGain(volume);
    // Leave headroom at full volume without changing quieter parts of the groove.
    const limiter = context.createWaveShaper();
    limiter.curve = limiterCurve;
    this.output.connect(limiter);
    limiter.connect(context.destination);
    this.voices = this.createVoices();
    this.noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.22), context.sampleRate);
    const samples = this.noise.getChannelData(0);
    // Keep the synth backing identical when the player compares two takes.
    let seed = 0x819f345b;
    for (let i = 0; i < samples.length; i++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      samples[i] = (seed >>> 0) / 0x80000000 - 1;
    }
  }

  setVolume(volume: number) {
    this.output.gain.setTargetAtTime(outputGain(volume), this.context.currentTime, 0.015);
  }

  private createVoices(): Voices {
    const bus = this.context.createGain();
    bus.connect(this.output);
    return { bus, sources: new Map() };
  }

  cutVoices(time: number) {
    const previous = this.voices;
    if (previous.sources.size === 0) return;
    this.voices = this.createVoices();
    const fadeEnd = time + 0.008;
    previous.bus.gain.setValueAtTime(1, time);
    previous.bus.gain.linearRampToValueAtTime(0, fadeEnd);
    for (const [source, start] of previous.sources) source.stop(start >= time ? time : fadeEnd);
  }

  private playVoice(source: AudioScheduledSourceNode, gain: GainNode, time: number, end: number, filter?: BiquadFilterNode) {
    const group = this.voices;
    gain.connect(group.bus);
    group.sources.set(source, time);
    source.onended = () => {
      source.disconnect();
      filter?.disconnect();
      gain.disconnect();
      group.sources.delete(source);
      if (group !== this.voices && group.sources.size === 0) group.bus.disconnect();
    };
    source.start(time);
    source.stop(end);
  }

  private tone(midi: number, time: number, duration: number, level: number, type: OscillatorType) {
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const end = time + Math.max(0.025, duration);
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency(midi), time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(level, time + 0.008);
    gain.gain.linearRampToValueAtTime(level * 0.75, Math.max(time + 0.009, end));
    gain.gain.exponentialRampToValueAtTime(0.0001, Math.max(time + 0.01, end) + 0.04);
    oscillator.connect(gain);
    this.playVoice(oscillator, gain, time, Math.max(time + 0.01, end) + 0.05);
  }

  private kick(time: number, level: number) {
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.frequency.setValueAtTime(130, time);
    oscillator.frequency.exponentialRampToValueAtTime(45, time + 0.14);
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);
    oscillator.connect(gain);
    this.playVoice(oscillator, gain, time, time + 0.19);
  }

  private percussion(time: number, level: number, duration: number, cutoff: number) {
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = this.noise;
    filter.type = 'highpass';
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    source.connect(filter);
    filter.connect(gain);
    this.playVoice(source, gain, time, time + duration, filter);
  }

  count(time: number, accented: boolean) {
    this.tone(accented ? 84 : 79, time, 0.035, accented ? 0.15 : 0.1, 'sine');
  }

  preview(midi: number, time: number) {
    this.tone(midi, time, 0.38, 0.14, 'triangle');
  }

  frame(frame: ImprovFrame, chord: ImprovChord, tick: number, time: number, sixteenth: number, groove: ImprovGroove) {
    const root = chord.midi[0];
    if (root === undefined) return;
    const bass = 36 + ((root % 12 + 12) % 12);
    const fifth = (chord.midi[2] ?? root + 7) - root;
    const quarter = sixteenth * 4;
    const eighth = tick % 2 === 0;

    if (groove === 'pocket') {
      if (tick === 0 || tick === 8 || tick === 10) this.kick(time, 0.25);
      if (tick === 4 || tick === 12) this.percussion(time, 0.12, 0.12, 1300);
      if (eighth) this.percussion(time, tick % 4 === 0 ? 0.035 : 0.025, 0.035, 6500);
      if (tick === 0 || tick === 8 || tick === 10) this.tone(bass + (tick === 10 ? fifth : 0), time, quarter * 0.65, 0.14, 'triangle');
      if (tick === 2 || tick === 6 || tick === 10 || tick === 14) this.chord(chord, time, quarter * 0.32, 'triangle');
    } else if (groove === 'soul') {
      if (tick === 0 || tick === 7 || tick === 10) this.kick(time, 0.2);
      if (tick === 4 || tick === 12) this.percussion(time, 0.095, 0.15, 950);
      if (eighth) this.percussion(time, tick % 4 === 2 ? 0.024 : 0.015, 0.065, 5000);
      if (tick === 0 || tick === 6 || tick === 10 || tick === 14) this.tone(bass + (tick === 6 ? fifth : tick === 14 ? 12 : 0), time, quarter * 0.9, 0.12, 'sine');
      if (tick === 0 || tick === 6 || tick === 10) this.chord(chord, time, quarter * 1.1, 'sine');
    } else if (groove === 'shuffle') {
      // Offbeat backing hits swing; hits on the beat and every demo note stay on the straight grid.
      const offbeat = tick % 4 === 2;
      const at = offbeat ? time + sixteenth * SHUFFLE_DELAY : time;
      if (tick === 0 || tick === 6 || tick === 8) this.kick(at, tick === 6 ? 0.12 : 0.24);
      if (tick === 4 || tick === 12) this.percussion(time, 0.12, 0.13, 1200);
      if (eighth) this.percussion(at, offbeat ? 0.022 : 0.04, offbeat ? 0.035 : 0.06, 7500);
      if (eighth) this.tone(bass + (tick < 4 ? 0 : tick < 8 || tick >= 12 ? fifth : 12), at, sixteenth * (offbeat ? 0.9 : 2.2), offbeat ? 0.07 : 0.13, 'triangle');
      if (tick === 0 || tick === 4 || tick === 12) this.chord(chord, time, quarter * (tick === 0 ? 0.85 : 0.3), 'square', 0.018);
    } else if (groove === 'half-time') {
      // The only backbeat is on beat 3, so each bar feels like two slow beats under one held chord.
      if (tick === 0 || tick === 10) this.kick(time, tick === 0 ? 0.27 : 0.16);
      if (tick === 8) this.percussion(time, 0.15, 0.2, 900);
      if (tick % 4 === 0) this.percussion(time, 0.03, 0.045, 7000);
      if (tick === 14) this.percussion(time, 0.022, 0.16, 6000);
      if (tick === 0 || tick === 10) this.tone(bass + (tick === 10 ? fifth : 0), time, quarter * (tick === 0 ? 2.3 : 0.9), 0.14, 'triangle');
      if (tick === 0) this.chord(chord, time, quarter * 3.6, 'triangle', 0.03);
    } else {
      if (tick === 0 || tick === 8 || tick === 10) this.kick(time, 0.28);
      if (tick === 4 || tick === 12) this.percussion(time, 0.15, 0.14, 1500);
      if (eighth) this.percussion(time, tick % 4 === 0 ? 0.045 : 0.03, 0.04, 7000);
      if (tick % 4 === 0) this.tone(bass + (tick === 12 ? fifth : 0), time, quarter * 0.72, 0.12, 'sawtooth');
      if (tick === 0 || tick === 8) this.chord(chord, time, quarter * 1.6, 'sawtooth');
    }

    // Visual target offsets are not sound events. The answer is always unguided, and demo notes
    // keep the grid time that the visual cues use, even when the backing swings.
    if (frame.cue !== 'answer') {
      if (frame.rhythmHit) this.tone(91, time, 0.045, 0.12, 'triangle');
      for (const note of frame.notes) {
        this.tone(note.midi, time, note.length * sixteenth, 0.13, 'triangle');
      }
    }
  }

  private chord(chord: ImprovChord, time: number, duration: number, type: OscillatorType, level = 0.035) {
    const root = chord.midi[0];
    if (root === undefined) return;
    const shift = 48 + ((root % 12 + 12) % 12) - root;
    for (const midi of chord.midi) this.tone(midi + shift, time, duration, level, type);
  }
}
