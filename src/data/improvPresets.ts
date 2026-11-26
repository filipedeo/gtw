import type { Difficulty, Exercise } from '../types/exercise';
import type { ImprovDrill, ImprovHarmony, ImprovVariation } from '../types/improv';

export type ImprovPreset = {
  exercise: Exercise;
  drill: ImprovDrill;
  harmony: ImprovHarmony;
  variation: ImprovVariation;
  bpm: number;
  group: string;
};

function preset(
  id: string, title: string, description: string, difficulty: Difficulty, group: string,
  drill: ImprovDrill, harmony: ImprovHarmony, variation: ImprovVariation, bpm: number,
  instruction: string,
): ImprovPreset {
  return {
    exercise: {
      id: `improv-${id}`, type: 'improv-studio', title, description, difficulty,
      instructions: [instruction], audioRequired: true, fretboardRequired: true,
      instruments: ['guitar'],
    },
    drill, harmony, variation, bpm, group,
  };
}

const harmony = 'Chord targets';
const phrasing = 'Rhythm & phrasing';
const neck = 'Navigate the neck';
const motifs = 'Make your own licks';
const integrate = 'Put it together';

export const IMPROV_PRESETS: readonly ImprovPreset[] = [
  preset('arpeggio', 'Arpeggio warm-up', 'Learn the sound and location of the V triad before you aim for it in a solo.',
    1, harmony, 'arpeggio', 'dominant', 'up', 72,
    'Follow the highlighted notes. Switch the Chords control to practise the iii triad in the same shape.'),
  preset('ordered', 'Targets in order', 'Alternate a free line with a specific landing note over V.',
    2, harmony, 'ordered', 'dominant', 'up', 76,
    'Improvise over the home chord. On each target bar, land on the highlighted chord tone.'),
  preset('shuffle', 'Targets out of order', 'Find the iii chord tones without relying on a memorized sequence.',
    2, harmony, 'shuffle', 'mediant', 'random', 78,
    'Read the target before the chord changes. Play your own route to it.'),
  preset('beat-three', 'Land on beat 3', 'Play through the change, then aim your phrase at beat 3.',
    2, harmony, 'beat-three', 'dominant', 'up', 76,
    'Watch for the marked third beat. Begin the phrase early enough to arrive on it.'),
  preset('anchor', 'Harmonic anchor', 'Improvise inside one triad to hear its character.',
    2, harmony, 'anchor', 'mediant', 'two-strings', 74,
    'Use only the shown chord tones during anchor bars. Try the suggested string restriction for a tighter challenge.'),
  preset('changing', 'V and iii in context', 'Target V and iii in a progression that also lands on I.',
    3, harmony, 'changing', 'changes', 'up', 84,
    'Follow the chord strip. Land on a triad tone on marked beats and improvise on the other bars.'),
  preset('tonic', 'I chord capstone', 'Hear the relative-major tonic against the same minor pentatonic vocabulary.',
    4, harmony, 'beat-three', 'tonic', 'up', 82,
    'Target the I triad. Try the same drill in each of the five pentatonic shapes.'),
  preset('echo-rhythm', 'Echo a rhythm', 'Listen to a short rhythmic cell, then play it back with your own pitches.',
    1, phrasing, 'echo-rhythm', 'changes', 'up', 76,
    'Leave the listen bar empty. Copy its timing in the response bar using any shown scale notes.'),
  preset('echo-melody', 'Echo a melody', 'Answer a short phrase as heard before you make it your own.',
    2, phrasing, 'echo-melody', 'changes', 'up', 74,
    'Listen to both rhythm and pitch. Copy the answer, then vary one element on the next pass.'),
  preset('play-hold-rest', 'Play, hold, rest', 'Shape a solo with space instead of a continuous stream of notes.',
    2, phrasing, 'phrase', 'changes', 'up', 82,
    'Play freely in Play cells. Sustain the previous note during Hold and leave Rest silent.'),
  preset('ascending', 'Shape paths', 'Warm up each pentatonic position with a guided ascending or descending line.',
    1, neck, 'foundations', 'changes', 'up', 70,
    'Follow the highlighted notes in order. Reverse the direction once you can play the line cleanly.'),
  preset('two-strings', 'Two-string improv', 'Make a phrase from a small set of notes on two strings.',
    2, neck, 'foundations', 'changes', 'two-strings', 76,
    'Stay on the two marked strings. Use repeats and rests to make the restriction sound musical.'),
  preset('three-strings', 'Three-string sequences', 'Move a melodic cell across groups of three strings.',
    2, neck, 'foundations', 'changes', 'three-strings', 72,
    'Follow the path through each three-string group, then change its rhythm.'),
  preset('string-skip', 'String skipping', 'Break the adjacent-string habit within a single shape.',
    2, neck, 'foundations', 'changes', 'string-skip', 74,
    'Follow the marked jumps without brushing the intervening string.'),
  preset('connect', 'Connect adjacent shapes', 'Use a shared string to get from one shape to the next.',
    2, neck, 'connect', 'changes', 'up', 74,
    'Follow the connector and continue your idea in the next box rather than starting a new scale run.'),
  preset('blue-bridge', 'Blues note connector', 'Use the flat fifth as a brief passing tone between positions.',
    3, neck, 'connect', 'changes', 'blues', 72,
    'Pass through the marked blue note and resolve it. Do not hold it as a chord tone.'),
  preset('shape-switch', 'Shape switching', 'Move off a familiar box on cue. Work across five positions, in order or by callout.',
    3, neck, 'shape-switch', 'changes', 'random', 82,
    'Watch the upcoming shape. Carry a phrase across the change while you move position.'),
  preset('shape-skip', 'Skip a shape', 'Travel farther up and down the neck without stopping the phrase.',
    4, neck, 'shape-switch', 'changes', 'skip', 86,
    'Look at the next position early. Leave space if you need time to move.'),
  preset('lick', 'Finish a lick starter', 'Learn an original short motif, then write your own ending in time.',
    2, motifs, 'lick', 'changes', 'up', 76,
    'Copy the starter in the listen bar. In the answer, start with the same fragment and invent an ending.'),
  preset('lick-shift', 'Shift the lick', 'Move the start to a different subdivision without losing the pulse.',
    3, motifs, 'lick', 'changes', 'shift', 78,
    'Keep the note order. Listen for the offset, then place it just as deliberately in the answer.'),
  preset('lick-ladder', 'String ladder', 'Move a small motif across string groups without losing its contour.',
    3, motifs, 'lick', 'changes', 'ladder', 74,
    'Copy each group. Look ahead before shifting strings, then finish with your own notes.'),
  preset('lick-transfer', 'Transfer a motif', 'Keep an idea recognizable when it moves to another shape.',
    4, motifs, 'lick', 'changes', 'transfer', 80,
    'Listen for a familiar contour in a new position, then play your answer there.'),
  preset('lick-resolve', 'Resolve a lick', 'Extend a motif into a chord tone over the next change.',
    4, motifs, 'lick', 'changes', 'resolve', 82,
    'Begin with the motif and aim your ending at the marked target.'),
  preset('moving-targets', 'Targets across the neck', 'Combine chord changes with live shape callouts.',
    4, integrate, 'changing', 'changes', 'random', 86,
    'Move into the shape shown for the next bar and find the highlighted chord tone there.'),
  preset('extensions', 'Jazz & fusion colour', 'Hear how scale notes and added tones colour each chord.',
    5, integrate, 'extensions', 'changes', 'up', 78,
    'Try the marked extensions against the backing, then resolve to a triad tone.'),
  preset('free', 'Free session & takes', 'Improvise over a repeating progression and compare two recorded solos.',
    2, integrate, 'free', 'changes', 'up', 82,
    'Use as much or as little fretboard guidance as you need. Record a before and after take over the same settings.'),
];
