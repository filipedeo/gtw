import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { formatTypeLabel } from '../api/exercises';
import { IMPROV_PRESETS } from '../data/improvPresets';
import type { Exercise } from '../types/exercise';
import type { Instrument } from '../types/guitar';
import { XIcon } from './icons';
import { Button } from './ui';
import './exerciseFinder.css';

const studioGroups = new Map(IMPROV_PRESETS.map(({ exercise, group }) => [exercise.id, group]));

function normalize(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/♯/g, '#').replace(/♭/g, 'b').replace(/[^a-z0-9#]+/g, ' ').trim();
}

function startsWord(text: string, term: string) {
  return text.startsWith(term) || text.includes(` ${term}`);
}

interface Props {
  exercises: readonly Exercise[];
  instrument: Instrument;
  currentId?: string;
  onClose: () => void;
  onSelect: (exercise: Exercise) => void;
}

export default function ExerciseFinder({ exercises, instrument, currentId, onClose, onSelect }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const resultsList = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const catalog = useMemo(() => exercises.flatMap(exercise => {
    const { type, id, title, description, instruments } = exercise;
    const studio = type === 'improv-studio';
    if (!studio && instruments && !instruments.includes(instrument)) return [];
    const group = studioGroups.get(id);
    const category = group ? `Improv Studio · ${group}${instrument === 'bass' ? ' · 6-string guitar' : ''}` : formatTypeLabel(type);
    return [{ exercise, category, title: normalize(title), visible: normalize(`${title} ${category}`), description: normalize(description) }];
  }).sort((a, b) => a.exercise.title.localeCompare(b.exercise.title)), [exercises, instrument]);

  const phrase = normalize(query);
  const results = useMemo(() => {
    if (!phrase) return catalog.map(entry => ({ entry, showDescription: false }));
    const terms = phrase.split(' ');
    return catalog.flatMap(entry => {
      const visibleMatch = terms.every(term => startsWord(entry.visible, term));
      const rank = entry.title === phrase ? 0 : entry.title.startsWith(phrase) ? 1 : startsWord(entry.title, phrase) ? 2
        : terms.every(term => startsWord(entry.title, term)) ? 3 : visibleMatch ? 4
        : terms.every(term => startsWord(entry.visible, term) || startsWord(entry.description, term)) ? 5 : null;
      return rank === null ? [] : [{ entry, rank, showDescription: !visibleMatch }];
    }).sort((a, b) => a.rank - b.rank);
  }, [catalog, phrase]);

  useLayoutEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    input.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (resultsList.current) resultsList.current.scrollTop = 0;
  }, [query]);

  const dismiss = () => {
    dialog.current?.close();
    onClose();
  };
  const openExercise = (exercise: Exercise) => {
    dialog.current?.close();
    onSelect(exercise);
  };

  return (
    <dialog id="exercise-finder" ref={dialog} className="practice-tools exercise-finder" aria-labelledby="exercise-finder-title"
      onCancel={event => { event.preventDefault(); dismiss(); }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
          event.preventDefault();
          dismiss();
        }
      }}
      onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
      <header className="practice-tools-header">
        <h2 id="exercise-finder-title">Find exercises</h2>
        <Button variant="ghost" iconOnly aria-label="Close exercise finder" onClick={dismiss}><XIcon size={18} /></Button>
      </header>
      <form className="exercise-finder-form" role="search" onSubmit={event => {
        event.preventDefault();
        if (phrase && results[0]) openExercise(results[0].entry.exercise);
      }}>
        <label htmlFor="exercise-finder-query" className="sr-only">Search exercises</label>
        <input id="exercise-finder-query" ref={input} type="search" value={query} autoComplete="off"
          placeholder="Search by name or topic" onChange={event => setQuery(event.target.value)} />
        <p className="exercise-finder-count" role="status">
          {results.length ? `${results.length} ${results.length === 1 ? 'exercise' : 'exercises'}` : 'No matching exercises. Try another name or topic.'}
        </p>
      </form>
      <ul ref={resultsList} className="exercise-finder-results" aria-label="Matching exercises">
        {results.map(({ entry: { exercise, category }, showDescription }) => (
          <li key={exercise.id}>
            <button type="button" className="launch-card exercise-finder-result" aria-current={exercise.id === currentId ? 'true' : undefined}
              onClick={() => openExercise(exercise)}>
              <span className="exercise-finder-result-label">
                <strong>{exercise.title}</strong>
                <span>{category}</span>
                {showDescription && <span className="exercise-finder-match">{exercise.description}</span>}
              </span>
              <span aria-hidden="true">→</span>
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
