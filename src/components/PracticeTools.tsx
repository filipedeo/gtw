import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import ErrorBoundary from './ErrorBoundary';
import Fretboard from './Fretboard';
import GoalPicker from './GoalPicker';
import LearningPathCard from './LearningPathCard';
import PracticePlanCard from './PracticePlanCard';
import ProgressDashboard from './ProgressDashboard';
import SessionPlanner from './SessionPlanner';
import { XIcon } from './icons';
import { Button } from './ui';
import './practiceTools.css';

const VIEWS = [
  { id: 'path', label: 'Path' },
  { id: 'plan', label: 'Plan' },
  { id: 'progress', label: 'Progress' },
  { id: 'reference', label: 'Fretboard' },
] as const;

export type PracticeTool = typeof VIEWS[number]['id'];

interface Props {
  openView: PracticeTool | null;
  showReference: boolean;
  onView: (view: PracticeTool) => void;
  onClose: () => void;
  onPractice: () => void;
}

export default function PracticeTools({ openView, showReference, onView, onClose, onPractice }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const isOpen = openView !== null;
  const view = openView === 'reference' && !showReference ? 'path' : openView ?? 'path';
  const viewCount = showReference ? VIEWS.length : VIEWS.length - 1;

  useLayoutEffect(() => {
    const element = dialog.current;
    if (element && isOpen !== element.open) {
      if (isOpen) element.showModal();
      else element.close();
    }
  }, [isOpen]);

  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [view, isOpen]);

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = (index + viewCount - 1) % viewCount; break;
      case 'ArrowRight': next = (index + 1) % viewCount; break;
      case 'Home': next = 0; break;
      case 'End': next = viewCount - 1; break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
    onView(VIEWS[next].id);
    dialog.current?.querySelector<HTMLButtonElement>(`#practice-tools-tab-${VIEWS[next].id}`)?.focus();
  }

  return (
    <dialog ref={dialog} id="practice-tools" className="practice-tools" aria-labelledby="practice-tools-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.currentTarget === event.target) onClose(); }}>
      <header className="practice-tools-header">
        <h2 id="practice-tools-title">Practice tools</h2>
        <Button variant="ghost" iconOnly onClick={onClose} aria-label="Close practice tools"><XIcon size={18} /></Button>
      </header>
      <div role="tablist" aria-label="Practice tools" className="practice-tools-tabs">
        {VIEWS.slice(0, viewCount).map(({ id, label }, index) => (
          <button key={id} type="button" id={`practice-tools-tab-${id}`} role="tab" aria-selected={view === id}
            aria-controls={`practice-tools-panel-${id}`} tabIndex={view === id ? 0 : -1}
            onClick={() => onView(id)} onKeyDown={event => moveTab(event, index)}>{label}</button>
        ))}
      </div>
      <div ref={body} className="practice-tools-main">
        <section role="tabpanel" id="practice-tools-panel-path" aria-labelledby="practice-tools-tab-path" hidden={view !== 'path'}>
          <GoalPicker />
          <LearningPathCard onPractice={onPractice} />
        </section>
        <section role="tabpanel" id="practice-tools-panel-plan" aria-labelledby="practice-tools-tab-plan" hidden={view !== 'plan'}>
          <SessionPlanner onPractice={onPractice} />
          <PracticePlanCard onPractice={onPractice} />
        </section>
        <section role="tabpanel" id="practice-tools-panel-progress" aria-labelledby="practice-tools-tab-progress" hidden={view !== 'progress'}>
          <ProgressDashboard onPractice={onPractice} />
        </section>
        {showReference && <section role="tabpanel" id="practice-tools-panel-reference" aria-labelledby="practice-tools-tab-reference" hidden={view !== 'reference'}>
          {isOpen && view === 'reference' && <>
            <p className="practice-tools-hint">Tap a note or use the arrow keys and Enter.</p>
            <ErrorBoundary><Fretboard /></ErrorBoundary>
          </>}
        </section>}
      </div>
    </dialog>
  );
}
