import { render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { getExerciseById } from '../api/exercises';
import EarTrainingExercise from '../components/EarTrainingExercise';
import { useExerciseStore } from '../stores/exerciseStore';

vi.mock('../lib/audioEngine', () => ({
  initAudio: async () => {},
  playChord: vi.fn(),
  playNote: vi.fn(),
  stopAllNotes: vi.fn(),
}));

afterEach(() => useExerciseStore.setState(useExerciseStore.getInitialState()));

it.each([
  ['ear-2', /What type of 7th chord/, ['Major 7th', 'Minor 7th', 'Dominant 7th']],
  ['ear-3', /what scale degree/, ['1', '2', '3', '4', '5', '6', '7']],
] as const)('shows the correct choices for the first %s question', async (id, prompt, answers) => {
  const exercise = (await getExerciseById(id))!;
  const store = useExerciseStore.getState();
  store.setCurrentExercise(exercise);
  store.startExercise();
  const view = render(<EarTrainingExercise exercise={exercise} />);
  try {
    expect(screen.getByText(prompt)).toBeVisible();
    expect(screen.getByText('Question 1 of 10')).toBeVisible();
    const options = within(screen.getByRole('group', { name: /Answer options/ }));
    for (const answer of answers) expect(await options.findByText(answer, { exact: true })).toBeVisible();
    expect(options.getAllByRole('button')).toHaveLength(answers.length);
  } finally {
    view.unmount();
  }
});
