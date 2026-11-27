import React, { useEffect, useMemo, useRef, useState, type Ref } from 'react';
import { Chord, Note } from 'tonal';
import type { Exercise } from '../types/exercise';
import type { DisplayMode } from '../types/guitar';
import { buildImprovPlan, IMPROV_MODES } from '../lib/improvTheory';
import { IMPROV_KEYS } from '../data/improvKeys';
import { useImprovTransport } from '../hooks/useImprovTransport';
import type {
  ImprovBar,
  ImprovDrill,
  ImprovGroove,
  ImprovHarmony,
  ImprovMark,
  ImprovMarkKind,
  ImprovMode,
  ImprovPosition,
  ImprovShape,
  ImprovShapeGuide,
  ImprovStringBand,
  ImprovTargetStage,
  ImprovSettings,
  ImprovVariation,
} from '../types/improv';
import { IMPROV_PRESETS, type ImprovPreset } from '../data/improvPresets';
import { MOTIFS, PHRASES, type ImprovMotifId, type ImprovPhraseId } from '../data/improvMaterial';
import { useExerciseStore } from '../stores/exerciseStore';
import { useGuitarStore } from '../stores/guitarStore';
import { useImprovPreferences } from '../stores/improvPreferences';
import { getDegreeLabel } from '../utils/degreeLabels';
import ImprovTakes from './ImprovTakes';
import { ImprovRhythm, ImprovTab } from './ImprovNotation';
import { ImprovPractice } from './ImprovPractice';
import DisplayModeToggle from './DisplayModeToggle';
import CourseHeader from './CourseHeader';
import { NeckGrid, NeckToolbar } from './NeckView';
import './improvStudio.css';
import PracticeRating from './PracticeRating';

interface ImprovStudioProps {
  exercise: Exercise;
  headingRef?: Ref<HTMLHeadingElement>;
}

type Overlay = ImprovMarkKind;

const GROUPS = [...new Set(IMPROV_PRESETS.map(({ group }) => group))];
const VARIATIONS_BY_DRILL: Partial<Record<ImprovDrill, readonly ImprovVariation[]>> = {
  arpeggio: ['up', 'down'],
  ordered: ['up', 'down'],
  anchor: ['two-strings', 'up'],
  changing: ['up', 'random'],
  foundations: ['up', 'down', 'two-strings', 'three-strings', 'string-skip'],
  connect: ['up', 'down', 'blues'],
  'shape-switch': ['up', 'down', 'skip', 'random'],
  lick: ['up', 'shift', 'ladder', 'transfer', 'resolve'],
};
const CUE_LABELS = {
  improvise: 'Improvise', target: 'Land on the target', arpeggio: 'Follow the path',
  anchor: 'Stay inside the triad', listen: 'Listen', answer: 'Your turn',
  phrase: 'Follow the beat cues', connect: 'Connect the shapes',
  switch: 'Move on cue', lick: 'Develop the motif', colour: 'Try a colour tone',
  mode: 'Play the mode',
};
const MARK_PRIORITY: Record<ImprovMarkKind, number> = {
  scale: 0, chord: 1, added: 2, path: 3, blue: 4, extension: 5, target: 6,
};

const VARIATIONS: Array<{ id: ImprovVariation; label: string }> = [
  { id: 'up', label: 'Ascending' },
  { id: 'down', label: 'Descending' },
  { id: 'skip', label: 'Skip a shape' },
  { id: 'random', label: 'Random' },
  { id: 'two-strings', label: 'Two strings' },
  { id: 'three-strings', label: 'Three strings' },
  { id: 'string-skip', label: 'String skip' },
  { id: 'blues', label: 'Blues colour' },
  { id: 'ladder', label: 'String ladder' },
  { id: 'shift', label: 'Shift the rhythm' },
  { id: 'transfer', label: 'Transfer' },
  { id: 'resolve', label: 'Resolve' },
];

const HARMONIES: Array<{ id: ImprovHarmony; label: string }> = [
  { id: 'dominant', label: 'V · dominant' },
  { id: 'mediant', label: 'iii · mediant' },
  { id: 'tonic', label: 'I · tonic' },
  { id: 'changes', label: 'Chord changes' },
  { id: 'turnaround', label: 'Minor turnaround' },
  { id: 'relative-major', label: 'Relative-major changes' },
];

const OVERLAYS: Array<{ id: Overlay; label: string }> = [
  { id: 'scale', label: 'Pentatonic' },
  { id: 'chord', label: 'Triad' },
  { id: 'target', label: 'Targets' },
  { id: 'added', label: 'Added second' },
  { id: 'extension', label: 'Colour tones' },
  { id: 'blue', label: 'Blue notes' },
  { id: 'path', label: 'Path' },
];

const STANDARD_TUNING_LABELS = ['E', 'B', 'G', 'D', 'A', 'E'];
const FRAME_COUNT = 16;
const BEATS = [1, 2, 3, 4] as const;
const TARGET_STAGES: readonly { id: ImprovTargetStage; label: string }[] = [
  { id: 'fixed', label: '1 · One note' },
  { id: 'shuffle', label: '2 · New order' },
  { id: 'two', label: '3 · Two notes' },
  { id: 'choice', label: '4 · Choose your own' },
  { id: 'ear', label: '5 · By ear' },
];
const STRING_BANDS: readonly { id: ImprovStringBand; label: string }[] = [
  { id: 'all', label: 'All six' },
  { id: 'low', label: 'Low E + A' },
  { id: 'middle', label: 'D + G' },
  { id: 'upper', label: 'G + B' },
  { id: 'top', label: 'B + high E' },
  { id: 'rotate', label: 'Rotate pairs' },
];
const STRING_NAMES = ['high E', 'B', 'G', 'D', 'A', 'low E'];
const SHAPE_MOTIONS = [
  ['up', 'Climb and return'],
  ['down', 'Descend and return'],
  ['skip', 'Skip a shape'],
  ['random', 'Random callouts'],
] as const;
const BAR_ROLES: Record<ImprovBar['cue'], string> = {
  improvise: 'Improvise', target: 'Land', arpeggio: 'Arpeggio', anchor: 'Triad only',
  listen: 'Listen', answer: 'Your turn', phrase: 'Phrase', connect: 'Connect',
  switch: 'Move shapes', lick: 'Play motif', colour: 'Explore colour',
  mode: 'Mode',
};

function stringNames(strings: readonly number[]) {
  return [...strings].sort((a, b) => b - a).map(string => STRING_NAMES[string - 1]).join(' + ');
}

function modeName(mode: ImprovMode) {
  return mode[0].toUpperCase() + mode.slice(1);
}

function barRole(bar: ImprovBar) {
  return bar.mode ? `${bar.tonic} ${modeName(bar.mode)}` : BAR_ROLES[bar.cue];
}

function shapeDirection(guide: ImprovShapeGuide, next: ImprovShapeGuide) {
  const distance = next.minFret + next.maxFret - guide.minFret - guide.maxFret;
  return distance < 0 ? '←' : '→';
}

function BarCue({ bar, current, beat, progress, countIn, position, lookAhead }: {
  bar: ImprovBar;
  current: boolean;
  beat?: number;
  progress?: number;
  countIn?: boolean;
  position?: string;
  lookAhead?: string;
}) {
  const role = countIn ? 'Count-in' : barRole(bar);
  return <div className={`improv-bar-cue${current ? ' is-now' : ''}`} role="group" aria-label={`${current ? 'Current' : 'Next'} bar: ${role}, ${bar.chord.symbol}`}>
    <div className="improv-bar-cue-heading">
      <span>{current ? 'Now' : 'Next'}</span>
      <strong>{role} <span aria-hidden="true">·</span> {bar.chord.symbol}</strong>
      <small>{!countIn ? [position, lookAhead].filter(Boolean).join(' · ') : undefined}</small>
    </div>
    <div className="improv-beat-strip" role="group" aria-label={beat ? `Beat ${beat} of 4` : 'Beat cues'}>
      {BEATS.map(number => {
        const tick = (number - 1) * 4;
        const landing = !countIn && bar.landings.find(item => item.tick >= tick && item.tick < tick + 4);
        const cell = !countIn ? bar.cells[number - 1] : undefined;
        const motif = !countIn && bar.tab.some(item => item.tick >= tick && item.tick < tick + 4);
        const label = landing ? landing.note ? `Land ${landing.note.note}` : 'Land'
          : cell ?? (motif && bar.cue !== 'listen' ? 'Motif' : undefined);
        const active = number === beat;
        return <span key={number} className={`${active ? 'is-current' : ''} ${landing ? 'is-target' : ''}`} data-cell={cell}
          aria-current={active ? 'step' : undefined}>
          <b>{number}</b>{label && <i>{label}</i>}
          {active && progress !== undefined && progress > 0 && <em style={{ transform: `scaleX(${progress / 4})` }} />}
        </span>;
      })}
    </div>
  </div>;
}

const ShapeMap = React.memo(function ShapeMap({ shapes, guide, next }: {
  shapes: readonly ImprovShapeGuide[];
  guide: ImprovShapeGuide;
  next: ImprovShapeGuide;
}) {
  const points = useMemo(() => shapes.flatMap(item => item.positions.flatMap(point =>
    [-12, 0, 12].flatMap(shift => point.fret + shift >= 0 && point.fret + shift <= 22
      ? [{ shape: item.shape, fret: point.fret + shift, string: point.string }] : []),
  )), [shapes]);
  return <svg className="improv-map-svg" viewBox="0 0 230 33" role="img"
    aria-label={`Whole-neck map. Shape ${guide.shape}, frets ${guide.minFret} to ${guide.maxFret}${next !== guide ? `; next shape ${next.shape}, frets ${next.minFret} to ${next.maxFret}` : ''}`}>
    {next !== guide && <rect className="improv-map-next" x={next.minFret * 10} width={(next.maxFret - next.minFret + 1) * 10} y="1" height="31" rx="3" />}
    <rect className="improv-map-current" x={guide.minFret * 10} width={(guide.maxFret - guide.minFret + 1) * 10} y="1" height="31" rx="3" />
    {points.map(point => <circle key={`${point.shape}:${point.string}:${point.fret}`} className={`improv-map-dot is-shape-${point.shape}`}
      cx={point.fret * 10 + 5 + (point.shape % 2 ? -1 : 1)} cy={point.string * 4 + 2} r="1.9" />)}
  </svg>;
});

function formatTime(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, '0')}`;
}
function Board({
  marks,
  activeNote,
  upcomingNote,
  path,
  overlays,
  firstFret,
  fretCount,
  interactive,
  guide,
  nextGuide,
  contextShapes,
  displayMode,
  chordSymbol,
  nextChordSymbol,
  strings,
  connector,
  onPreview,
}: {
  marks: readonly ImprovMark[];
  activeNote?: ImprovPosition;
  upcomingNote?: ImprovPosition;
  path: readonly ImprovPosition[];
  overlays: Set<Overlay>;
  firstFret: number;
  fretCount: number;
  onPreview: (midi: number) => void;
  interactive: boolean;
  guide: ImprovShapeGuide;
  nextGuide?: ImprovShapeGuide;
  contextShapes?: readonly ImprovShapeGuide[];
  displayMode: DisplayMode;
  chordSymbol: string;
  nextChordSymbol: string;
  strings: readonly number[];
  connector?: number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(900);
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.max(260, Math.round(entry.contentRect.width)));
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);
  const height = width < 480 ? 196 : 244;
  const left = 38;
  const right = 14;
  const top = 40;
  const bottom = 26;
  const boardHeight = height - top - bottom;
  const boardWidth = width - left - right;
  const boardStart = firstFret - 1;
  const boardEnd = Math.min(22, firstFret + fretCount);
  const xAt = (fret: number) => left + ((fret - boardStart) / (boardEnd - boardStart)) * boardWidth;
  const noteX = (fret: number) => xAt(fret - 0.5);
  const yAt = (string: number) => top + ((string - 1) / 5) * boardHeight;
  const positionId = (point: ImprovPosition) => point.string * 23 + point.fret;
  const inView = (point: ImprovPosition) => point.fret >= firstFret && point.fret <= boardEnd;
  const outline = (box: ImprovShapeGuide, className: string) => {
    const start = Math.max(firstFret, box.minFret) - 1;
    const end = Math.min(boardEnd, box.maxFret);
    return end > start && <rect x={xAt(start) + 2} y={top - 10} width={xAt(end) - xAt(start) - 4} height={boardHeight + 20} rx="7" className={className} />;
  };
  const visibleMarks = new Map<number, ImprovMark>();
  const shared = new Set<number>();
  const nextOnly = new Set<number>();
  if (nextGuide && overlays.has('scale')) {
    const current = new Set(guide.positions.map(positionId));
    for (const point of nextGuide.positions) {
      if (!inView(point) || !strings.includes(point.string)) continue;
      const id = positionId(point);
      if (current.has(id)) shared.add(id);
      else {
        visibleMarks.set(id, { ...point, kind: 'scale' });
        nextOnly.add(id);
      }
    }
  }
  for (const mark of marks) {
    if (!overlays.has(mark.kind) || !inView(mark)) continue;
    const id = positionId(mark);
    const previous = visibleMarks.get(id);
    if (!previous || MARK_PRIORITY[mark.kind] > MARK_PRIORITY[previous.kind]) visibleMarks.set(id, mark);
  }

  const contextNotes = new Set<number>();
  if (contextShapes && overlays.has('scale')) {
    const shifts = firstFret === 0 && boardEnd === 22 ? [-12, 0, 12] : [0];
    for (const box of contextShapes) {
      for (const { string, fret } of box.positions) {
        if (!strings.includes(string)) continue;
        for (const shift of shifts) {
          const shifted = fret + shift;
          const id = string * 23 + shifted;
          if (shifted >= firstFret && shifted <= boardEnd && !visibleMarks.has(id)) contextNotes.add(id);
        }
      }
    }
  }

  const currentChord = displayMode === 'notes' ? undefined : Chord.get(chordSymbol);
  const upcomingChord = nextChordSymbol === chordSymbol || displayMode === 'notes' ? currentChord : Chord.get(nextChordSymbol);
  function pitchLabel(point: ImprovPosition, chord = currentChord) {
    if (displayMode === 'notes' || !chord?.tonic) return point.note;
    const pitch = point.midi % 12;
    const spelling = chord.notes.find(note => Note.chroma(note) === pitch) ?? point.note;
    return getDegreeLabel(chord.tonic, spelling, (pitch - Note.chroma(chord.tonic)! + 12) % 12, displayMode);
  }

  return (
    <NeckGrid ref={ref} className="improv-neck-svg" width={width} height={height} left={left} right={width - right}
      firstFret={firstFret} lastFret={boardEnd} strings={STANDARD_TUNING_LABELS} xAt={xAt} noteX={noteX}
      rowY={row => yAt(row + 1)} activeRows={strings.map(string => string - 1)}
      role="group" aria-label={`Six-string standard-tuned guitar neck, frets ${firstFret} to ${boardEnd}`}
      underlay={<>
        {strings.length < 6 && strings.map(string =>
          <rect key={string} x={left + 2} y={yAt(string) - 10} width={boardWidth - 4} height="20" className="improv-string-band" />,
        )}
        {connector && <rect x={left + 2} y={yAt(connector) - 6} width={boardWidth - 4} height="12" rx="6" className="improv-connector-band" />}
        {overlays.has('scale') && contextShapes?.map(box =>
          box.shape !== guide.shape && box.shape !== nextGuide?.shape
            ? <React.Fragment key={box.shape}>{outline(box, 'improv-shape-outline is-context')}</React.Fragment>
            : null,
        )}
        {nextGuide && outline(nextGuide, 'improv-shape-outline is-next')}
        {nextGuide && outline(guide, 'improv-shape-outline is-current')}
      </>}>
      {Array.from(contextNotes, id => <circle key={id} cx={noteX(id % 23)} cy={yAt(Math.floor(id / 23))}
        r="4" className="improv-context-note" aria-hidden="true" />)}
      {overlays.has('path') && path.map((point, index) => {
        const next = path[index + 1];
        if (!next || point.fret < firstFret || point.fret > boardEnd || next.fret < firstFret || next.fret > boardEnd) return null;
        return <line key={index} x1={noteX(point.fret)} y1={yAt(point.string)} x2={noteX(next.fret)} y2={yAt(next.string)} className="improv-path-line" />;
      })}
      {Array.from(visibleMarks, ([id, mark]) => {
        const preview = () => onPreview(mark.midi);
        const noteLabel = pitchLabel(mark);
        const label = `${noteLabel}, string ${mark.string}, fret ${mark.fret}${shared.has(id) ? ', shared by both shapes' : ''}`;
        return <g key={id} className={`improv-note-mark improv-note-${mark.kind}${mark.kind === 'scale' && nextOnly.has(id) ? ' is-next-shape' : ''}`} role={interactive ? 'button' : undefined} tabIndex={interactive ? 0 : undefined} aria-label={interactive ? `${label}; preview` : undefined} onClick={interactive ? preview : undefined} onKeyDown={interactive ? (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); preview(); } } : undefined}>
          <title>{label}</title>
          <circle className="improv-note-hit-area" cx={noteX(mark.fret)} cy={yAt(mark.string)} r="16" />
          <circle cx={noteX(mark.fret)} cy={yAt(mark.string)} r={mark.kind === 'target' ? 13 : 11} />
          {shared.has(id) && (mark.kind === 'scale'
            ? <path d="M0,-11 A11,11 0 0,1 0,11 Z" transform={`translate(${noteX(mark.fret)} ${yAt(mark.string)})`} className="improv-shared-note" />
            : <circle cx={noteX(mark.fret)} cy={yAt(mark.string)} r={mark.kind === 'target' ? 15 : 13} className="improv-shared-ring" />)}
          <text x={noteX(mark.fret)} y={yAt(mark.string)} className="neck-note-label">{noteLabel}</text>
        </g>;
      })}
      {upcomingNote && upcomingNote.fret >= firstFret && upcomingNote.fret <= firstFret + fretCount && <g className="improv-upcoming-note" pointerEvents="none">
        <circle cx={noteX(upcomingNote.fret)} cy={yAt(upcomingNote.string)} r="14" />
        <text x={noteX(upcomingNote.fret)} y={yAt(upcomingNote.string)} className="neck-note-label">{pitchLabel(upcomingNote, upcomingChord)}</text>
      </g>}
      {activeNote && activeNote.fret >= firstFret && activeNote.fret <= firstFret + fretCount && <g className="improv-active-note" pointerEvents="none">
        <circle cx={noteX(activeNote.fret)} cy={yAt(activeNote.string)} r="16" />
        <text x={noteX(activeNote.fret)} y={yAt(activeNote.string)} className="neck-note-label">{pitchLabel(activeNote)}</text>
      </g>}
      {visibleMarks.size === 0 && !activeNote && !upcomingNote && <text x={width / 2} y={height / 2} textAnchor="middle" className="improv-board-empty">No notes in this view</text>}
    </NeckGrid>
  );
}

function shuffledKeys() {
  const keys = [...IMPROV_KEYS];
  for (let i = keys.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }
  return keys;
}

function defaultScene(preset: ImprovPreset | undefined, key: string) {
  return {
    key,
    variation: preset?.variation ?? 'up' as ImprovVariation,
    harmony: preset?.harmony ?? 'dominant' as ImprovHarmony,
    shape: 1 as ImprovShape,
    bpm: preset?.bpm ?? 84,
    groove: 'pocket' as ImprovGroove,
    targetStage: 'fixed' as ImprovTargetStage,
    stringBand: 'all' as ImprovStringBand,
    shapeMotion: '' as NonNullable<ImprovSettings['shapeMotion']> | '',
    barsPerShape: 1 as 1 | 2,
    connectorString: 0,
    connectorSpan: 2 as NonNullable<ImprovSettings['connectorSpan']>,
    connectorChordSpan: '' as NonNullable<ImprovSettings['connectorChordSpan']> | '',
    arpeggioCadence: 'all' as NonNullable<ImprovSettings['arpeggioCadence']>,
    arpeggioLength: 0,
    arpeggioStart: 0 as NonNullable<ImprovSettings['arpeggioStart']> | 0,
    modalMode: '' as ImprovMode | '',
    phrasing: '' as ImprovPhraseId | '',
    motif: '' as ImprovMotifId | '',
    motifBeat: 1 as 1 | 2 | 3 | 4,
    motifRhythm: 'written' as 'written' | 'syncopated',
    roundLimit: 0,
  };
}

function defaultOverlays(preset?: ImprovPreset): Set<Overlay> {
  return new Set(['scale', 'chord', 'target', 'path', 'extension', ...(preset?.variation === 'blues' ? ['blue' as const] : [])]);
}

const ImprovStudio: React.FC<ImprovStudioProps> = ({ exercise, headingRef }) => {
  const preset = useMemo(
    () => IMPROV_PRESETS.find((item) => item.exercise.id === exercise.id),
    [exercise.id],
  );
  const drill = preset?.drill ?? 'arpeggio';
  const startingKey = useImprovPreferences(state => state.startingKey);
  const volume = useImprovPreferences(state => state.volume);
  const setVolume = useImprovPreferences(state => state.setVolume);
  const displayMode = useGuitarStore(state => state.displayMode);
  const [keys] = useState(shuffledKeys);
  const [selection, setSelection] = useState({ exerciseId: exercise.id, startingKey, visit: 0 });
  const [savedScene, setScene] = useState(() => defaultScene(preset, startingKey === 'random' ? keys[0] : startingKey));
  const change = (patch: Partial<typeof savedScene>) => setScene(previous => ({ ...previous, ...patch }));
  const [capturing, setCapturing] = useState(false);
  let scene = savedScene;
  const [zoom, setZoom] = useState<'focus' | 'wide' | 'whole'>('wide');
  const [overlays, setOverlays] = useState(() => defaultOverlays(preset));
  const [showLegend, setShowLegend] = useState(false);
  const [showLoop, setShowLoop] = useState(false);
  const exerciseChanged = selection.exerciseId !== exercise.id;
  if (exerciseChanged || (!capturing && selection.startingKey !== startingKey)) {
    const visit = selection.startingKey === startingKey ? selection.visit + 1 : 0;
    const tonic = startingKey === 'random' ? keys[visit % keys.length] : startingKey;
    setSelection({ exerciseId: exercise.id, startingKey, visit });
    scene = exerciseChanged ? defaultScene(preset, tonic) : { ...savedScene, key: tonic };
    setScene(scene);
    if (exerciseChanged) {
      setOverlays(defaultOverlays(preset));
      setZoom('wide');
      setCapturing(false);
    }
  }
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const studioRef = useRef<HTMLElement>(null);
  const { variation, harmony, key, shape, bpm, groove, targetStage, stringBand, shapeMotion, barsPerShape,
    connectorString, connectorSpan, connectorChordSpan, arpeggioCadence, arpeggioLength, arpeggioStart, modalMode,
    phrasing, motif, motifBeat, motifRhythm, roundLimit } = scene;
  const setExercise = useExerciseStore(state => state.setCurrentExercise);
  const settings = useMemo<ImprovSettings>(() => ({
    drill,
    variation,
    harmony,
    key,
    shape,
    strings: [1, 2, 3, 4, 5, 6],
    targetStage: drill === 'target-ladder' ? targetStage : undefined,
    stringBand: stringBand === 'all' ? undefined : stringBand,
    shapeMotion: shapeMotion || undefined,
    barsPerShape,
    connectorString: connectorString || undefined,
    connectorSpan,
    connectorChordSpan: connectorChordSpan || undefined,
    arpeggioCadence,
    arpeggioLength: arpeggioLength || undefined,
    arpeggioStart: arpeggioStart || undefined,
    modalMode: modalMode || undefined,
    phrasing: phrasing || undefined,
    motif: motif || undefined,
    motifBeat: motif ? motifBeat : undefined,
    motifRhythm: motif ? motifRhythm : undefined,
    seed: exercise.id.split('').reduce((seed, character) => (seed * 31 + character.charCodeAt(0)) | 0, 7),
  }), [drill, variation, harmony, key, shape, exercise.id, targetStage, stringBand, shapeMotion, barsPerShape,
    connectorString, connectorSpan, connectorChordSpan, arpeggioCadence, arpeggioLength, arpeggioStart, modalMode, phrasing, motif, motifBeat, motifRhythm]);
  const plan = useMemo(() => buildImprovPlan(settings), [settings]);

  const transport = useImprovTransport(exercise.id, plan, bpm, groove, volume, drill === 'free' ? undefined : roundLimit || undefined);
  const isPlaying = transport.status !== 'idle';
  const locked = capturing;
  const live = isPlaying && transport.step >= 0;
  const countIn = transport.status === 'playing' && !live;
  const frame = plan.frames[live ? transport.step : transport.startBar * FRAME_COUNT];
  const activeBar = plan.bars[frame.bar];
  const nextBarIndex = (frame.bar + 1) % plan.bars.length;
  const nextBar = plan.bars[nextBarIndex];
  const guide = activeBar.guide;
  const nextGuide = nextBar.guide;
  const modal = drill === 'mode-cycle' || drill === 'parallel-modes';
  const moves = !modal && (guide.shape !== nextGuide.shape || guide.minFret !== nextGuide.minFret);
  const contextShapes = zoom !== 'focus' && drill === 'shape-switch' ? plan.shapes : undefined;
  const earOnly = drill === 'target-ladder' && targetStage === 'ear';
  const activeNote = live ? frame.activeNote : undefined;
  const nextTarget = nextBar.landings[0]?.note;
  const upcomingNote = !earOnly && overlays.has('target') && !activeBar.landings.length ? nextTarget : undefined;
  const connector = activeBar.connector;
  const strings = activeBar.strings;
  const nextStrings = nextBar.strings;
  const padding = zoom === 'focus' ? 1 : 4;
  let firstFret = Math.max(0, guide.minFret - padding);
  let lastFret = Math.min(22, guide.maxFret + padding);
  const combinedStart = Math.min(firstFret, nextGuide.minFret);
  const combinedEnd = Math.max(lastFret, nextGuide.maxFret);
  const compareShapes = moves && (zoom !== 'focus' || combinedEnd - combinedStart <= 10 || drill === 'connect');
  if (modal || zoom === 'whole') {
    firstFret = 0;
    lastFret = 22;
  } else {
    if (compareShapes) {
      firstFret = combinedStart;
      lastFret = combinedEnd;
    }
    if (contextShapes) {
      for (const box of contextShapes) {
        firstFret = Math.min(firstFret, box.minFret);
        lastFret = Math.max(lastFret, box.maxFret);
      }
    }
    for (const point of frame.path) {
      firstFret = Math.min(firstFret, point.fret);
      lastFret = Math.max(lastFret, point.fret);
    }
    for (const { position } of activeBar.tab) {
      firstFret = Math.min(firstFret, position.fret);
      lastFret = Math.max(lastFret, position.fret);
    }

    for (const mark of frame.marks) {
      const showChord = frame.cue === 'anchor'
        || (drill === 'target-ladder' && targetStage === 'choice' && frame.cue === 'target' && mark.kind === 'chord');
      if (mark.kind !== 'target' && mark.kind !== 'extension' && !showChord) continue;
      firstFret = Math.min(firstFret, mark.fret);
      lastFret = Math.max(lastFret, mark.fret);
    }
  }
  const beat = countIn ? Math.floor((transport.step + FRAME_COUNT) / 4) + 1 : frame.beat;
  const beatProgress = live ? transport.step % 4 : 0;
  const variations = VARIATIONS_BY_DRILL[drill];
  const canSetStrings = ['target-ladder', 'ordered', 'shuffle', 'beat-three', 'changing', 'phrase',
    'free', 'echo-rhythm', 'echo-melody'].includes(drill);
  const canMove = drill === 'target-ladder' || drill === 'changing' || drill === 'shape-switch';
  const canPhrase = ['target-ladder', 'phrase', 'echo-rhythm', 'ordered', 'shuffle', 'beat-three', 'changing', 'free'].includes(drill);
  const chordNotes = useMemo(() => Chord.get(activeBar.chord.symbol).notes.join(' · '), [activeBar.chord.symbol]);
  const currentPosition = strings.length < 6 ? stringNames(strings) : moves ? `Shape ${guide.shape}` : undefined;
  const nextPosition = nextStrings.length < 6 ? stringNames(nextStrings) : undefined;
  const moveCue = moves ? `Shape ${guide.shape} ${shapeDirection(guide, nextGuide)} ${nextGuide.shape}` : undefined;
  const showNoteRun = activeBar.rhythm.length > 0 || nextBar.rhythm.length > 0;
  const backingKey = modal ? `${key} ${drill === 'mode-cycle' ? 'major' : 'tonic'}` : `${plan.minorTonic} minor`;
  const backingDescription = `${backingKey} · ${bpm} BPM · ${groove}`;
  const status = transport.status === 'starting' ? 'Starting audio…'
    : countIn ? 'One-bar count-in' : live ? CUE_LABELS[frame.cue] : 'Ready to play';
  const startLabel = transport.startBar ? `Start at bar ${transport.startBar + 1}`
    : transport.rounds > 0 ? 'Repeat session' : 'Start session';
  const defaultsChanged = preset && (variation !== preset.variation || harmony !== preset.harmony
    || targetStage !== 'fixed' || stringBand !== 'all' || shapeMotion || barsPerShape !== 1
    || connectorString || connectorSpan !== 2 || connectorChordSpan || phrasing || motif || modalMode
    || arpeggioCadence !== 'all' || arpeggioLength || arpeggioStart);

  useEffect(() => {
    const syncFullscreen = () => setFullscreen(studioRef.current === document.fullscreenElement);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  const toggleFullscreen = async () => {
    if (!studioRef.current) return;
    setFullscreenError(false);
    try {
      if (document.fullscreenElement === studioRef.current) await document.exitFullscreen();
      else await studioRef.current.requestFullscreen();
    } catch {
      setFullscreenError(true);
    }
  };

  const selectExercise = (id: string) => {
    const next = IMPROV_PRESETS.find(item => item.exercise.id === id);
    if (!next) return;
    setExercise(next.exercise);
    requestAnimationFrame(() => document.getElementById('improv-exercise-picker')?.focus({ preventScroll: true }));
  };

  const toggleOverlay = (overlay: Overlay) => {
    setOverlays((current) => {
      const next = new Set(current);
      if (next.has(overlay)) next.delete(overlay);
      else next.add(overlay);
      return next;
    });
  };

  return <section ref={studioRef} className="improv-studio" aria-labelledby="improv-exercise-title">
    <CourseHeader workspace="Improv Studio" topic={preset?.group ?? 'Improv Studio'}
      difficulty={exercise.difficulty} title={exercise.title} description={exercise.description}
      headingId="improv-exercise-title" headingRef={headingRef} pickerId="improv-exercise-picker"
      guide={<>
        {defaultsChanged && <p>These steps use the preset defaults. Follow the live cue for your selected settings.</p>}
        <p>{drill === 'free' ? 'Wait for the one-bar count-in before playing.'
          : 'Set a comfortable tempo. Press Start session and wait for the one-bar count-in.'}</p>
        <ol>{exercise.instructions.slice(1).map(step => <li key={step}>{step}</li>)}</ol>
      </>}>
      <select id="improv-exercise-picker" value={exercise.id} disabled={locked} onChange={event => selectExercise(event.target.value)}>
        {GROUPS.map(group => <optgroup key={group} label={group}>
          {IMPROV_PRESETS.filter(item => item.group === group).map(({ exercise: item }) =>
            <option key={item.id} value={item.id}>{item.title}</option>,
          )}
        </optgroup>)}
      </select>
      {drill === 'target-ladder' && <label className="improv-ladder-level">
        <span>Target level</span>
        <select value={targetStage} disabled={locked} onChange={event => change({ targetStage: event.target.value as ImprovTargetStage })}>
          {TARGET_STAGES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>}
    </CourseHeader>
    <div className="improv-performance">
      <div className="improv-current-cue">
        <span aria-live="polite">{status}</span>
        <strong>{live ? frame.prompt : countIn || transport.startBar ? `Enter on ${activeBar.chord.symbol}`
          : defaultsChanged ? 'Start the session, then follow the live cue.' : exercise.instructions[0]}</strong>
      </div>
      <div className="improv-session-badge">
        <strong>{formatTime(transport.seconds)}</strong><span>Play time</span>
        <strong>{transport.rounds}</strong><span>Full loops</span>
      </div>
      <div className="improv-transport-actions">
        {transport.status === 'playing' && !capturing && <button type="button" className="improv-legend-button" onClick={() => void transport.restart()}>
          Restart
        </button>}
        <button type="button" className={`improv-play-button ${isPlaying ? 'is-playing' : ''}`}
          onClick={() => { if (isPlaying) transport.stop(); else void transport.start(); }}
          disabled={transport.status === 'starting' || (capturing && !isPlaying)}>
          {isPlaying ? <><span className="improv-stop-glyph" /> Stop session</>
            : <><span className="improv-play-glyph" /> {startLabel}</>}
        </button>
      </div>
    </div>
    {transport.error && <p className="improv-audio-error" role="alert">{transport.error}</p>}

    <section className="neck-panel" aria-label="Guitar neck and playing timeline">
      <NeckToolbar instrument="guitar" detail="Standard tuning">
        <div className="improv-stage-actions">
          {!modal && <div className="improv-segment" role="group" aria-label="Neck zoom">
            {(['focus', 'wide', 'whole'] as const).map(mode => <button key={mode} type="button" aria-pressed={zoom === mode} onClick={() => setZoom(mode)}>{mode === 'focus' ? 'Focus' : mode === 'wide' ? 'Wide' : 'Full neck'}</button>)}
          </div>}
          <button className="improv-legend-button" type="button" aria-expanded={showLegend} onClick={() => setShowLegend((shown) => !shown)}>Legend</button>
          {document.fullscreenEnabled && <button className="improv-legend-button improv-fullscreen-button" type="button"
            aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'} aria-pressed={fullscreen} onClick={() => void toggleFullscreen()}
            title={fullscreen ? 'Exit fullscreen' : 'Fullscreen practice'}>
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d={fullscreen ? 'M7 2v5H2m11-5v5h5M2 13h5v5m11-5h-5v5' : 'M2 7V2h5m6 0h5v5M2 13v5h5m6 0h5v-5'} />
            </svg>
          </button>}
        </div>
      </NeckToolbar>
      {fullscreenError && <p className="improv-fullscreen-error" role="status">Fullscreen is not available in this window.</p>}
      <div className="improv-cue-pair">
        <BarCue bar={activeBar} current beat={isPlaying ? beat : undefined} progress={beatProgress}
          countIn={countIn} position={currentPosition} />
        <BarCue bar={countIn ? activeBar : nextBar} current={false} position={countIn ? currentPosition : nextPosition}
          lookAhead={countIn ? undefined : moveCue} />
      </div>
      <div className={`neck-scroll improv-board-wrap ${modal || zoom === 'whole' ? 'is-whole-neck' : zoom === 'wide' ? 'is-wide-neck' : ''}`}
        tabIndex={modal || zoom !== 'focus' ? 0 : undefined}
        data-neck-scroll role={modal || zoom !== 'focus' ? 'region' : undefined} aria-label={modal || zoom !== 'focus' ? 'Scrollable guitar neck' : undefined}>
        <Board marks={frame.marks} activeNote={activeNote} upcomingNote={upcomingNote} path={frame.path}
          overlays={overlays} firstFret={firstFret} fretCount={lastFret - firstFret} onPreview={transport.preview}
          interactive={!isPlaying && !locked && !earOnly} guide={guide} nextGuide={compareShapes ? nextGuide : undefined}
          strings={strings} connector={connector} contextShapes={contextShapes} displayMode={displayMode}
          chordSymbol={activeBar.chord.symbol} nextChordSymbol={nextBar.chord.symbol} />
      </div>
      {!modal && <>
      <div className="improv-minimap" aria-label="Whole-neck position overview">
        <span className="improv-minimap-title">POSITION MAP</span>
        <ShapeMap shapes={plan.shapes} guide={guide} next={nextGuide} />
        <span className="improv-minimap-range">0—22</span>
      </div>
      <div className="improv-position-row" role="group" aria-label="Fretboard position">
        <span>SHAPE</span>
        {plan.shapes.map(({ shape: value }) => <button key={value} type="button" aria-label={`Shape ${value}`} aria-pressed={frame.shape === value} disabled={locked} onClick={() => change({ shape: value })}>{value}</button>)}
        <span className="improv-position-caption">{(connector ? `${STRING_NAMES[connector - 1]} connector · ` : '') + `Frets ${guide.minFret}–${guide.maxFret}`}</span>
      </div>
      </>}
      {showLegend && <div className="neck-legend improv-legend" id="improv-legend">
        <span><i className="legend-pentatonic" /> {modal ? 'In the mode' : 'Current shape'}</span>
        {contextShapes && <span><i className="legend-context-shape" /> Other shapes</span>}
        {compareShapes && <><span><i className="legend-next-box" /> Next shape</span><span><i className="legend-shared" /> Shared note</span></>}
        {!earOnly && <><span><i className="legend-triad" /> Chord tone</span><span><i className="legend-target" /> Landing target</span>
          <span><i className="legend-added" /> Added second</span><span><i className="legend-colour" /> Colour tone</span>
          <span><i className="legend-blue" /> Blue note</span><span><i className="legend-next" /> Upcoming</span>
          <span><i className="legend-active" /> Current note</span></>}
      </div>}
      {showNoteRun && <div className="improv-notation-pair">
        <ImprovRhythm events={activeBar.rhythm} activeTick={live ? transport.step % FRAME_COUNT : undefined} label={`Now · ${BAR_ROLES[activeBar.cue]}`} />
        <ImprovRhythm events={nextBar.rhythm} label={`Next · ${BAR_ROLES[nextBar.cue]}`} />
      </div>}
      {activeBar.tab.length > 0 && <div className="improv-motif-notation">
        <ImprovTab events={activeBar.tab} activeTick={live ? transport.step % FRAME_COUNT : undefined} label={`Motif tab · ${BAR_ROLES[activeBar.cue]}`} />
      </div>}
      <details className="improv-timeline" onToggle={event => setShowLoop(event.currentTarget.open)}>
        <summary>Loop arrangement <span>{plan.bars.length} {plan.bars.length === 1 ? 'bar' : 'bars'} · {backingKey}</span></summary>
        {showLoop && <>
          <p className="improv-timeline-hint" id="improv-timeline-hint">{capturing
            ? 'Takes start at bar 1. Bar jumps are off while a take is open.'
            : isPlaying ? 'Jump to a bar. Only uninterrupted loops from bar 1 count.'
              : 'Choose the bar your next session starts on.'}</p>
          <div className="improv-bars" role="group" aria-label="Arrangement bars" aria-describedby="improv-timeline-hint">
            {plan.bars.map((bar, barIndex) => {
              const isCurrent = frame.bar === barIndex;
              return <button type="button" className={`improv-bar ${isCurrent ? 'is-current' : ''}`} key={barIndex}
                aria-current={isCurrent ? 'step' : undefined} aria-label={`Bar ${barIndex + 1}: ${bar.chord.symbol}, ${bar.mode ? barRole(bar) : CUE_LABELS[bar.cue]}`}
                disabled={capturing || transport.status === 'starting'} onClick={() => transport.seek(barIndex)}>
                <span className="improv-bar-label"><strong>{bar.chord.symbol}</strong><span>{bar.chord.degree} · {barIndex + 1}</span></span>
                <span className="improv-bar-role">{barRole(bar)}{!bar.mode && ` · shape ${bar.shape}`}</span>
                <span className="improv-bar-grid" aria-hidden="true">{Array.from({ length: FRAME_COUNT }, (_, tick) => (
                  <i key={tick} className={`${bar.hits.includes(tick) ? 'has-hit' : ''} ${isCurrent && live && transport.step % FRAME_COUNT === tick ? 'is-playhead' : ''}`} />
                ))}</span>
              </button>;
            })}
          </div>
        </>}
      </details>
    </section>

    <section className="improv-controls" aria-label="Exercise and playback controls">
      <div className="improv-control-panel improv-setup-panel">
        <div className="improv-panel-heading"><span>SET THE SCENE</span><small>{locked ? 'Locked during a take' : 'Changes restart with a count-in'}</small></div>
        <div className="improv-control-grid">
          {variations && <label>Variation<select aria-label="Variation" value={variation} disabled={locked} onChange={event => change({ variation: event.target.value as ImprovVariation })}>
            {VARIATIONS.filter(({ id }) => variations.includes(id)).map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
          </select></label>}
          {!modal && <label>Chords<select value={harmony} disabled={locked} onChange={event => change({ harmony: event.target.value as ImprovHarmony })}>{HARMONIES.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}</select></label>}
          <label>{drill === 'mode-cycle' ? 'Major key' : modal ? 'Tonic' : 'Minor key'}<select value={key} disabled={locked} onChange={event => change({ key: event.target.value })}>{IMPROV_KEYS.map(keyName => <option key={keyName} value={keyName}>{keyName}{drill === 'mode-cycle' ? ' major' : modal ? '' : ' minor'}</option>)}</select></label>
          {drill === 'parallel-modes' && <label>Mode<select value={modalMode} disabled={locked} onChange={event => change({ modalMode: event.target.value as typeof modalMode })}>
            <option value="">Cycle all seven</option>
            {IMPROV_MODES.map(mode => <option key={mode} value={mode}>{modeName(mode)}</option>)}
          </select></label>}
          {drill === 'arpeggio' && <>
            <label>Arpeggio bars<select value={arpeggioCadence} disabled={locked} onChange={event => change({ arpeggioCadence: event.target.value as typeof arpeggioCadence })}>
              <option value="all">Every chord</option><option value="alternate">Every other chord</option>
            </select></label>
            <label>Notes per arpeggio<select value={arpeggioLength} disabled={locked} onChange={event => change({ arpeggioLength: Number(event.target.value) })}>
              <option value={0}>Vary</option>
              {[3, 4, 5, 6, 7, 8].map(length => <option key={length} value={length}>{length} notes</option>)}
            </select></label>
            <label>Start on<select value={arpeggioStart} disabled={locked} onChange={event => change({ arpeggioStart: Number(event.target.value) as typeof arpeggioStart })}>
              <option value={0}>Vary</option><option value={1}>Root</option><option value={3}>Third</option><option value={5}>Fifth</option>
            </select></label>
          </>}
          {canSetStrings && <label>Strings<select value={stringBand} disabled={locked} onChange={event => change({ stringBand: event.target.value as ImprovStringBand })}>
            {STRING_BANDS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select></label>}
          {canMove && drill !== 'shape-switch' && <label>Shape movement<select value={shapeMotion} disabled={locked}
            onChange={event => change({ shapeMotion: event.target.value as typeof shapeMotion })}>
            <option value="">Exercise default</option>
            {SHAPE_MOTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>}
          {canMove && (drill === 'shape-switch' || shapeMotion || variation === 'random') && <label>Bars per shape
            <select value={barsPerShape} disabled={locked} onChange={event => change({ barsPerShape: Number(event.target.value) as 1 | 2 })}>
              <option value={1}>One bar</option><option value={2}>Two bars</option>
            </select>
          </label>}
          {drill === 'connect' && <label>Connector string<select value={connectorString} disabled={locked} onChange={event => change({ connectorString: Number(event.target.value) })}>
            <option value={0}>Auto</option>
            {STRING_NAMES.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
          </select></label>}
          {drill === 'connect' && <label>Shapes to connect<select value={connectorSpan} disabled={locked} onChange={event => change({
            connectorSpan: event.target.value === 'all' ? 'all' : Number(event.target.value) as 2 | 3 | 4 | 5,
          })}>
            <option value={2}>2 · Adjacent</option><option value={3}>3 shapes</option><option value={4}>4 shapes</option>
            <option value={5}>5 shapes</option><option value="all">All · Tour and return</option>
          </select></label>}
          {drill === 'connect' && <label>Chords in route<select value={connectorChordSpan} disabled={locked} onChange={event => change({
            connectorChordSpan: event.target.value === 'all' ? 'all'
              : event.target.value ? Number(event.target.value) as 2 | 3 | 4 | 5 : '',
          })}>
            <option value="">Exercise default</option>
            {[2, 3, 4, 5].map(count => <option key={count} value={count}>{count} chords</option>)}
            <option value="all">All chords</option>
          </select></label>}
          {canPhrase && <label>Phrasing<select value={phrasing} disabled={locked} onChange={event => change({ phrasing: event.target.value as typeof phrasing })}>
            <option value="">{drill === 'phrase' || drill === 'echo-rhythm' ? 'Exercise default' : 'No pattern'}</option>
            {Object.entries(PHRASES).map(([id, pattern]) => <option key={id} value={id}>{pattern.label}</option>)}
          </select></label>}
          {drill === 'lick' && <label>Motif<select value={motif} disabled={locked} onChange={event => change({ motif: event.target.value as typeof motif })}>
            <option value="">Exercise pattern</option>
            {Object.entries(MOTIFS).map(([id, pattern]) => <option key={id} value={id}>{pattern.label}</option>)}
          </select></label>}
          {drill === 'lick' && motif && <>
            <label>Enter on beat<select value={motifBeat} disabled={locked} onChange={event => change({ motifBeat: Number(event.target.value) as typeof motifBeat })}>
              {BEATS.map(value => <option key={value} value={value}>{value}</option>)}
            </select></label>
            <label>Motif rhythm<select value={motifRhythm} disabled={locked} onChange={event => change({ motifRhythm: event.target.value as typeof motifRhythm })}>
              <option value="written">As written</option><option value="syncopated">Syncopated</option>
            </select></label>
          </>}
        </div>
        <div className="improv-label-display"><DisplayModeToggle /></div>
        <fieldset className="improv-overlay-control">
          <legend>NECK OVERLAYS</legend>
          <div>{OVERLAYS.filter(({ id }) => earOnly ? id === 'scale' : !modal || id === 'scale' || id === 'chord' || id === 'target').map(({ id, label }) => <button
            key={id} type="button" className={overlays.has(id) ? 'is-selected' : ''} aria-pressed={overlays.has(id)}
            onClick={() => toggleOverlay(id)}><i className={`overlay-swatch swatch-${id}`} />{modal && id === 'scale' ? 'Mode notes' : label}</button>)}</div>
        </fieldset>
        {!earOnly && <details className="improv-theory">
          <summary>Why these notes?</summary>
          <p><strong>{activeBar.chord.symbol} · {activeBar.chord.degree}</strong>{!modal && ` in ${plan.parentMajor} major`}. Chord tones: {chordNotes}.</p>
          <p>{modal ? 'Use the triad as a landing point. The other marked notes give each mode its sound.'
            : 'Aim for a triad note when the backing changes chord. Use the pentatonic notes to move between those landings.'}</p>
          {activeBar.added && <p>{activeBar.added.text}</p>}
        </details>}
      </div>

      <div className="improv-control-panel improv-transport-panel">
        <div className="improv-panel-heading"><span>Backing track</span><small>Four beats per bar</small></div>
        <div className="improv-playback-options">
          <label className="improv-range-control"><span>Tempo <b>{bpm} BPM</b></span><input aria-label="Tempo" type="range" min="50" max="160" step="1" value={bpm} disabled={locked} onChange={event => change({ bpm: Number(event.target.value) })} /></label>
          <label className="improv-range-control"><span>Backing level <b>{Math.round(volume * 100)}%</b></span><input aria-label="Backing volume" type="range" min="0" max="1" step="0.01" value={volume} disabled={capturing} onChange={event => setVolume(Number(event.target.value))} /></label>
          <label className="improv-groove-control">Groove<select value={groove} disabled={locked} onChange={event => change({ groove: event.target.value as ImprovGroove })}>
            <option value="pocket">Pocket</option><option value="soul">Soul</option><option value="rock">Rock</option><option value="shuffle">Shuffle</option><option value="half-time">Half-time</option>
          </select></label>
          {drill !== 'free' && <label className="improv-groove-control">Loop limit
            <select value={roundLimit} disabled={locked} onChange={event => change({ roundLimit: Number(event.target.value) })}>
              <option value={0}>Keep looping</option><option value={1}>One loop</option><option value={2}>Two loops</option><option value={4}>Four loops</option>
            </select>
          </label>}
        </div>
        <p className="improv-audio-note">Backing plays the harmony and groove. Guided exercises also play the marked example.</p>
      </div>
    </section>

    {drill === 'free' && <ImprovTakes signature={`v1:${backingDescription}:${plan.bars.map(bar => bar.chord.symbol).join(',')}`} description={backingDescription}
      playing={isPlaying} startBacking={transport.restart} stopBacking={transport.stop} onRecordingChange={setCapturing} />}
    <p className="improv-honesty-note">Play on your guitar. The studio does not listen to or grade your playing.</p>
    <ImprovPractice key={exercise.id} exerciseId={exercise.id} group={preset?.group ?? ''} seconds={transport.seconds}
      rounds={transport.rounds} playing={isPlaying} disabled={locked} onExercise={selectExercise} />

    {!isPlaying && !locked && transport.rounds > 0 && <div className="improv-rating">
      <PracticeRating exerciseId={exercise.id} exerciseType={exercise.type} timeSpentSeconds={transport.seconds} />
    </div>}
  </section>;
};

export default ImprovStudio;
