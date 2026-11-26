import React, { useEffect, useState, useMemo, useRef, lazy, Suspense } from 'react';
import { useExerciseStore } from '../stores/exerciseStore';
import { useGuitarStore } from '../stores/guitarStore';
import { useProgressStore } from '../stores/progressStore';
import { getExercises, formatTypeLabel } from '../api/exercises';
import { useSwipe } from '../hooks/useSwipe';
import LoadingSpinner from './LoadingSpinner';
import ErrorBoundary from './ErrorBoundary';
import { Button, Chip } from './ui';
import { WrenchIcon, VolumeIcon, XIcon } from './icons';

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

const ExerciseContainer: React.FC = () => {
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
  const exerciseHeadingRef = useRef<HTMLHeadingElement>(null);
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

  // Filter exercises by instrument first, then derive categories from that
  const instrumentExercises = useMemo(() =>
    exercises.filter(ex => {
      const instruments = ex.instruments ?? ['guitar', 'bass'];
      return instruments.includes(instrument);
    }),
    [exercises, instrument]
  );

  const categories = useMemo(() => {
    const seen = new Map<string, number>();
    for (const ex of instrumentExercises) {
      seen.set(ex.type, (seen.get(ex.type) ?? 0) + 1);
    }
    return Array.from(seen.entries()).map(([type, count]) => ({
      type,
      label: formatTypeLabel(type),
      count,
    }));
  }, [instrumentExercises]);

  const filteredExercises = useMemo(() =>
    selectedCategory === 'all'
      ? instrumentExercises
      : instrumentExercises
          .filter(ex => ex.type === selectedCategory)
          .sort((a, b) => a.difficulty - b.difficulty),
    [instrumentExercises, selectedCategory]
  );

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

  // When instrument changes, reset to 'all' if current category is empty for new instrument
  useEffect(() => {
    if (!inStudio && selectedCategory !== 'all') {
      const hasExercises = instrumentExercises.some(ex => ex.type === selectedCategory);
      if (!hasExercises) {
        setSelectedCategory('all');
      }
    }
  }, [inStudio, instrumentExercises, selectedCategory, setSelectedCategory]);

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
    if (filteredIndex < filteredExercises.length - 1) {
      setCurrentExercise(filteredExercises[filteredIndex + 1]);
    }
  };

  // Swipe navigation for mobile
  useSwipe(containerRef, {
    onSwipeLeft: goToNextFiltered,
    onSwipeRight: goToPreviousFiltered,
  });

  // Go to a specific exercise by its index in the filtered list
  const goToFilteredExercise = (index: number) => {
    if (index >= 0 && index < filteredExercises.length) {
      setCurrentExercise(filteredExercises[index]);
    }
  };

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
            <ImprovStudio exercise={currentExercise} />
          </Suspense>
        </ErrorBoundary>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="card" data-exercise-container>
      {/* Category Filter */}
      <div className="flex gap-2 mb-4 pb-4 border-b border-line overflow-x-auto sm:flex-wrap sm:overflow-x-visible">
        <Chip
          selected={selectedCategory === 'all'}
          onClick={() => setSelectedCategory('all')}
          className="phone-touch shrink-0"
        >
          All ({instrumentExercises.length})
        </Chip>
        {categories.map(cat => (
          <Chip
            key={cat.type}
            selected={selectedCategory === cat.type}
            onClick={() => setSelectedCategory(cat.type)}
            className="phone-touch shrink-0"
          >
            {cat.label} ({cat.count})
          </Chip>
        ))}
      </div>

      {/* Exercise Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-2">
          <button
            onClick={goToPreviousFiltered}
            disabled={filteredIndex <= 0}
            className="btn-secondary whitespace-nowrap max-sm:px-3 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            ← Prev
          </button>
          <span className="text-sm px-2 sm:px-4 whitespace-nowrap text-fg-muted tabular-nums">
            {filteredExercises.length > 0 ? filteredIndex + 1 : 0} / {filteredExercises.length}
          </span>
          <button
            onClick={goToNextFiltered}
            disabled={filteredIndex >= filteredExercises.length - 1}
            className="btn-secondary whitespace-nowrap max-sm:px-3 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Next →
          </button>
        </div>
        
        {/* Exercise Selector Dropdown */}
        <select
          value={filteredIndex >= 0 ? filteredIndex : ''}
          onChange={(e) => goToFilteredExercise(parseInt(e.target.value))} aria-label="Select exercise"
          className="w-full sm:w-auto min-w-0 px-3 py-2 rounded-lg text-sm sm:max-w-[300px]"
        >
          {filteredExercises.map((ex, idx) => (
            <option key={ex.id} value={idx}>
              {ex.title}
            </option>
          ))}
        </select>
      </div>

      {/* Current Exercise Header */}
      {currentExercise && (
        <header className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 ref={exerciseHeadingRef} tabIndex={-1} className="text-xl font-bold text-fg-strong">
              {currentExercise.title}
            </h2>
            {currentExercise.instructions.length > 0 && (
              <Button variant="secondary" aria-haspopup="dialog" popoverTarget="practice-exercise-instructions">Instructions</Button>
            )}
          </div>
          <p className="mt-1 text-fg">{currentExercise.description}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
            <span>{formatTypeLabel(currentExercise.type)}</span>
            <span>Difficulty {currentExercise.difficulty}/5</span>
            {currentExercise.audioRequired && <span className="inline-flex items-center gap-1"><VolumeIcon size={14} /> Audio</span>}
          </div>
          {currentExercise.instructions.length > 0 && (
            <section key={currentExercise.id} id="practice-exercise-instructions" className="exercise-guide"
              popover="auto" role="dialog" aria-labelledby="practice-exercise-instructions-title">
              <header>
                <h3 id="practice-exercise-instructions-title">Instructions: {currentExercise.title}</h3>
                <Button variant="ghost" iconOnly aria-label="Close instructions"
                  popoverTarget="practice-exercise-instructions" popoverTargetAction="hide"><XIcon size={18} /></Button>
              </header>
              <ol>{currentExercise.instructions.map((instruction, idx) => <li key={idx}>{instruction}</li>)}</ol>
            </section>
          )}
        </header>
      )}

      {/* Exercise Content */}
      <div className="min-h-[200px]">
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
