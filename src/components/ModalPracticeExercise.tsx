import React, { useState, useEffect, useId } from 'react';
import { Exercise } from '../types/exercise';
import { useGuitarStore } from '../stores/guitarStore';
import { useAudioStore } from '../stores/audioStore';
import { useExerciseStore } from '../stores/exerciseStore';
import { getScalePositions } from '../utils/fretboardCalculations';
import { getModeNotes, MODES } from '../lib/theoryEngine';
import { startDrone, stopDrone, initAudio } from '../lib/audioEngine';
import { normalizeNoteName } from '../types/guitar';
import Fretboard from './Fretboard';
import DisplayModeToggle from './DisplayModeToggle';
import PracticeRating from './PracticeRating';
import ActiveRecallPanel from './ActiveRecallPanel';
import { useActiveRecall } from '../hooks/useActiveRecall';
import { XIcon } from './icons';
import ScaleNotesDisplay from './ScaleNotesDisplay';
import './modalPractice.css';

interface ModalPracticeExerciseProps {
  exercise: Exercise;
}

// Map exercise IDs to initial mode selection
const EXERCISE_MODE_MAP: Record<string, string> = {
  'modal-ionian': 'ionian',
  'modal-1': 'dorian',
  'modal-2': 'mixolydian',
  'modal-3': 'lydian',
  'modal-4': 'phrygian',
  'modal-5': 'aeolian',
  'modal-6': 'dorian', // parallel comparison — any mode as default
  'modal-7': 'locrian',
  'modal-8': 'harmonic minor',
  'modal-9': 'melodic minor',
  'modal-10': 'blues',
};

// Group modes by category for organized display
const MODE_CATEGORIES = [
  { label: 'Diatonic', category: 'major' },
  { label: 'Harmonic Minor', category: 'harmonic-minor' },
  { label: 'Melodic Minor', category: 'melodic-minor' },
  { label: 'Symmetric', category: 'symmetric' },
  { label: 'Other', category: 'other' },
];

const ModalPracticeExercise: React.FC<ModalPracticeExerciseProps> = ({ exercise }) => {
  const { stringCount, tuning, fretCount, setHighlightedPositions, setSecondaryHighlightedPositions, setRootNote, setScaleContext, clearHighlights } = useGuitarStore();
  const recall = useActiveRecall({ exerciseId: exercise.id, exerciseType: exercise.type });
  const { droneConfig, setDroneConfig, isDroneActive, setDroneActive } = useAudioStore();
  const { isActive } = useExerciseStore();

  const [selectedMode, setSelectedMode] = useState('dorian');
  const [selectedKey, setSelectedKey] = useState('A');
  const [showCharacteristicNote, setShowCharacteristicNote] = useState(true);
  const [showFullFretboard, setShowFullFretboard] = useState(false);
  const detailsId = useId();
  const detailsHeadingId = useId();

  const keys = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

  const currentModeInfo = MODES.find(m => m.name === selectedMode);

  // Set initial mode based on exercise ID
  useEffect(() => {
    const mode = EXERCISE_MODE_MAP[exercise.id];
    if (mode) setSelectedMode(mode);
  }, [exercise.id]);

  const maxFret = showFullFretboard ? fretCount : 12;

  // Update fretboard when mode/key changes
  useEffect(() => {
    if (!isActive) return;

    try {
      const normalizedKey = normalizeNoteName(selectedKey);
      const scaleNotes = getModeNotes(normalizedKey, selectedMode);
      if (scaleNotes && scaleNotes.length > 0) {
        // When showCharacteristicNote is on, split scale into main + characteristic note positions
        if (showCharacteristicNote && currentModeInfo && currentModeInfo.characteristicDegree < scaleNotes.length) {
          const charNote = scaleNotes[currentModeInfo.characteristicDegree];
          const charNormalized = normalizeNoteName(charNote);
          const mainNotes = scaleNotes.filter((_, i) => i !== currentModeInfo.characteristicDegree);
          const mainPositions = getScalePositions(mainNotes, tuning, stringCount, maxFret);
          const charPositions = getScalePositions([charNormalized], tuning, stringCount, maxFret);
          setHighlightedPositions(mainPositions);
          setSecondaryHighlightedPositions(charPositions);
        } else {
          const positions = getScalePositions(scaleNotes, tuning, stringCount, maxFret);
          setHighlightedPositions(positions);
          setSecondaryHighlightedPositions([]);
        }
        setRootNote(normalizedKey);
        setScaleContext({ root: selectedKey, name: selectedMode });
      }
    } catch (e) {
      console.error('Error getting mode notes:', e);
    }
  }, [selectedMode, selectedKey, showCharacteristicNote, showFullFretboard, isActive, stringCount, tuning,
      currentModeInfo, maxFret, setHighlightedPositions, setSecondaryHighlightedPositions, setRootNote, setScaleContext]);

  // Update drone when key changes
  useEffect(() => {
    if (isDroneActive) {
      setDroneConfig({ note: selectedKey, octave: 2 });
    }
  }, [selectedKey, isDroneActive, setDroneConfig]);

  // Cleanup on unmount
  useEffect(() => () => {
    clearHighlights();
    if (useAudioStore.getState().isDroneActive) {
      stopDrone();
      setDroneActive(false);
    }
  }, [clearHighlights, setDroneActive]);

  const handleToggleDrone = async () => {
    await initAudio();

    if (isDroneActive) {
      stopDrone();
      setDroneActive(false);
    } else {
      setDroneConfig({ note: selectedKey, octave: 2 });
      startDrone({ note: selectedKey, octave: 2, volume: droneConfig.volume, waveform: droneConfig.waveform });
      setDroneActive(true);
    }
  };

  return (
    <div className="space-y-6">
      <div className="modal-practice-layout">
        <Fretboard
          hideNoteNames={recall.hideNames}
          revealedPositions={recall.revealed}
          onNoteClick={recall.active ? recall.onFretClick : undefined}
        />
        <aside className="modal-practice-controls" aria-label="Mode practice controls">
          <div className="modal-practice-heading">
            <strong>{selectedKey} {currentModeInfo?.displayName}</strong>
            {currentModeInfo && <button type="button" className="course-help modal-practice-help"
              popoverTarget={detailsId} aria-haspopup="dialog">Mode details</button>}
          </div>
          <div className="modal-practice-selectors">
            <label>Mode
              <select value={selectedMode} onChange={event => setSelectedMode(event.target.value)}>
                {MODE_CATEGORIES.map(({ label, category }) => (
                  <optgroup key={category} label={label}>
                    {MODES.filter(mode => mode.category === category).map(mode =>
                      <option key={mode.name} value={mode.name}>{mode.displayName}</option>,
                    )}
                  </optgroup>
                ))}
              </select>
            </label>
            <label>Key
              <select value={selectedKey} onChange={event => setSelectedKey(event.target.value)}>
                {keys.map(key => <option key={key}>{key}</option>)}
              </select>
            </label>
          </div>
          <DisplayModeToggle />
          <label className="modal-practice-check">
            <input type="checkbox" checked={showCharacteristicNote}
              onChange={event => setShowCharacteristicNote(event.target.checked)} />
            Highlight characteristic note
          </label>
          <label className="modal-practice-check">
            <input type="checkbox" checked={showFullFretboard}
              onChange={event => setShowFullFretboard(event.target.checked)} />
            Highlight all frets
          </label>
          <div className="modal-practice-drone">
            <span>{selectedKey} drone</span>
            <button type="button" className="course-help" onClick={handleToggleDrone}>
              {isDroneActive ? 'Stop Drone' : 'Start Drone'}
            </button>
          </div>
        </aside>
      </div>
      {currentModeInfo && <section className="course-guide modal-practice-details" id={detailsId}
        popover="auto" role="dialog" aria-labelledby={detailsHeadingId}>
        <div className="course-guide-heading">
          <h3 id={detailsHeadingId}>{selectedKey} {currentModeInfo.displayName}</h3>
          <button type="button" className="course-guide-close" aria-label="Close mode details"
            popoverTarget={detailsId} popoverTargetAction="hide"><XIcon size={18} /></button>
        </div>
        <p>{currentModeInfo.description}</p>
        <p><strong>Characteristic note:</strong> {currentModeInfo.characteristicNote}</p>
        <ScaleNotesDisplay keyName={selectedKey} scaleName={selectedMode} displayName={currentModeInfo.displayName}
          formula={currentModeInfo.formula} />
        <p>Start or end on {selectedKey}. Emphasize the characteristic note and listen to how it sounds over the drone.</p>
      </section>}
      <ActiveRecallPanel recall={recall} />
      <PracticeRating exerciseId={exercise.id} exerciseType={exercise.type} />
    </div>
  );
};

export default ModalPracticeExercise;
