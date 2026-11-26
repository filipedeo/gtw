import React, { useState } from 'react';
import { useProgressStore } from '../stores/progressStore';
import { useExerciseStore } from '../stores/exerciseStore';
import { useGuitarStore } from '../stores/guitarStore';
import {
  buildReviewQueue,
  nextInQueue,
  queueProgress,
  type ReviewQueueEntry,
} from '../lib/reviewSession';

// One-tap spaced-repetition review session. When SM-2 has exercises due, this
// surfaces a "Review due (N)" call to action; starting it walks the learner
// through every due exercise, most-overdue first, with a persistent progress
// banner. Purely additive over the stores + the reviewSession engine.

const ReviewSessionCard: React.FC<{ onPractice: () => void }> = ({ onPractice }) => {
  const { getNextReviews } = useProgressStore();
  const { exercises, setSelectedCategory, setCurrentExercise, goToExercise } =
    useExerciseStore();
  const { instrument } = useGuitarStore();

  const [session, setSession] = useState<ReviewQueueEntry[] | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);

  const dueQueue = session ? null : buildReviewQueue(getNextReviews(), exercises, instrument);

  const launch = (exerciseId: string) => {
    setSelectedCategory('all');
    const idx = exercises.findIndex((e) => e.id === exerciseId);
    if (idx >= 0) {
      goToExercise(idx);
    } else {
      const ex = exercises.find((e) => e.id === exerciseId);
      if (ex) setCurrentExercise(ex);
    }
    setCurrentId(exerciseId);
    onPractice();
  };

  const startSession = () => {
    if (!dueQueue?.length) return;
    setSession(dueQueue);
    launch(dueQueue[0].exerciseId);
  };

  const goNext = () => {
    if (!session) return;
    const next = nextInQueue(session, currentId);
    if (next) {
      launch(next.exerciseId);
    } else {
      endSession();
    }
  };

  const endSession = () => {
    setSession(null);
    setCurrentId(null);
  };

  // Active session: persistent progress banner.
  if (session) {
    const { position, total } = queueProgress(session, currentId);
    const current = session.find((q) => q.exerciseId === currentId);
    const isLast = !nextInQueue(session, currentId);
    return (
      <div
        className="rounded-lg border border-accent/40 bg-accent/5 p-4"
        role="region"
        aria-label="Review session in progress"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-accent">
              Review session
            </p>
            <p className="truncate text-sm text-fg">
              {position > 0 ? `Reviewing ${position} of ${total}` : `${total} due`}
              {current ? ` — ${current.title}` : ''}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={endSession}
              className="rounded-md px-3 py-1.5 text-sm text-fg-muted hover:text-fg"
            >
              End
            </button>
            <button
              type="button"
              onClick={goNext}
              className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent hover:opacity-90"
            >
              {isLast ? 'Finish review' : 'Next \u2192'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // No session running: only nudge when something is actually due.
  if (!dueQueue?.length) return null;
  const dueCount = dueQueue.length;

  return (
    <button type="button" onClick={startSession} aria-label="Start review" aria-describedby="review-due-detail"
      className="launch-card flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent/40 bg-accent/5 p-4">
      <span className="min-w-0">
        <strong className="block text-xs font-semibold uppercase tracking-wide text-accent">Review due</strong>
        <span id="review-due-detail" className="block text-sm text-fg">
          {dueCount} {dueCount === 1 ? 'exercise is' : 'exercises are'} ready to review
        </span>
      </span>
      <span className="launch-card-cta">Start review<span aria-hidden="true">→</span></span>
    </button>
  );
};

export default ReviewSessionCard;
