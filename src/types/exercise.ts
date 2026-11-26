import type { Instrument } from './guitar';

export type ExerciseType =
  | 'note-identification'
  | 'modal-practice'
  | 'interval-recognition'
  | 'chord-voicing'
  | 'ear-advanced'
  | 'ear-training'
  | 'caged-system'
  | 'three-nps'
  | 'pentatonic'
  | 'chord-progression'
  | 'jam-mode'
  | 'improv-studio'
  | 'bass-technique'
  | 'arpeggio'
  | 'chord-scale'
  | 'circle-of-fifths'
  | 'note-speed'
  | 'chord-library'
  | 'rhythm';

export type Difficulty = 1 | 2 | 3 | 4 | 5;

export type Exercise = {
  id: string;
  type: ExerciseType;
  title: string;
  description: string;
  difficulty: Difficulty;
  instructions: string[];
  audioRequired: boolean;
  fretboardRequired: boolean;
  instruments?: Instrument[];
};

export type ExerciseResult = {
  exerciseId: string;
  score: number;
  timeSpent: number;
  attempts: number;
  completedAt: Date;
};
