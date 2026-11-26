import React, { useState, useEffect } from 'react';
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
import CollapsibleSection from './CollapsibleSection';
import ExerciseControlGroup from './ExerciseControlGroup';
import ScaleNotesDisplay from './ScaleNotesDisplay';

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
  useEffect(() => {
    return () => {
      clearHighlights();
      if (isDroneActive) {
        stopDrone();
        setDroneActive(false);
      }
    };
  }, [clearHighlights, isDroneActive, setDroneActive]);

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
      {/* Mode Selection */}
      <ExerciseControlGroup label="Mode">
        <div className="space-y-2 pt-1">
          {MODE_CATEGORIES.map(cat => {
            const modesInCat = MODES.filter(m => m.category === cat.category);
            if (modesInCat.length === 0) return null;
            return (
              <div key={cat.category}>
                <div className="text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>{cat.label}</div>
                <div className="flex flex-wrap gap-1">
                  {modesInCat.map((mode) => (
                    <button
                      key={mode.name}
                      onClick={() => setSelectedMode(mode.name)}
                      className={`px-2 py-1.5 rounded-lg font-medium transition-all text-xs ${
                        selectedMode === mode.name ? 'btn-primary' : ''
                      }`}
                      style={selectedMode !== mode.name ? {
                        backgroundColor: 'var(--bg-tertiary)',
                        color: 'var(--text-secondary)',
                        minHeight: 'auto',
                      } : { minHeight: 'auto' }}
                    >
                      {mode.displayName}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </ExerciseControlGroup>

      {/* Key Selection */}
      <ExerciseControlGroup label="Key">
        <div className="flex flex-wrap gap-1 pt-1">
          {keys.map((key) => (
            <button
              key={key}
              onClick={() => setSelectedKey(key)}
              className={`px-3 py-2 rounded-lg font-medium transition-all min-w-[44px] ${
                selectedKey === key ? 'btn-primary' : ''
              }`}
              style={selectedKey !== key ? {
                backgroundColor: 'var(--bg-tertiary)',
                color: 'var(--text-secondary)'
              } : {}}
            >
              {key}
            </button>
          ))}
        </div>
      </ExerciseControlGroup>

      {/* Scale Notes Display */}
      {currentModeInfo && (
        <ScaleNotesDisplay
          keyName={selectedKey}
          scaleName={selectedMode}
          displayName={currentModeInfo.displayName}
          formula={currentModeInfo.formula}
        />
      )}

      {/* Mode Info */}
      {currentModeInfo && (
        <div className="p-4 rounded-lg" style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--accent-primary)' }}>
          <h4 className="font-medium mb-2" style={{ color: 'var(--accent-primary)' }}>{currentModeInfo.displayName}</h4>
          <p className="text-sm mb-2" style={{ color: 'var(--text-secondary)' }}>
            {currentModeInfo.description}
          </p>
          <p className="text-sm" style={{ color: 'var(--text-primary)' }}>
            <strong>Characteristic Note:</strong> {currentModeInfo.characteristicNote}
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            This note distinguishes the mode from its neighbors. Emphasize it in your playing.
          </p>
        </div>
      )}

      {/* Drone Control */}
      <div className="flex items-center justify-between p-4 rounded-lg" style={{ backgroundColor: 'var(--bg-tertiary)' }}>
        <div>
          <h4 className="font-medium" style={{ color: 'var(--text-primary)' }}>Drone</h4>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Play a {selectedKey} drone to practice over
          </p>
        </div>
        <button
          onClick={handleToggleDrone}
          className="px-6 py-2 rounded-lg font-medium transition-colors text-white"
          style={{ backgroundColor: isDroneActive ? 'var(--error)' : 'var(--success)' }}
        >
          {isDroneActive ? 'Stop Drone' : 'Start Drone'}
        </button>
      </div>

      {/* Embedded Fretboard */}
      <div className="card p-4">
        <Fretboard
          interactive={true}
          hideNoteNames={recall.hideNames}
          revealedPositions={recall.revealed}
          onNoteClick={recall.active ? recall.onFretClick : undefined}
        />
      </div>

      {/* Display Options */}
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm min-h-[var(--target-min)]" style={{ color: 'var(--text-primary)' }}>
          <input
            type="checkbox"
            checked={showCharacteristicNote}
            onChange={(e) => setShowCharacteristicNote(e.target.checked)}
            className="rounded"
          />
          Highlight characteristic note
        </label>
        <label className="flex items-center gap-2 text-sm min-h-[var(--target-min)]" style={{ color: 'var(--text-primary)' }}>
          <input
            type="checkbox"
            checked={showFullFretboard}
            onChange={(e) => setShowFullFretboard(e.target.checked)}
            className="rounded"
          />
          Full fretboard
        </label>
        <DisplayModeToggle />
      </div>

      {/* Practice Tips */}
      <CollapsibleSection title="Practice Tips" defaultOpen={false} titleColor="var(--warning)">
        <div className="p-4 rounded-lg" style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--warning)' }}>
          <ul className="text-sm space-y-1 list-disc list-inside" style={{ color: 'var(--text-secondary)' }}>
            <li>Start and end your phrases on the root note ({selectedKey})</li>
            <li>Emphasize the characteristic note ({currentModeInfo?.characteristicNote})</li>
            <li>Try playing the scale ascending and descending</li>
            <li>Create short melodic phrases using the highlighted notes</li>
            <li>Listen to how the mode sounds against the drone</li>
          </ul>
        </div>
      </CollapsibleSection>

      {/* Self-Assessment */}
      <ActiveRecallPanel recall={recall} />
      <PracticeRating exerciseId={exercise.id} exerciseType={exercise.type} />
    </div>
  );
};

export default ModalPracticeExercise;
