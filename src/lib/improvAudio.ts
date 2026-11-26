import type { ImprovChord, ImprovFrame, ImprovGroove } from '../types/improv';

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** An independent Web Audio graph; closing its context cancels all scheduled voices. */
export class ImprovAudio {
  readonly context: AudioContext;
  private readonly output: GainNode;
  private readonly noise: AudioBuffer;

  constructor(context: AudioContext, volume: number) {
    this.context = context;
    this.output = context.createGain();
    this.output.gain.value = Math.max(0, Math.min(1, volume)) * 0.5;
    this.output.connect(context.destination);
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
    this.output.gain.setTargetAtTime(Math.max(0, Math.min(1, volume)) * 0.5, this.context.currentTime, 0.015);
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
    gain.connect(this.output);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(time);
    oscillator.stop(Math.max(time + 0.01, end) + 0.05);
  }

  private kick(time: number, level: number) {
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.frequency.setValueAtTime(130, time);
    oscillator.frequency.exponentialRampToValueAtTime(45, time + 0.14);
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);
    oscillator.connect(gain);
    gain.connect(this.output);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(time);
    oscillator.stop(time + 0.19);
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
    gain.connect(this.output);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start(time);
    source.stop(time + duration);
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
    const quarter = sixteenth * 4;
    const eighth = tick % 2 === 0;

    if (groove === 'pocket') {
      if (tick === 0 || tick === 8 || tick === 10) this.kick(time, 0.25);
      if (tick === 4 || tick === 12) this.percussion(time, 0.12, 0.12, 1300);
      if (eighth) this.percussion(time, tick % 4 === 0 ? 0.035 : 0.025, 0.035, 6500);
      if (tick === 0 || tick === 8 || tick === 10) this.tone(bass + (tick === 10 ? 7 : 0), time, quarter * 0.65, 0.14, 'triangle');
      if (tick === 2 || tick === 6 || tick === 10 || tick === 14) this.chord(chord, time, quarter * 0.32, 'triangle');
    } else if (groove === 'soul') {
      if (tick === 0 || tick === 7 || tick === 10) this.kick(time, 0.2);
      if (tick === 4 || tick === 12) this.percussion(time, 0.095, 0.15, 950);
      if (eighth) this.percussion(time, tick % 4 === 2 ? 0.024 : 0.015, 0.065, 5000);
      if (tick === 0 || tick === 6 || tick === 10 || tick === 14) this.tone(bass + (tick === 6 ? 7 : tick === 14 ? 12 : 0), time, quarter * 0.9, 0.12, 'sine');
      if (tick === 0 || tick === 6 || tick === 10) this.chord(chord, time, quarter * 1.1, 'sine');
    } else {
      if (tick === 0 || tick === 8 || tick === 10) this.kick(time, 0.28);
      if (tick === 4 || tick === 12) this.percussion(time, 0.15, 0.14, 1500);
      if (eighth) this.percussion(time, tick % 4 === 0 ? 0.045 : 0.03, 0.04, 7000);
      if (tick % 4 === 0) this.tone(bass + (tick === 12 ? 7 : 0), time, quarter * 0.72, 0.12, 'sawtooth');
      if (tick === 0 || tick === 8) this.chord(chord, time, quarter * 1.6, 'sawtooth');
    }

    // Visual target offsets are not sound events. The answer is always unguided.
    if (frame.cue !== 'answer') {
      if (frame.rhythmHit) this.tone(91, time, 0.045, 0.12, 'triangle');
      for (const note of frame.notes) {
        this.tone(note.midi, time, note.length * sixteenth, 0.13, 'triangle');
      }
    }
  }

  private chord(chord: ImprovChord, time: number, duration: number, type: OscillatorType) {
    const root = chord.midi[0];
    if (root === undefined) return;
    const shift = 48 + ((root % 12 + 12) % 12) - root;
    for (const midi of chord.midi) this.tone(midi + shift, time, duration, 0.035, type);
  }
}
