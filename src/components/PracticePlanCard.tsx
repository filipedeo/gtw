import React from 'react';
import { useProgressStore } from '../stores/progressStore';
import { useExerciseStore } from '../stores/exerciseStore';
import { useGuitarStore } from '../stores/guitarStore';
import { recommendNext, type RecommendationReason } from '../lib/practicePlan';

// Small "what should I do next?" nudge. Surfaces spaced-repetition reviews that
// are due and a single recommended exercise, with a one-tap launch. Pure
// presentation over the practicePlan engine + the stores.

const REASON_META: Record<
  RecommendationReason,
  { badge: string; cta: string }
> = {
  review: { badge: 'Review due', cta: 'Review now' },
  'weak-area': { badge: 'Weak spot', cta: 'Practise' },
  new: { badge: 'Something new', cta: 'Start' },
  refresh: { badge: 'Keep it fresh', cta: 'Practise' },
};

const PracticePlanCard: React.FC<{ onPractice: () => void }> = ({ onPractice }) => {
  const { progress, getNextReviews } = useProgressStore();
  const { exercises, setSelectedCategory, setCurrentExercise, goToExercise } =
    useExerciseStore();
  const { instrument } = useGuitarStore();

  const dueReviews = getNextReviews();

  // Only recommend exercises playable on the current instrument.
  const available = exercises.filter(
    (e) => !e.instruments || e.instruments.includes(instrument)
  );

  const recommendation = recommendNext(available, progress, dueReviews);

  if (!recommendation) return null;

  const { exercise, reason, detail } = recommendation;
  const meta = REASON_META[reason];

  const launch = () => {
    setSelectedCategory('all');
    const idx = exercises.findIndex((e) => e.id === exercise.id);
    if (idx >= 0) {
      goToExercise(idx);
    } else {
      setCurrentExercise(exercise);
    }
    onPractice();
  };

  const dueCount = dueReviews.length;

  return (
    <button type="button" className="card launch-card" data-testid="practice-plan-card" onClick={launch}
      aria-label={`${meta.cta}: ${exercise.title}`} aria-describedby="practice-plan-detail">
      <span className="flex items-center justify-between gap-2 mb-3">
        <strong className="font-semibold text-fg-strong">Up next</strong>
        {dueCount > 0 && <span className="text-xs font-medium px-2 py-1 rounded-full bg-surface-sunken text-fg-muted">
          {dueCount} due
        </span>}
      </span>
      <span className="flex items-center justify-between gap-3 flex-wrap">
        <span className="min-w-0">
          <span className="block text-xs uppercase tracking-wide mb-1 text-fg-muted">{meta.badge}</span>
          <strong className="block font-medium text-fg-strong">{exercise.title}</strong>
          <span id="practice-plan-detail" className="block text-sm mt-1 text-fg-muted">{detail}</span>
        </span>
        <span className="launch-card-cta">{meta.cta}<span aria-hidden="true">→</span></span>
      </span>
    </button>
  );
};

export default PracticePlanCard;
