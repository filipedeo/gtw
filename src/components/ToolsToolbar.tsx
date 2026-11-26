import type { Ref } from 'react';
import GuitarTuner from './GuitarTuner';
import MetronomeControls from './MetronomeControls';
import { Button, Card } from './ui';
import { cn } from '../lib/cn';
import { TargetIcon, MusicIcon, XIcon } from './icons';

export type ActiveToolTab = 'tuner' | 'metronome' | null;

interface ToolsToolbarProps {
  activeTab: ActiveToolTab;
  onTabChange: (tab: NonNullable<ActiveToolTab>, trigger: HTMLButtonElement) => void;
  onClose: () => void;
  panelRef: Ref<HTMLDivElement>;
  hideTabButtons: boolean;
}

const TAB_BASE =
  'inline-flex items-center gap-1.5 px-3 phone-touch min-h-[var(--target-compact)] ' +
  'rounded-t-[var(--rad-md)] text-[length:var(--fs-sm)] font-medium transition-colors border-b-2 cursor-pointer';

export default function ToolsToolbar({ activeTab, onTabChange, onClose, panelRef, hideTabButtons }: ToolsToolbarProps) {

  const tabClass = (tab: ActiveToolTab) =>
    cn(
      TAB_BASE,
      activeTab === tab
        ? 'bg-surface-raised text-accent border-accent'
        : 'bg-surface-sunken text-fg-muted border-transparent hover:bg-surface-hover hover:text-fg',
    );

  return (
    <div className="tools-toolbar max-w-[1800px] mx-auto px-4 mt-2">
      {/* Tab toggles */}
      <div className="flex gap-2" style={{ display: hideTabButtons ? 'none' : undefined }}>
        <button
          type="button"
          onClick={event => onTabChange('tuner', event.currentTarget)}
          className={tabClass('tuner')}
          aria-expanded={activeTab === 'tuner'}
          aria-controls="tool-panel"
        >
          <TargetIcon size={16} /> Tuner
        </button>
        <button
          type="button"
          onClick={event => onTabChange('metronome', event.currentTarget)}
          className={tabClass('metronome')}
          aria-expanded={activeTab === 'metronome'}
          aria-controls="tool-panel"
        >
          <MusicIcon size={16} /> Metronome
        </button>
      </div>

      {/* Panel content — both always mounted for audio persistence, visibility toggled */}
      <Card
        ref={activeTab ? panelRef : null}
        id="tool-panel"
        role="region"
        aria-label={activeTab === 'tuner' ? 'Tuner' : 'Metronome'}
        elevation={2}
        className="tools-overlay"
        style={{ display: activeTab ? 'block' : 'none' }}
      >
        {hideTabButtons && activeTab && (
          <div className="flex justify-end">
            <Button variant="ghost" onClick={onClose} aria-label={`Hide ${activeTab}`}>
              <XIcon size={16} /> Hide
            </Button>
          </div>
        )}
        <div style={{ display: activeTab === 'tuner' ? 'block' : 'none' }}>
          <GuitarTuner />
        </div>
        <div style={{ display: activeTab === 'metronome' ? 'block' : 'none' }}>
          <MetronomeControls />
        </div>
      </Card>
    </div>
  );
}
