import React, { useEffect, useRef, useCallback } from 'react';
import AudioControls from './AudioControls';
import SettingsPanel from './SettingsPanel';
import { Button } from './ui';
import { XIcon, TargetIcon, MusicIcon, ChevronRightIcon } from './icons';
import { useGuitarStore } from '../stores/guitarStore';
import { INSTRUMENT_STRING_COUNTS } from '../types/guitar';

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTool: (tool: 'tuner' | 'metronome') => void;
  onOpenPlanner: () => void;
  onOpenPracticeTools: () => void;
}

const MobileDrawer: React.FC<MobileDrawerProps> = ({ isOpen, onClose, onSelectTool, onOpenPlanner, onOpenPracticeTools }) => {
  const drawerRef = useRef<HTMLDivElement>(null);
  const { instrument, stringCount, setStringCount, setInstrument } = useGuitarStore();

  // Focus trap
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
      return;
    }
    if (e.key !== 'Tab' || !drawerRef.current) return;

    const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
      'button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }, [onClose]);

  // Focus first element when opened
  useEffect(() => {
    if (isOpen && drawerRef.current) {
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
        'button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length > 0) {
        focusable[0].focus();
      }
    }
  }, [isOpen]);

  // Lock body scroll when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleToolSelect = (tool: 'tuner' | 'metronome') => {
    onSelectTool(tool);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Menu"
      onKeyDown={handleKeyDown}
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 cursor-pointer"
        aria-hidden="true"
        onClick={onClose}
      />

      {/* Drawer panel */}
      <div
        ref={drawerRef}
        className="relative w-[calc(100%_-_24px)] max-w-md h-full overflow-y-auto drawer-slide-in bg-surface"
      >
        <div className="p-4">
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-fg-strong">
              Menu
            </h2>
            <Button
              variant="ghost"
              iconOnly
              onClick={onClose}
              aria-label="Close menu"
            >
              <XIcon size={20} />
            </Button>
          </div>

          {/* Tools section */}
          <section className="mb-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider mb-2 text-fg-muted">
              Tools
            </h3>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => handleToolSelect('tuner')}
                className="flex-1"
              >
                <TargetIcon size={18} /> Tuner
              </Button>
              <Button
                variant="secondary"
                onClick={() => handleToolSelect('metronome')}
                className="flex-1"
              >
                <MusicIcon size={18} /> Metronome
              </Button>
            </div>
            <Button variant="secondary" onClick={onOpenPracticeTools} className="mt-2 w-full"
              aria-haspopup="dialog" aria-controls="practice-tools">Practice tools</Button>
            <Button variant="secondary" onClick={onOpenPlanner} className="mt-2 w-full"
              aria-haspopup="dialog" aria-controls="practice-tools">
              Open session planner
            </Button>
          </section>

          {/* Audio Controls */}
          <section className="mb-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider mb-2 text-fg-muted">
              Drone & Volume
            </h3>
            <div className="card p-3">
              <AudioControls />
            </div>
          </section>

          {/* Settings */}
          <section className="mb-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider mb-2 text-fg-muted">
              Settings
            </h3>
            <div className="card p-3">
              <SettingsPanel />
            </div>
          </section>

          {/* Instrument & string toggle */}
          <section className="mb-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider mb-2 text-fg-muted">
              Instrument
            </h3>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  const options = INSTRUMENT_STRING_COUNTS[instrument];
                  const next = (options.findIndex(option => option === stringCount) + 1) % options.length;
                  setStringCount(options[next]);
                }}
                className="flex-1"
                aria-label={`Currently ${stringCount}-string ${instrument}. Click to change string count.`}
              >
                {stringCount}-string {instrument}
              </Button>
              <Button
                variant="secondary"
                onClick={() => setInstrument(instrument === 'guitar' ? 'bass' : 'guitar')}
                className="flex-1"
              >
                <ChevronRightIcon size={16} className="text-fg-muted" />
                {instrument === 'guitar' ? 'Bass' : 'Guitar'}
              </Button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default MobileDrawer;
