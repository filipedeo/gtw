import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import * as Tone from 'tone';
import { Interval, Note } from 'tonal';
import { Exercise } from '../types/exercise';
import { useGuitarStore } from '../stores/guitarStore';
import { useExerciseStore } from '../stores/exerciseStore';
import { initAudio, playChord } from '../lib/audioEngine';
import { buildProgressionChords, getChordNotes, getModeNotes, NOTE_NAMES } from '../lib/theoryEngine';
import { getScalePositions } from '../utils/fretboardCalculations';
import { normalizeNoteName } from '../types/guitar';
import { JAM_PROGRESSIONS } from '../data/jamProgressions';
import Fretboard from './Fretboard';
import DisplayModeToggle from './DisplayModeToggle';
import PracticeRating from './PracticeRating';
import ActiveRecallPanel from './ActiveRecallPanel';
import { useActiveRecall } from '../hooks/useActiveRecall';
import CollapsibleSection from './CollapsibleSection';
import ExerciseControlGroup from './ExerciseControlGroup';
import ScaleNotesDisplay from './ScaleNotesDisplay';

interface JamModeExerciseProps {
  exercise: Exercise;
}

const KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

// Map exercise IDs to default genre filter for initial progression selection
const EXERCISE_GENRE_MAP: Record<string, string> = {
  'jam-1': 'Blues',
  'jam-2': 'Rock',
  'jam-3': 'Pop',
  'jam-4': 'Jazz',
};

function getDefaultProgressionIndex(exerciseId: string): number {
  const genre = EXERCISE_GENRE_MAP[exerciseId];
  if (!genre) return 0;
  const idx = JAM_PROGRESSIONS.findIndex(p => p.genre === genre);
  return idx >= 0 ? idx : 0;
}

/** Convert chord data (root + semitone intervals) to playable note names with octaves */
function chordToNotes(root: string, intervals: number[]): string[] {
  const rootIndex = NOTE_NAMES.indexOf(root);
  if (rootIndex === -1) return [];
  return intervals.map(semitones => {
    const noteIndex = (rootIndex + semitones) % 12;
    const octave = semitones >= 12 ? 4 : 3;
    return `${NOTE_NAMES[noteIndex]}${octave}`;
  });
}

/** Get unique genres from progressions, preserving order of first appearance */
function getGenres(): string[] {
  const seen = new Set<string>();
  const genres: string[] = [];
  for (const p of JAM_PROGRESSIONS) {
    if (!seen.has(p.genre)) {
      seen.add(p.genre);
      genres.push(p.genre);
    }
  }
  return genres;
}

const JamModeExercise: React.FC<JamModeExerciseProps> = ({ exercise }) => {
  const {
    stringCount,
    tuning,
    fretCount,
    setHighlightedPositions,
    setSecondaryHighlightedPositions,
    setRootNote,
    setScaleContext,
    clearHighlights,
  } = useGuitarStore();
  const recall = useActiveRecall({ exerciseId: exercise.id, exerciseType: exercise.type });
  const { isActive } = useExerciseStore();

  const [selectedKey, setSelectedKey] = useState('A');
  const [selectedProgressionIndex, setSelectedProgressionIndex] = useState(() =>
    getDefaultProgressionIndex(exercise.id)
  );
  const [bpm, setBpm] = useState(120);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentChordIndex, setCurrentChordIndex] = useState(0);
  const [showFullFretboard, setShowFullFretboard] = useState(false);

  const loopRef = useRef<Tone.Loop | null>(null);
  const isPlayingRef = useRef(false);

  const progression = JAM_PROGRESSIONS[selectedProgressionIndex];
  const genres = getGenres();
  const chords = useMemo(() => buildProgressionChords(selectedKey, progression.degrees), [selectedKey, progression]);
  const currentChord = chords[currentChordIndex % chords.length];
  const chordNoteNames = useMemo(() => {
    if (!currentChord) return [];
    const distance = ((Note.chroma(currentChord.root) ?? 0) - (Note.chroma(selectedKey) ?? 0) + 12) % 12;
    const root = Note.transpose(selectedKey, Interval.fromSemitones(distance));
    const quality = currentChord.intervals[2] === 6 ? 'dim' : currentChord.intervals[1] === 3 ? 'm' : '';
    return getChordNotes(`${root}${quality}`);
  }, [currentChord, selectedKey]);
  const chordNoteSpellings = useMemo(() => {
    const names: string[] = [];
    for (const name of chordNoteNames) {
      const pitch = Note.chroma(name);
      if (pitch !== undefined) names[pitch] = name;
    }
    return names;
  }, [chordNoteNames]);

  // Reset progression index when exercise changes
  useEffect(() => {
    const idx = getDefaultProgressionIndex(exercise.id);
    setSelectedProgressionIndex(idx);
  }, [exercise.id]);

  const maxFret = showFullFretboard ? fretCount : 12;

  // Update fretboard scale highlights when key/progression/chord changes
  useEffect(() => {
    if (!isActive) return;

    try {
      const normalizedKey = normalizeNoteName(selectedKey);
      const scaleNotes = getModeNotes(normalizedKey, progression.suggestedScale);

      if (scaleNotes && scaleNotes.length > 0) {
        // Primary: full suggested scale
        const scalePositions = getScalePositions(scaleNotes, tuning, stringCount, maxFret);
        setHighlightedPositions(scalePositions);
        setRootNote(normalizedKey);
        setScaleContext({ root: selectedKey, name: progression.suggestedScale });

        setSecondaryHighlightedPositions(getScalePositions(chordNoteNames, tuning, stringCount, maxFret));
      }
    } catch (e) {
      console.error('Error updating jam fretboard:', e);
    }
  }, [
    selectedKey, progression, chordNoteNames, isActive, stringCount, tuning, maxFret,
    setHighlightedPositions, setSecondaryHighlightedPositions, setRootNote, setScaleContext,
  ]);

  const stopJam = useCallback(() => {
    if (loopRef.current) {
      loopRef.current.stop();
      loopRef.current.dispose();
      loopRef.current = null;
    }
    // Do NOT stop/cancel the global Transport here — the metronome may be
    // scheduled on it too. Disposing our own Loop above removes only the jam's
    // scheduled events, leaving any running metronome untouched.
    isPlayingRef.current = false;
    setIsPlaying(false);
    setCurrentChordIndex(0);
  }, []);

  const startJam = useCallback(async () => {
    await initAudio();
    await Tone.start();

    if (chords.length === 0) return;

    const transport = Tone.getTransport();
    transport.bpm.value = bpm;
    // Dispose any previous jam loop instead of calling transport.cancel(), which
    // would also wipe the metronome's scheduled events on the shared Transport.
    if (loopRef.current) {
      loopRef.current.stop();
      loopRef.current.dispose();
      loopRef.current = null;
    }

    let beatIndex = 0;
    const totalBeats = chords.length * progression.beatsPerChord;

    loopRef.current = new Tone.Loop((time) => {
      const chordIndex = Math.floor(beatIndex / progression.beatsPerChord) % chords.length;

      // Update UI on main thread
      Tone.getDraw().schedule(() => {
        setCurrentChordIndex(chordIndex);
      }, time);

      // Play chord on first beat of each chord
      if (beatIndex % progression.beatsPerChord === 0) {
        const chord = chords[chordIndex];
        const notes = chordToNotes(chord.root, chord.intervals);
        const chordDuration = (60 / bpm) * progression.beatsPerChord * 0.9;
        playChord(notes, { duration: chordDuration });
      }

      beatIndex = (beatIndex + 1) % totalBeats;
    }, '4n');

    loopRef.current.start(0);
    // Only start the shared Transport if it isn't already running (the metronome
    // may have started it). Restarting a running Transport resets its position.
    if (transport.state !== 'started') {
      transport.start();
    }
    isPlayingRef.current = true;
    setIsPlaying(true);
  }, [chords, progression, bpm]);

  const handleTogglePlayback = useCallback(async () => {
    if (isPlayingRef.current) {
      stopJam();
    } else {
      await startJam();
    }
  }, [startJam, stopJam]);

  // Stop playback when BPM changes while playing
  useEffect(() => {
    if (isPlayingRef.current) {
      Tone.getTransport().bpm.value = bpm;
    }
  }, [bpm]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (loopRef.current) {
        loopRef.current.stop();
        loopRef.current.dispose();
        loopRef.current = null;
      }
      // Don't stop/cancel the global Transport on unmount — a metronome started
      // from the toolbar persists across exercises and may still be using it.
      clearHighlights();
    };
  }, [clearHighlights]);

  return (
    <div className="space-y-6">
      {/* Key Selection */}
      <ExerciseControlGroup label="Key">
        <div className="flex flex-wrap gap-1">
          {KEYS.map((key) => (
            <button
              key={key}
              onClick={() => {
                setSelectedKey(key);
                if (isPlayingRef.current) {
                  stopJam();
                }
              }}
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

      {/* Progression Selection */}
      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>
          Progression
        </label>
        <select
          value={selectedProgressionIndex} aria-label="Progression"
          onChange={(e) => {
            setSelectedProgressionIndex(parseInt(e.target.value));
            if (isPlayingRef.current) {
              stopJam();
            }
          }}
          className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
          style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)' }}
        >
          {genres.map(genre => (
            <optgroup key={genre} label={genre}>
              {JAM_PROGRESSIONS.map((prog, idx) =>
                prog.genre === genre ? (
                  <option key={idx} value={idx}>
                    {prog.name}
                  </option>
                ) : null
              )}
            </optgroup>
          ))}
        </select>
      </div>

      {/* BPM slider + Play/Stop */}
      <div className="flex items-center gap-4 p-4 rounded-lg" style={{ backgroundColor: 'var(--bg-tertiary)' }}>
        <div className="flex-1">
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
              Tempo
            </label>
            <span className="text-sm font-mono tabular-nums text-accent">
              {bpm} BPM
            </span>
          </div>
          <input
            type="range"
            id="jam-mode-tempo"
            name="jam-mode-tempo"
            min={60}
            max={200}
            value={bpm}
            onChange={(e) => setBpm(parseInt(e.target.value))}
            aria-label="Playback tempo (BPM)"
            className="w-full"
          />
        </div>
        <button
          onClick={handleTogglePlayback}
          className="px-6 py-2 rounded-lg font-medium transition-colors text-white min-w-[100px]"
          style={{ backgroundColor: isPlaying ? 'var(--error)' : 'var(--success)' }}
        >
          {isPlaying ? 'Stop' : 'Play'}
        </button>
      </div>

      {/* Chord progression display */}
      <div className="p-4 rounded-lg" style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border-color)' }}>
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
            {progression.name}
          </h4>
          <span className="text-xs px-2 py-1 rounded" style={{ backgroundColor: 'var(--accent-primary)', color: 'white' }}>
            {progression.suggestedScale}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {progression.numerals.map((numeral, idx) => {
            const isCurrentChord = idx === currentChordIndex && isPlaying;
            const chord = chords[idx];
            const chordRoot = chord ? chord.root : '';
            return (
              <div
                key={idx}
                className="flex flex-col items-center px-3 py-2 rounded-lg transition-all min-w-[48px]"
                style={{
                  backgroundColor: isCurrentChord ? 'var(--accent-primary)' : 'var(--bg-primary)',
                  color: isCurrentChord ? 'white' : 'var(--text-primary)',
                  border: `1px solid ${isCurrentChord ? 'var(--accent-primary)' : 'var(--border-color)'}`,
                  transform: isCurrentChord ? 'scale(1.1)' : 'scale(1)',
                }}
              >
                <span className="text-sm font-bold">{numeral}</span>
                <span className="text-xs opacity-70">{chordRoot}</span>
              </div>
            );
          })}
        </div>
      </div>

      <ScaleNotesDisplay
        keyName={selectedKey}
        scaleName={progression.suggestedScale}
        displayName={progression.suggestedScale}
      />

      {/* Display options */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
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

      {/* Scale info */}
      <CollapsibleSection title="Scale Info" defaultOpen={true}>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          The scale is highlighted on the fretboard. Chord tones of the current chord are shown with secondary highlights.
          Target chord tones on beat 1 of each chord change for stronger phrasing.
        </p>
      </CollapsibleSection>

      {/* Fretboard */}
      <div className="card p-4">
        <Fretboard
          interactive={true}
          hideNoteNames={recall.hideNames}
          revealedPositions={recall.revealed}
          chordNoteSpellings={chordNoteSpellings}
          onNoteClick={recall.active ? recall.onFretClick : undefined}
        />
      </div>

      {/* Self-Assessment */}
      <ActiveRecallPanel recall={recall} />
      <PracticeRating exerciseId={exercise.id} exerciseType={exercise.type} />
    </div>
  );
};

export default JamModeExercise;
