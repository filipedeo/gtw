import React, { useState, useEffect, useId, useRef, useCallback } from 'react';
import { PlayIcon, PauseIcon } from './icons';
import { Button } from './ui';

interface PracticeTimerProps {
  targetMinutes?: number;
}

const TARGET_PRESETS = [5, 10, 15, 30, 60];

const PracticeTimer: React.FC<PracticeTimerProps> = React.memo(({ targetMinutes: initialTarget }) => {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [targetMinutes, setTargetMinutes] = useState<number | null>(initialTarget ?? null);
  const [showTargetPicker, setShowTargetPicker] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<HTMLButtonElement>(null);
  const targetButtonRef = useRef<HTMLButtonElement>(null);
  const targetPickerId = useId();

  useEffect(() => {
    if (!showTargetPicker) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setShowTargetPicker(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setShowTargetPicker(false);
      targetButtonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showTargetPicker]);

  const selectTarget = (minutes: number | null) => {
    setTargetMinutes(minutes);
    setShowTargetPicker(false);
    targetButtonRef.current?.focus();
  };

  const startTimer = useCallback(() => {
    setIsRunning(true);
  }, []);

  const pauseTimer = useCallback(() => {
    setIsRunning(false);
  }, []);

  const resetTimer = useCallback(() => {
    setIsRunning(false);
    setElapsedSeconds(0);
  }, []);

  const toggleTimer = useCallback(() => {
    if (isRunning) {
      pauseTimer();
    } else {
      startTimer();
    }
  }, [isRunning, pauseTimer, startTimer]);

  // Interval management
  useEffect(() => {
    if (isRunning) {
      intervalRef.current = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isRunning]);

  const formatTime = (totalSeconds: number): string => {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  };

  const targetSeconds = targetMinutes ? targetMinutes * 60 : null;
  const targetReached = targetSeconds !== null && elapsedSeconds >= targetSeconds;
  const progressPercent = targetSeconds ? Math.min((elapsedSeconds / targetSeconds) * 100, 100) : 0;

  // Determine timer color based on state
  const getTimerColor = (): string => {
    if (targetReached) return 'var(--success)';
    if (isRunning) return 'var(--accent)';
    return 'var(--text)';
  };

  return (
    <div ref={containerRef} className="flex items-center gap-2 relative" onBlur={event => {
      if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setShowTargetPicker(false);
    }}>
      {/* Timer display */}
      <button type="button" ref={timerRef}
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-sm font-mono cursor-pointer transition-all min-w-[44px] min-h-[44px]"
        style={{
          backgroundColor: targetReached
            ? 'var(--success-bg)'
            : isRunning
              ? 'var(--accent-subtle-bg)'
              : 'var(--surface-sunken)',
          color: getTimerColor(),
          border: `1px solid ${targetReached ? 'var(--success)' : 'transparent'}`,
        }}
        onClick={toggleTimer}
        title={isRunning ? 'Pause timer' : 'Start timer'}
        aria-label={`Practice timer: ${formatTime(elapsedSeconds)}${targetMinutes ? ` of ${targetMinutes} minutes` : ''}. ${isRunning ? 'Pause timer' : 'Start timer'}`}
      >
        {/* Play/Pause icon */}
        {isRunning ? <PauseIcon size={14} /> : <PlayIcon size={14} />}

        {/* Time display */}
        <span className="font-bold tabular-nums" style={{ minWidth: '3.5rem', textAlign: 'center' }}>
          {formatTime(elapsedSeconds)}
        </span>

        {/* Target indicator */}
        {targetMinutes && (
          <span
            className="text-xs opacity-70"
            style={{ color: getTimerColor() }}
          >
            / {targetMinutes}m
          </span>
        )}
      </button>

      {/* Progress bar (only when target is set) */}
      {targetMinutes && isRunning && (
        <div
          className="absolute bottom-0 left-0 h-0.5 rounded-full transition-all"
          style={{
            width: `${progressPercent}%`,
            backgroundColor: targetReached ? 'var(--success)' : 'var(--accent)',
          }}
          role="progressbar"
          aria-valuenow={Math.min(elapsedSeconds, targetSeconds ?? 0)}
          aria-valuemin={0}
          aria-valuemax={targetSeconds ?? 0}
          aria-label="Timer progress"
        />
      )}

      {/* Target time picker button */}
      <Button ref={targetButtonRef} variant="secondary" className="min-w-[44px] px-2 text-xs"
        onClick={() => setShowTargetPicker(current => !current)}
        title="Set target time"
        aria-label="Set target practice time"
        aria-expanded={showTargetPicker}
        aria-controls={showTargetPicker ? targetPickerId : undefined}
      >
        {targetMinutes ? `${targetMinutes}m` : 'Set'}
      </Button>

      {/* Target picker dropdown */}
      {showTargetPicker && (
        <div id={targetPickerId}
          className="absolute top-full right-0 mt-1 p-2 rounded-lg shadow-lg z-50"
          style={{
            backgroundColor: 'var(--bg-primary)',
            border: '1px solid var(--border-color)',
          }}
          role="group"
          aria-label="Target time options"
        >
          <p className="text-xs mb-1.5 px-1" style={{ color: 'var(--text-muted)' }}>
            Target time
          </p>
          <div className="flex flex-col gap-1">
            {TARGET_PRESETS.map((mins) => (
              <button type="button"
                key={mins}
                className="text-xs px-3 py-2 rounded text-left transition-colors min-h-[44px] flex items-center"
                style={{
                  backgroundColor: targetMinutes === mins ? 'var(--accent-primary)' : 'transparent',
                  color: targetMinutes === mins ? 'white' : 'var(--text-secondary)',
                }}
                onClick={() => selectTarget(mins)}
                aria-pressed={targetMinutes === mins}
              >
                {mins} min
              </button>
            ))}
            <button type="button"
              className="text-xs px-3 py-2 rounded text-left transition-colors min-h-[44px] flex items-center"
              style={{
                backgroundColor: targetMinutes === null ? 'var(--accent-primary)' : 'transparent',
                color: targetMinutes === null ? 'white' : 'var(--text-muted)',
              }}
              onClick={() => selectTarget(null)}
              aria-pressed={targetMinutes === null}
            >
              No target
            </button>
          </div>
        </div>
      )}

      {/* Reset button */}
      {elapsedSeconds > 0 && (
        <button type="button"
          className="text-xs px-2 py-1.5 rounded transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
          style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}
          onClick={() => {
            resetTimer();
            timerRef.current?.focus();
          }}
          title="Reset timer"
          aria-label="Reset practice timer"
        >
          Reset
        </button>
      )}
    </div>
  );
});

export default PracticeTimer;
