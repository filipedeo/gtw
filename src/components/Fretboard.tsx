import { useRef, useEffect, useState, useMemo, useId, type KeyboardEvent, type MouseEvent } from 'react';
import { useGuitarStore } from '../stores/guitarStore';
import { useAudioStore } from '../stores/audioStore';
import { NOTE_NAMES, normalizeNoteName, type FretPosition } from '../types/guitar';
import { getNoteAtPosition } from '../utils/fretboardCalculations';
import { computeWindow, computeFretWindow, xAtPos, fretAtX, FB_CONST } from '../utils/fretboardWindow';
import { playNote, initAudio } from '../lib/audioEngine';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { getKeySpelledNotes } from '../lib/theoryEngine';
import { getDegreeLabel, spellChromaForContext } from '../utils/degreeLabels';
import { NeckGrid, NeckToolbar } from './NeckView';

interface FretboardProps {
  onNoteClick?: (position: FretPosition, note: string) => void;
  interactive?: boolean;
  hideNoteNames?: boolean;
  revealedPositions?: readonly FretPosition[];
  chordNoteSpellings?: readonly string[];
}

const EMPTY: readonly FretPosition[] = [];
const positionKey = ({ string, fret }: FretPosition) => `${string}:${fret}`;
const pitchName = (note: string) => note.replace(/-?\d+$/, '');

export default function Fretboard({
  onNoteClick, interactive = true, hideNoteNames = false, revealedPositions = EMPTY,
  chordNoteSpellings,
}: FretboardProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const clickTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [width, setWidth] = useState(900);
  const [clicked, setClicked] = useState<FretPosition | null>(null);
  const [cursor, setCursor] = useState<FretPosition | null>(null);
  const hintId = useId();
  const { instrument, stringCount, tuning, fretCount, displayMode, highlightedPositions,
    secondaryHighlightedPositions, maskedPositions, rootNote, scaleContext, showAllNotes } = useGuitarStore();
  const volume = useAudioStore(state => state.masterVolume);
  const { isMobile } = useBreakpoint();
  const effectiveFretCount = isMobile ? Math.min(fretCount, 12) : fretCount;
  const { startFret, endFret } = useMemo(() => computeFretWindow({
    positions: [...highlightedPositions, ...secondaryHighlightedPositions, ...maskedPositions],
    fretCount, effectiveFretCount, showAllNotes,
  }), [highlightedPositions, secondaryHighlightedPositions, maskedPositions, fretCount, effectiveFretCount, showAllNotes]);
  const win = computeWindow({ startFret, endFret, containerWidth: width, stringCount, isMobile });
  const { canvasWidth, canvasHeight, nutWidth, noteRadius: radius, stringSpacing } = win;
  const { PADDING_X, PADDING_Y } = FB_CONST;
  const xAt = (fret: number) => xAtPos(win, fret);
  const noteX = (fret: number) => fret === 0 ? PADDING_X + nutWidth / 2 : xAt(fret - .5);
  const rowY = (row: number) => PADDING_Y + row * stringSpacing;
  const targetFret = maskedPositions[0]?.fret;
  const targetX = targetFret !== undefined ? noteX(targetFret) : null;
  const stringY = (string: number) => rowY(stringCount - 1 - string);
  const range = `Frets ${startFret}–${endFret}`;
  const spellingTable = useMemo(
    () => scaleContext ? getKeySpelledNotes(scaleContext.root, scaleContext.name) : null,
    [scaleContext],
  );

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => () => {
    if (clickTimeout.current) clearTimeout(clickTimeout.current);
  }, []);
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollLeft = 0;
  }, [startFret, endFret]);
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll || targetX === null || scroll.scrollWidth <= scroll.clientWidth) return;
    if (targetX < scroll.scrollLeft + 14 || targetX > scroll.scrollLeft + scroll.clientWidth - 14) {
      scroll.scrollLeft = targetX - scroll.clientWidth / 2;
    }
  }, [targetX, width]);

  const masked = new Set(maskedPositions.map(positionKey));
  const revealed = new Set(revealedPositions.map(positionKey));
  const shouldHide = (key: string) => !revealed.has(key) && (hideNoteNames || masked.has(key));
  const describeNote = (position: FretPosition) => {
    const pitch = normalizeNoteName(pitchName(getNoteAtPosition(position, tuning, stringCount)));
    const chroma = NOTE_NAMES.indexOf(pitch);
    const name = chordNoteSpellings?.[chroma] ?? spellChromaForContext(spellingTable, rootNote, chroma, pitch);
    return { name, chroma };
  };
  const visible = (position: FretPosition) => position.fret >= startFret && position.fret <= endFret
    && position.string >= 0 && position.string < stringCount;
  const rootChroma = rootNote ? NOTE_NAMES.indexOf(normalizeNoteName(rootNote)) : -1;
  const rootSpelling = rootNote && rootChroma !== -1
    ? chordNoteSpellings?.[rootChroma] ?? spellChromaForContext(spellingTable, rootNote, rootChroma, rootNote)
    : null;
  const notes = new Map<string, { position: FretPosition; kind: 'ghost' | 'secondary' | 'note' }>();
  if (showAllNotes) {
    for (let string = 0; string < stringCount; string++) {
      for (let fret = startFret; fret <= endFret; fret++) {
        const position = { string, fret };
        notes.set(positionKey(position), { position, kind: 'ghost' });
      }
    }
  }
  const addNotes = (positions: readonly FretPosition[], kind: 'note' | 'secondary') => {
    for (const position of positions) if (visible(position)) notes.set(positionKey(position), { position, kind });
  };
  addNotes(secondaryHighlightedPositions, 'secondary');
  addNotes(highlightedPositions, 'note');
  addNotes(maskedPositions, 'note');
  if (clicked && visible(clicked) && !notes.has(positionKey(clicked))) addNotes([clicked], 'note');

  const describePositions = (positions: FretPosition[]) => positions.filter(visible).map(position =>
    `${shouldHide(positionKey(position)) ? '?' : describeNote(position).name} on string ${stringCount - position.string}, fret ${position.fret}`,
  ).join('; ');
  const descriptions = [describePositions(highlightedPositions), describePositions(secondaryHighlightedPositions)].filter(Boolean);
  const strings = Array.from({ length: stringCount }, (_, row) => {
    const string = stringCount - 1 - row;
    const key = positionKey({ string, fret: 0 });
    return masked.has(key) && !revealed.has(key) ? '' : pitchName(tuning.notes[string] ?? '');
  });

  const activate = async (position: FretPosition) => {
    await initAudio();
    const note = getNoteAtPosition(position, tuning, stringCount);
    if (clickTimeout.current) clearTimeout(clickTimeout.current);
    setClicked(position);
    playNote(note, { duration: 1.5, velocity: volume * .8 });
    clickTimeout.current = setTimeout(() => { setClicked(null); clickTimeout.current = null; }, 1500);
    onNoteClick?.(position, note);
  };

  const handleClick = (event: MouseEvent<SVGSVGElement>) => {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const fret = fretAtX(win, x);
    const row = Math.round((y - PADDING_Y) / stringSpacing);
    const position = { fret, string: stringCount - 1 - row };
    if (!visible(position)) return;
    setCursor(null);
    void activate(position);
  };

  const handleKey = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    let string = Math.min(stringCount - 1, cursor?.string ?? stringCount - 1);
    let fret = Math.max(startFret, Math.min(endFret, cursor?.fret ?? startFret));
    switch (event.key) {
      case 'ArrowUp': string = Math.min(stringCount - 1, string + 1); break;
      case 'ArrowDown': string = Math.max(0, string - 1); break;
      case 'ArrowLeft': fret = Math.max(startFret, fret - 1); break;
      case 'ArrowRight': fret = Math.min(endFret, fret + 1); break;
      case 'Enter': if (!event.repeat) void activate({ string, fret }); break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
    setCursor({ string, fret });
    const scroll = scrollRef.current;
    if (scroll && scroll.scrollWidth > scroll.clientWidth) {
      const x = noteX(fret) * event.currentTarget.clientWidth / canvasWidth;
      if (x < scroll.scrollLeft + 14 || x > scroll.scrollLeft + scroll.clientWidth - 14) {
        scroll.scrollLeft = x - scroll.clientWidth / 2;
      }
    }
  };

  const instrumentName = instrument === 'bass' ? 'Bass' : 'Guitar';
  const hasTargets = highlightedPositions.some(position => shouldHide(positionKey(position)))
    || maskedPositions.some(position => shouldHide(positionKey(position)));
  return <div className="neck-panel practice-neck">
    <NeckToolbar instrument={instrument} detail={range} />
    <div ref={scrollRef} className="neck-scroll" data-neck-scroll>
      <NeckGrid width={canvasWidth} height={canvasHeight} left={PADDING_X} right={xAt(endFret)}
        firstFret={startFret} lastFret={endFret} strings={strings} xAt={xAt} noteX={noteX} rowY={rowY}
        role="img" style={{ minWidth: canvasWidth }}
        aria-label={`${instrumentName} fretboard with ${stringCount} strings, showing frets ${startFret} to ${endFret}. ${descriptions.length ? `Highlighted notes: ${descriptions.join('. ')}` : 'No notes highlighted'}`}
        tabIndex={interactive ? 0 : undefined}
        aria-describedby={interactive ? hintId : undefined}
        aria-keyshortcuts={interactive ? 'ArrowLeft ArrowRight ArrowUp ArrowDown Enter' : undefined}
        onClick={interactive ? handleClick : undefined}
        onKeyDown={interactive ? handleKey : undefined}
        onBlur={interactive ? () => setCursor(null) : undefined}>
        {[...notes].map(([key, { position, kind }]) => {
          let variant: 'ghost' | 'secondary' | 'note' | 'target' | 'active' | 'root' = kind;
          let label: string | null = null;
          if (shouldHide(key)) {
            if (kind === 'note') {
              variant = 'target';
              label = '?';
            }
          } else {
            const { name, chroma } = describeNote(position);
            const isRoot = chroma !== -1 && chroma === rootChroma && kind !== 'secondary';
            const isActive = clicked && positionKey(clicked) === key;
            variant = isActive ? 'active' : isRoot ? 'root' : kind;
            label = rootSpelling && chroma !== -1 && displayMode !== 'notes'
              ? getDegreeLabel(rootSpelling, name, (chroma - rootChroma + 12) % 12, displayMode) : name;
          }
          const x = noteX(position.fret);
          const y = stringY(position.string);
          return <g key={key} aria-hidden="true" transform={`translate(${x} ${y})`}>
            {variant === 'root' && <circle r={radius + 2} className="neck-root-ring" />}
            <circle r={kind === 'ghost' ? radius - 1 : radius} className={`neck-note neck-note--${variant}`} />
            {label && <text className="neck-note-label">{label}</text>}
          </g>;
        })}
        {cursor && visible(cursor) && <rect className="neck-cursor"
          x={noteX(cursor.fret) - radius - 3} y={stringY(cursor.string) - radius - 3}
          width={2 * radius + 6} height={2 * radius + 6} rx="4" />}
      </NeckGrid>
    </div>
    {interactive && <>
      <span id={hintId} className="sr-only">Use the arrow keys to choose a fret and string. Press Enter to play it.</span>
      <span className="sr-only" role="status">{cursor && `String ${stringCount - cursor.string}, fret ${cursor.fret}`}</span>
    </>}
    {(highlightedPositions.length > 0 || hasTargets) && <div className="neck-legend">
      {rootNote && !hideNoteNames && <span><i className="neck-key-root" /> Root</span>}
      {(!hideNoteNames || revealed.size > 0) && <span><i /> Note</span>}
      {hasTargets && <span><i className="neck-key-target" /> Find this note</span>}
    </div>}
  </div>;
}