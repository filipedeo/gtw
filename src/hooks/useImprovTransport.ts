import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ImprovAudio } from '../lib/improvAudio';
import type { ImprovGroove, ImprovPlan } from '../types/improv';

type TransportStatus = 'idle' | 'starting' | 'playing';

const BAR_STEPS = 16;
const SEEK_LEAD = 0.025;

interface Session {
  audio: ImprovAudio;
  exerciseId: string;
  plan: ImprovPlan;
  groove: ImprovGroove;
  sixteenth: number;
  downbeat: number;
  firstStep: number;
  completed: number;
  spent: number;
  loopLimit: number;
  countIn: boolean;
  next: number;
  endStep: number;
  timer: number | null;
  started: boolean;
}

interface Preview {
  context: AudioContext;
  audio: ImprovAudio | null;
  timer: number | null;
}

function partialLoop(session: Session) {
  return session.firstStep ? session.plan.frames.length - session.firstStep : 0;
}

function timeAt(session: Session, now: number) {
  const duration = session.endStep * session.sixteenth;
  return now >= session.downbeat + duration ? duration : now - session.downbeat;
}

function ticksAt(session: Session, elapsed: number) {
  return elapsed === session.endStep * session.sixteenth
    ? session.endStep : Math.max(-BAR_STEPS, Math.floor(elapsed / session.sixteenth));
}

function roundsAt(session: Session, ticks: number) {
  return session.completed + Math.floor(Math.max(0, ticks - partialLoop(session)) / session.plan.frames.length);
}

async function resumeAudio(context: AudioContext) {
  let timer: number | undefined;
  try {
    await Promise.race([
      context.resume(),
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('Audio did not start. Check your browser audio permissions.')), 4000);
      }),
    ]);
    if (context.state !== 'running') throw new Error('Audio did not start. Check your browser audio permissions.');
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

export function useImprovTransport(exerciseId: string, plan: ImprovPlan, bpm: number, groove: ImprovGroove, volume: number, roundLimit?: number) {
  const [status, setStatus] = useState<TransportStatus>('idle');
  const [step, setStep] = useState(-BAR_STEPS);
  const [startSelection, setStartSelection] = useState<{ plan: ImprovPlan; bar: number }>();
  const startBar = startSelection?.plan === plan ? startSelection.bar : 0;
  const [rounds, setRounds] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const previewRef = useRef<Preview | null>(null);
  const statusRef = useRef<TransportStatus>('idle');
  const mountedRef = useRef(true);
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  const closePreview = useCallback(() => {
    const preview = previewRef.current;
    previewRef.current = null;
    if (!preview) return;
    if (preview.timer !== null) window.clearTimeout(preview.timer);
    void preview.context.close().catch(() => {});
  }, []);

  const syncPosition = useCallback((session: Session, now = session.audio.context.currentTime) => {
    if (!session.started || !mountedRef.current) return;
    const elapsed = timeAt(session, now);
    const ticks = ticksAt(session, elapsed);
    if (ticks < 0) {
      if (session.countIn) setStep(ticks);
      else {
        setRounds(session.completed);
        setSeconds(Math.floor(session.spent));
      }
      return;
    }
    setStep((session.firstStep + ticks) % session.plan.frames.length);
    setRounds(roundsAt(session, ticks));
    setSeconds(Math.floor(session.spent + elapsed));
  }, []);

  const stop = useCallback(() => {
    const session = sessionRef.current;
    sessionRef.current = null;
    closePreview();
    if (session) {
      syncPosition(session);
      if (session.timer !== null) window.clearInterval(session.timer);
      session.audio.context.onstatechange = null;
      void session.audio.context.close().catch(() => {});
    }
    statusRef.current = 'idle';
    if (mountedRef.current) setStatus('idle');
  }, [closePreview, syncPosition]);

  const schedule = useCallback((session: Session) => {
    if (sessionRef.current !== session) return;
    if (document.hidden) {
      stop();
      setError('Audio stopped because the page was hidden.');
      return;
    }
    const { audio, plan: playingPlan, downbeat, endStep, sixteenth } = session;
    const now = audio.context.currentTime;
    if (now >= downbeat + endStep * sixteenth) {
      stop();
      return;
    }
    const nextTime = downbeat + session.next * sixteenth;
    if (session.next < endStep && nextTime < now - 0.005) {
      stop();
      setError('Audio stopped because the browser delayed playback. Start again to keep the beat in sync.');
      return;
    }
    try {
      while (session.next < endStep && downbeat + session.next * sixteenth < now + 0.15) {
        const time = downbeat + session.next * sixteenth;
        if (session.next < 0) {
          if (session.next % 4 === 0) audio.count(time, session.next === -BAR_STEPS);
        } else {
          const index = (session.firstStep + session.next) % playingPlan.frames.length;
          const frame = playingPlan.frames[index];
          const bar = playingPlan.bars[frame.bar];
          if (!bar) throw new Error('This practice plan has an invalid bar.');
          audio.frame(frame, bar.chord, index % BAR_STEPS, time, sixteenth, session.groove);
        }
        session.next++;
      }
      syncPosition(session, now);
    } catch (cause) {
      stop();
      setError(cause instanceof Error ? cause.message : 'Audio playback failed.');
    }
  }, [stop, syncPosition]);

  const startAt = useCallback(async (bar: number) => {
    if (statusRef.current !== 'idle') return false;
    closePreview();
    setError(null);
    setStep(-BAR_STEPS);
    setRounds(0);
    setSeconds(0);
    if (document.hidden) {
      setError('Return to this page before starting audio.');
      return false;
    }
    if (!plan.frames.length || !plan.bars.length || !Number.isFinite(bpm) || bpm <= 0) {
      setError('This practice plan or tempo cannot be played.');
      return false;
    }

    statusRef.current = 'starting';
    setStatus('starting');
    let session: Session | null = null;
    let context: AudioContext | null = null;
    try {
      context = new AudioContext();
      const audio = new ImprovAudio(context, volumeRef.current);
      const firstStep = bar * BAR_STEPS;
      const loopLimit = roundLimit && roundLimit >= 1 ? Math.floor(roundLimit) : Infinity;
      session = {
        audio, exerciseId, plan, groove, sixteenth: 60 / bpm / 4,
        firstStep, completed: 0, spent: 0, loopLimit, countIn: true,
        downbeat: 0, next: -BAR_STEPS, timer: null, started: false,
        endStep: (firstStep ? plan.frames.length - firstStep : 0) + loopLimit * plan.frames.length,
      };
      sessionRef.current = session;
      await resumeAudio(context);
      if (sessionRef.current !== session || !mountedRef.current) return false;
      if (document.hidden) {
        stop();
        setError('Audio stopped because the page was hidden.');
        return false;
      }
      audio.setVolume(volumeRef.current);
      session.downbeat = context.currentTime + 0.08 + BAR_STEPS * session.sixteenth;
      session.started = true;
      statusRef.current = 'playing';
      setStatus('playing');
      const activeSession = session;
      context.onstatechange = () => {
        if (sessionRef.current === activeSession && context?.state !== 'running') {
          stop();
          setError('Audio stopped because the audio device was interrupted.');
        }
      };
      schedule(activeSession);
      if (sessionRef.current === activeSession) {
        activeSession.timer = window.setInterval(() => schedule(activeSession), 25);
      }
      return sessionRef.current === activeSession;
    } catch (cause) {
      if (session && sessionRef.current !== session) return false;
      if (session) stop();
      else {
        if (context) void context.close().catch(() => {});
        statusRef.current = 'idle';
        if (mountedRef.current) setStatus('idle');
      }
      if (mountedRef.current) setError(cause instanceof Error ? cause.message : 'Audio could not start.');
      return false;
    }
  }, [exerciseId, plan, bpm, groove, roundLimit, closePreview, stop, schedule]);

  const start = useCallback(() => startAt(startBar), [startAt, startBar]);

  const restart = useCallback(() => {
    stop();
    setStartSelection(undefined);
    return startAt(0);
  }, [startAt, stop]);

  const seek = useCallback((bar: number) => {
    if (!Number.isInteger(bar) || bar < 0 || bar >= plan.bars.length || document.hidden) return;
    if (statusRef.current === 'idle') {
      closePreview();
      setStartSelection({ plan, bar });
      return;
    }
    const session = sessionRef.current;
    if (!session?.started || session.plan !== plan) return;
    const now = session.audio.context.currentTime;
    const elapsed = timeAt(session, now);
    const completed = roundsAt(session, ticksAt(session, elapsed));
    if (completed >= session.loopLimit) {
      stop();
      return;
    }
    session.audio.cutVoices(now);
    session.completed = completed;
    session.spent += Math.max(0, elapsed);
    session.firstStep = bar * BAR_STEPS;
    session.downbeat = now + SEEK_LEAD;
    session.next = 0;
    session.countIn = false;
    session.endStep = partialLoop(session) + (session.loopLimit - completed) * plan.frames.length;
    schedule(session);
  }, [plan, closePreview, schedule, stop]);

  const preview = useCallback((midi: number) => {
    if (statusRef.current !== 'idle' || document.hidden || !Number.isFinite(midi)) return;
    closePreview();
    setError(null);
    let context: AudioContext;
    try {
      context = new AudioContext();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Audio could not start.');
      return;
    }
    const current: Preview = { context, audio: null, timer: null };
    previewRef.current = current;
    void (async () => {
      try {
        const audio = new ImprovAudio(context, volumeRef.current);
        current.audio = audio;
        await resumeAudio(context);
        if (previewRef.current !== current || !mountedRef.current) return;
        if (document.hidden) {
          closePreview();
          return;
        }
        audio.setVolume(volumeRef.current);
        audio.preview(midi, context.currentTime + 0.01);
        current.timer = window.setTimeout(closePreview, 600);
      } catch (cause) {
        if (previewRef.current !== current) return;
        closePreview();
        if (mountedRef.current) setError(cause instanceof Error ? cause.message : 'Audio could not start.');
      }
    })();
  }, [closePreview]);

  useEffect(() => {
    sessionRef.current?.audio.setVolume(volume);
    previewRef.current?.audio?.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && (sessionRef.current || previewRef.current)) {
        const wasPlaying = sessionRef.current !== null;
        stop();
        if (wasPlaying) setError('Audio stopped because the page was hidden.');
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [stop]);

  useLayoutEffect(() => {
    closePreview();
    const session = sessionRef.current;
    if (!session) return;

    const now = session.audio.context.currentTime;
    const sameExercise = session.exerciseId === exerciseId;
    if (sameExercise && session.started) {
      const elapsed = timeAt(session, now);
      session.completed = roundsAt(session, ticksAt(session, elapsed));
      session.spent += Math.max(0, elapsed);
    } else {
      session.completed = 0;
      session.spent = 0;
    }
    session.exerciseId = exerciseId;
    session.plan = plan;
    session.groove = groove;
    session.sixteenth = 60 / bpm / 4;
    session.firstStep = 0;
    session.loopLimit = roundLimit ? Math.max(session.completed + 1, roundLimit) : Infinity;
    session.endStep = (session.loopLimit - session.completed) * plan.frames.length;
    session.countIn = true;
    session.next = -BAR_STEPS;
    setStartSelection(undefined);
    setStep(-BAR_STEPS);
    setRounds(session.completed);
    setSeconds(Math.floor(session.spent));
    if (session.started) {
      session.audio.cutVoices(now);
      session.downbeat = now + SEEK_LEAD + BAR_STEPS * session.sixteenth;
      schedule(session);
    }
  }, [exerciseId, plan, bpm, groove, roundLimit, closePreview, schedule]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stop();
    };
  }, [stop]);

  const session = sessionRef.current;
  return {
    status, step: status !== 'idle' && session?.plan !== plan ? -BAR_STEPS : step, startBar,
    rounds: session && session.exerciseId !== exerciseId ? 0 : rounds,
    seconds: session && session.exerciseId !== exerciseId ? 0 : seconds,
    error, start, stop, restart, seek, preview,
  };
}
