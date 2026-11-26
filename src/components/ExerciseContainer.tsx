import React, { useEffect, useState, useMemo, useRef, lazy, Suspense, type RefObject } from 'react';
import { useExerciseStore } from '../stores/exerciseStore';
import { useGuitarStore } from '../stores/guitarStore';
import { useProgressStore } from '../stores/progressStore';
import { getExercises, formatTypeLabel } from '../api/exercises';
import type { Exercise } from '../types/exercise';
import { useSwipe } from '../hooks/useSwipe';
import LoadingSpinner from './LoadingSpinner';
import ErrorBoundary from './ErrorBoundary';
import { Button } from './ui';
import { WrenchIcon } from './icons';
import CourseHeader from './CourseHeader';

// Lazy load exercise components for code splitting
const NoteIdentificationExercise = lazy(() => import('./NoteIdentificationExercise'));
const ModalPracticeExercise = lazy(() => import('./ModalPracticeExercise'));
const CAGEDExercise = lazy(() => import('./CAGEDExercise'));
const IntervalRecognitionExercise = lazy(() => import('./IntervalRecognitionExercise'));
const ChordVoicingExercise = lazy(() => import('./ChordVoicingExercise'));
const EarTrainingExercise = lazy(() => import('./EarTrainingExercise'));
const AdvancedEarTrainingExercise = lazy(() => import('./AdvancedEarTrainingExercise'));
const ThreeNPSExercise = lazy(() => import('./ThreeNPSExercise'));
const PentatonicExercise = lazy(() => import('./PentatonicExercise'));
const ChordProgressionExercise = lazy(() => import('./ChordProgressionExercise'));
const JamModeExercise = lazy(() => import('./JamModeExercise'));
const ImprovStudio = lazy(() => import('./ImprovStudio'));
const ArpeggioExercise = lazy(() => import('./ArpeggioExercise'));
const WalkingBassExercise = lazy(() => import('./WalkingBassExercise'));
const BassPositionExercise = lazy(() => import('./BassPositionExercise'));
const ChordScaleExercise = lazy(() => import('./ChordScaleExercise'));
const CircleOfFifthsExercise = lazy(() => import('./CircleOfFifthsExercise'));
const NoteSpeedExercise = lazy(() => import('./NoteSpeedExercise'));
const ChordLibraryExercise = lazy(() => import('./ChordLibraryExercise'));
const RhythmExercise = lazy(() => import('./RhythmExercise'));

const ExerciseContainer: React.FC<{ exerciseHeadingRef: RefObject<HTMLHeadingElement | null> }> = ({ exerciseHeadingRef }) => {
  const {
    exercises,
    currentExercise,
    isActive,
    sessionResults,
    startExercise,
    setExercises,
    setCurrentExercise,
    selectedCategory,
    setSelectedCategory,
  } = useExerciseStore();

  const { instrument, stringCount, tuning } = useGuitarStore();
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLElement>(null);
  const inStudio = currentExercise?.type === 'improv-studio';
  // Rhythm owns its round results. Quiz sessions share the result from useExercise.
  const lastResult = sessionResults[sessionResults.length - 1];
  const result = !isActive && currentExercise?.type !== 'rhythm' && lastResult?.exerciseId === currentExercise?.id
    ? lastResult : undefined;

  useEffect(() => {
    if (result) resultRef.current?.focus();
  }, [result]);

  const focusExerciseHeading = () => requestAnimationFrame(() => exerciseHeadingRef.current?.focus());

  const categories = useMemo(() => {
    const groups = new Map<string, Exercise[]>();
    for (const ex of exercises) {
      if (ex.type === 'improv-studio' || (ex.instruments && !ex.instruments.includes(instrument))) continue;
      const group = groups.get(ex.type);
      if (group) group.push(ex);
      else groups.set(ex.type, [ex]);
    }
    return Array.from(groups, ([type, items]) => ({
      type,
      label: formatTypeLabel(type),
      items: items.sort((a, b) => a.difficulty - b.difficulty),
    }));
  }, [exercises, instrument]);
  const allExercises = useMemo(() => categories.flatMap(group => group.items), [categories]);
  const activeCategory = categories.find(group => group.type === selectedCategory);
  const filteredExercises = activeCategory?.items ?? allExercises;

  // Calculate the current index within the filtered list
  const filteredIndex = useMemo(() => {
    if (!currentExercise) return -1;
    return filteredExercises.findIndex(ex => ex.id === currentExercise.id);
  }, [filteredExercises, currentExercise]);

  // Load exercises on mount
  useEffect(() => {
    const loadExercises = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const data = await getExercises();
        setExercises(data);
        if (data.length > 0) {
          if (!useExerciseStore.getState().currentExercise) {
            const lastId = useProgressStore.getState().lastExerciseId;
            setCurrentExercise((lastId && data.find(e => e.id === lastId)) || data[0]);
          }
        }
      } catch (error) {
        setLoadError(error instanceof Error ? error.message : 'Failed to load exercises');
      } finally {
        setIsLoading(false);
      }
    };
    loadExercises();
  }, [setExercises, setCurrentExercise]);

  // Remember the last-viewed exercise so the next visit resumes it (P1#1).
  useEffect(() => {
    if (currentExercise) useProgressStore.getState().setLastExercise(currentExercise.id);
  }, [currentExercise]);

  // Retry loading exercises
  const handleRetryLoad = () => {
    setLoadError(null);
    setIsLoading(true);
    getExercises()
      .then((data) => {
        setExercises(data);
        if (data.length > 0) {
          if (!useExerciseStore.getState().currentExercise) setCurrentExercise(data[0]);
        }
      })
      .catch((error) => {
        setLoadError(error instanceof Error ? error.message : 'Failed to load exercises');
      })
      .finally(() => {
        setIsLoading(false);
      });
  };

  useEffect(() => {
    if (!inStudio && selectedCategory !== 'all' && !activeCategory) setSelectedCategory('all');
  }, [inStudio, activeCategory, selectedCategory, setSelectedCategory]);

  // When category changes, if current exercise is not in filtered list, select first filtered exercise
  useEffect(() => {
    if (!inStudio && filteredExercises.length > 0 && filteredIndex === -1) {
      setCurrentExercise(filteredExercises[0]);
    }
  }, [inStudio, filteredExercises, filteredIndex, setCurrentExercise]);

  // Navigate to previous exercise within filtered list
  const goToPreviousFiltered = () => {
    if (filteredIndex > 0) {
      setCurrentExercise(filteredExercises[filteredIndex - 1]);
    }
  };

  // Navigate to next exercise within filtered list
  const goToNextFiltered = () => {
    if (filteredIndex >= 0 && filteredIndex < filteredExercises.length - 1) {
      setCurrentExercise(filteredExercises[filteredIndex + 1]);
    }
  };

  // Swipe navigation for mobile
  useSwipe(containerRef, {
    onSwipeLeft: inStudio ? undefined : goToNextFiltered,
    onSwipeRight: inStudio ? undefined : goToPreviousFiltered,
  });

  const renderExercise = () => {
    if (!currentExercise) {
      return (
        <div className="text-center py-12">
          <p className="text-fg-muted">Select an exercise to begin</p>
        </div>
      );
    }

    switch (currentExercise.type) {
      case 'note-identification':
        return <NoteIdentificationExercise exercise={currentExercise} />;
      case 'modal-practice':
        return <ModalPracticeExercise exercise={currentExercise} />;
      case 'caged-system':
        return <CAGEDExercise exercise={currentExercise} />;
      case 'interval-recognition':
        return <IntervalRecognitionExercise exercise={currentExercise} />;
      case 'chord-voicing':
        return <ChordVoicingExercise exercise={currentExercise} />;
      case 'ear-training':
        return <EarTrainingExercise exercise={currentExercise} />;
      case 'ear-advanced':
        return <AdvancedEarTrainingExercise exercise={currentExercise} />;
      case 'three-nps':
        return <ThreeNPSExercise exercise={currentExercise} />;
      case 'pentatonic':
        return <PentatonicExercise exercise={currentExercise} />;
      case 'chord-progression':
        return <ChordProgressionExercise exercise={currentExercise} />;
      case 'jam-mode':
        return <JamModeExercise exercise={currentExercise} />;
      case 'arpeggio':
        return <ArpeggioExercise exercise={currentExercise} />;
      case 'bass-technique':
        if (currentExercise.id.startsWith('bass-walk')) return <WalkingBassExercise exercise={currentExercise} />;
        return <BassPositionExercise exercise={currentExercise} />;
      case 'chord-scale':
        return <ChordScaleExercise exercise={currentExercise} />;
      case 'circle-of-fifths':
        return <CircleOfFifthsExercise exercise={currentExercise} />;
      case 'note-speed':
        return <NoteSpeedExercise exercise={currentExercise} />;
      case 'chord-library':
        return <ChordLibraryExercise exercise={currentExercise} />;
      case 'rhythm':
        return <RhythmExercise exercise={currentExercise} />;
      default:
        return (
          <div className="text-center py-12">
            <div className="flex justify-center mb-4"><WrenchIcon size={36} className="text-fg-muted" /></div>
            <p className="text-fg">
              Exercise type "{currentExercise.type}" coming soon!
            </p>
            <p className="text-sm mt-2 text-fg-muted">
              This exercise is being developed. Try Note Identification or Modal Practice for now.
            </p>
          </div>
        );
    }
  };

  // Show loading state while fetching exercises
  if (isLoading) {
    return (
      <div className="card">
        <LoadingSpinner message="Loading exercises..." size="lg" />
      </div>
    );
  }

  // Show error state if loading failed
  if (loadError) {
    return (
      <div className="card">
        <div className="text-center py-12">
          <div
            className="w-12 h-12 mx-auto mb-4 rounded-full flex items-center justify-center bg-danger text-white text-2xl font-bold"
          >
            !
          </div>
          <p className="mb-4 text-fg">
            {loadError}
          </p>
          <button onClick={handleRetryLoad} className="btn-primary">
            Try Again
          </button>
        </div>
      </div>
    );
  }

  // The studio owns its picker, guide, and transport. Do not attach the
  // library's swipe navigation to its scrollable neck and timeline.
  if (currentExercise?.type === 'improv-studio') {
    return (
      <div className="improv-workspace" data-exercise-container>
        <ErrorBoundary key={currentExercise.id}>
          <Suspense fallback={<LoadingSpinner message="Loading Improv Studio..." />}>
            <ImprovStudio exercise={currentExercise} headingRef={exerciseHeadingRef} />
          </Suspense>
        </ErrorBoundary>
      </div>
    );
  }

  return (
    <div ref={containerRef} data-exercise-container>
      {currentExercise && (
        <CourseHeader workspace="Practice" topic={formatTypeLabel(currentExercise.type)}
          difficulty={currentExercise.difficulty} title={currentExercise.title} description={currentExercise.description}
          headingRef={exerciseHeadingRef} audio={currentExercise.audioRequired} pickerId="practice-exercise-picker"
          guide={currentExercise.instructions.length > 0
            ? <ol>{currentExercise.instructions.map((instruction, index) => <li key={index}>{instruction}</li>)}</ol>
            : undefined}>
          <select id="practice-exercise-picker" value={currentExercise.id}
            onChange={event => {
              const next = filteredExercises.find(exercise => exercise.id === event.target.value);
              if (next) setCurrentExercise(next);
            }}>
            {(activeCategory ? [activeCategory] : categories).map(group =>
              <optgroup key={group.type} label={group.label}>
                {group.items.map(exercise => <option key={exercise.id} value={exercise.id}>{exercise.title}</option>)}
              </optgroup>,
            )}
          </select>
          <div className="practice-picker-nav">
            <div className="practice-topic">
              <label htmlFor="practice-topic-picker">Topic</label>
              <select id="practice-topic-picker" value={activeCategory?.type ?? 'all'} onChange={event => setSelectedCategory(event.target.value)}>
                <option value="all">All topics ({allExercises.length})</option>
                {categories.map(group => <option key={group.type} value={group.type}>{group.label} ({group.items.length})</option>)}
              </select>
            </div>
            <div className="practice-steps" role="group" aria-label="Browse exercises">
              <Button variant="secondary" iconOnly aria-label="Previous exercise" disabled={filteredIndex <= 0}
                onClick={goToPreviousFiltered}><span aria-hidden="true">←</span></Button>
              <span aria-label={`${filteredIndex + 1} of ${filteredExercises.length}`}>{filteredIndex + 1} / {filteredExercises.length}</span>
              <Button variant="secondary" iconOnly aria-label="Next exercise" disabled={filteredIndex >= filteredExercises.length - 1}
                onClick={goToNextFiltered}><span aria-hidden="true">→</span></Button>
            </div>
          </div>
        </CourseHeader>
      )}

      <div className="practice-exercise-stage">
        {/*
          Remount the active exercise whenever the fretboard config changes
          (instrument / string count / tuning). Exercises cache a generated
          question (e.g. a highlighted fret position) in local state; if the
          board shrinks under them — e.g. Guitar 6-string -> Bass 4-string — a
          stale position becomes out of range, producing an unanswerable
          "String -1" with no highlight. Keying on the config forces a fresh,
          valid question for the new instrument/tuning across every exercise.
        */}
        <ErrorBoundary key={`${currentExercise?.id ?? 'none'}::${instrument}::${stringCount}::${tuning.name}`}>
          <Suspense fallback={<LoadingSpinner message="Loading exercise..." />}>
            {renderExercise()}
          </Suspense>
        </ErrorBoundary>
      </div>

      {result && (
        <section ref={resultRef} className="mt-6 rounded-lg border border-line bg-surface-sunken p-4"
          aria-labelledby="quiz-result-heading" tabIndex={-1}>
          <h3 id="quiz-result-heading" className="text-lg font-semibold text-fg-strong">Round complete</h3>
          <p className="mt-1 text-sm text-fg">
            {Math.round(result.score * result.attempts)} of {result.attempts} correct · {Math.round(result.score * 100)}%
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => { startExercise(); focusExerciseHeading(); }}>Practice again</Button>
            {filteredIndex < filteredExercises.length - 1 && (
              <Button variant="secondary" onClick={() => { goToNextFiltered(); focusExerciseHeading(); }}>Next exercise</Button>
            )}
          </div>
        </section>
      )}

    </div>
  );
};

export default ExerciseContainer;
