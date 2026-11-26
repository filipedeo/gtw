import { useEffect, useRef } from 'react';
import { IMPROV_PRESETS } from '../data/improvPresets';
import { useProgressStore } from '../stores/progressStore';
import type { ImprovPracticeTotals } from '../types/progress';
import './improvPractice.css';

interface ImprovPracticeProps {
  exerciseId: string;
  group: string;
  seconds: number;
  rounds: number;
  playing: boolean;
  disabled: boolean;
  onExercise: (id: string) => void;
}

const MILESTONES = [120, 300, 900, 1800];

function practiceTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

export function ImprovPractice({ exerciseId, group, seconds, rounds, playing, disabled, onExercise }: ImprovPracticeProps) {
  const totals = useProgressStore(state => state.progress.improvPractice);
  const rating = useProgressStore(state => state.progress.exerciseProgress[exerciseId]);
  const record = useProgressStore(state => state.recordImprovPractice);
  const run = useRef<ImprovPracticeTotals | null>(null);

  useEffect(() => {
    const previous = run.current;
    if (playing) {
      // Restart resets the transport counters without an idle render.
      if (previous && (seconds < previous.seconds || rounds < previous.rounds)) record(exerciseId, previous);
      run.current = { seconds, rounds };
    } else if (previous) {
      run.current = null;
      record(exerciseId, { seconds: Math.max(seconds, previous.seconds), rounds: Math.max(rounds, previous.rounds) });
    }
  }, [exerciseId, playing, record, rounds, seconds]);

  useEffect(() => {
    const flush = () => {
      const previous = run.current;
      run.current = null;
      if (previous) record(exerciseId, previous);
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [exerciseId, record]);

  const index = IMPROV_PRESETS.findIndex(preset => preset.exercise.id === exerciseId);
  const current = IMPROV_PRESETS[index];
  const completedLoops = (totals?.[exerciseId]?.rounds ?? 0) + (playing ? rounds : 0);
  const totalSeconds = Object.values(totals ?? {}).reduce((sum, item) => sum + item.seconds, playing ? seconds : 0);
  const nextMilestone = MILESTONES.find(milestone => milestone > totalSeconds);
  const needsRepeat = rating !== undefined && rating.bestScore < 0.7;
  const next = !current || completedLoops === 0 ? undefined : needsRepeat
    ? IMPROV_PRESETS.slice(0, index).reverse().find(preset => preset.group === group && preset.exercise.difficulty < current.exercise.difficulty)
    : IMPROV_PRESETS.slice(index + 1).find(preset => !totals?.[preset.exercise.id]?.rounds);
  const recommendation = completedLoops === 0 ? 'Finish one full loop before you change the challenge.'
    : needsRepeat ? next ? 'Your self-rating suggests an easier drill in this group.' : 'Repeat this drill at a slower tempo.'
    : next ? 'Try this drill next. You can return to this one any time.' : 'Try another key or tempo in a drill you know.';

  const path = <>
    <span className="improv-practice-heading">Practice path</span>
    {current && <span className="improv-practice-current">{current.exercise.title} · Difficulty {current.exercise.difficulty}/5</span>}
    <span id="improv-practice-recommendation">{recommendation}</span>
    <span id="improv-practice-loops">{completedLoops} {completedLoops === 1 ? 'full loop' : 'full loops'} on this drill</span>
  </>;

  return (
    <section className="improv-practice" aria-label="Studio practice path">
      {next ? (
        <button type="button" className="improv-practice-card launch-card" disabled={disabled}
          aria-describedby="improv-practice-recommendation improv-practice-loops"
          aria-label={`Try ${next.exercise.title}`} onClick={() => onExercise(next.exercise.id)}>
          {path}
          <span className="launch-card-cta">Try {next.exercise.title}<span aria-hidden="true">→</span></span>
        </button>
      ) : <div className="improv-practice-card">{path}</div>}
      <div className="improv-practice-card">
        <h3>Time milestones</h3>
        <p><strong>{practiceTime(totalSeconds)}</strong> total Studio play time</p>
        {nextMilestone ? <>
          <progress aria-label={`Progress toward ${nextMilestone / 60} minutes of Studio play time`}
            value={totalSeconds} max={nextMilestone} />
          <p>Next milestone: {nextMilestone / 60} minutes</p>
        </> : <p>30-minute milestone reached.</p>}
        <p>Time tracks practice, not musical difficulty.</p>
      </div>
    </section>
  );
}
