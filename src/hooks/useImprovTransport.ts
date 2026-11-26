import { useCallback, useEffect, useRef, useState } from 'react';
import { ImprovAudio } from '../lib/improvAudio';
import type { ImprovGroove, ImprovPlan } from '../types/improv';

type TransportStatus = 'idle' | 'starting' | 'playing';

interface Session {
  audio: ImprovAudio;
  plan: ImprovPlan;
  groove: ImprovGroove;
  sixteenth: number;
  downbeat: number;
  next: number;
  timer: number | null;
  started: boolean;
}

interface Preview {
  context: AudioContext;
  audio: ImprovAudio | null;
  timer: number | null;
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

export function useImprovTransport(plan: ImprovPlan, bpm: number, groove: ImprovGroove, volume: number) {
  const [status, setStatus] = useState<TransportStatus>('idle');
  const [step, setStep] = useState(-16);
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

  const syncPosition = useCallback((session: Session) => {
    if (!session.started || !mountedRef.current) return;
    const elapsed = session.audio.context.currentTime - session.downbeat;
    const absoluteStep = Math.max(-16, Math.floor(elapsed / session.sixteenth));
    if (absoluteStep < 0) {
      setStep(absoluteStep);
      setRounds(0);
      setSeconds(0);
    } else {
      setStep(absoluteStep % session.plan.frames.length);
      setRounds(Math.floor(absoluteStep / session.plan.frames.length));
      setSeconds(Math.floor(elapsed));
    }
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

  const start = useCallback(async () => {
    if (statusRef.current !== 'idle') return false;
    closePreview();
    setError(null);
    setStep(-16);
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
      session = {
        audio, plan, groove, sixteenth: 60 / bpm / 4,
        downbeat: 0, next: -16, timer: null, started: false,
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
      session.downbeat = context.currentTime + 0.08 + 16 * session.sixteenth;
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
      const schedule = () => {
        if (sessionRef.current !== activeSession) return;
        if (document.hidden) {
          stop();
          setError('Audio stopped because the page was hidden.');
          return;
        }
        const now = activeSession.audio.context.currentTime;
        const nextTime = activeSession.downbeat + activeSession.next * activeSession.sixteenth;
        if (nextTime < now - 0.005) {
          stop();
          setError('Audio stopped because the browser delayed playback. Start again to keep the beat in sync.');
          return;
        }
        try {
          while (activeSession.downbeat + activeSession.next * activeSession.sixteenth < now + 0.15) {
            const time = activeSession.downbeat + activeSession.next * activeSession.sixteenth;
            if (activeSession.next < 0) {
              if (activeSession.next % 4 === 0) activeSession.audio.count(time, activeSession.next === -16);
            } else {
              const frame = activeSession.plan.frames[activeSession.next % activeSession.plan.frames.length];
              const bar = activeSession.plan.bars[frame.bar];
              if (!bar) throw new Error('This practice plan has an invalid bar.');
              activeSession.audio.frame(frame, bar.chord, activeSession.next % 16, time, activeSession.sixteenth, activeSession.groove);
            }
            activeSession.next++;
          }
          syncPosition(activeSession);
        } catch (cause) {
          stop();
          setError(cause instanceof Error ? cause.message : 'Audio playback failed.');
        }
      };
      schedule();
      if (sessionRef.current === activeSession) activeSession.timer = window.setInterval(schedule, 25);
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
  }, [plan, bpm, groove, closePreview, stop, syncPosition]);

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

  useEffect(() => {
    stop();
  }, [plan, bpm, groove, stop]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stop();
    };
  }, [stop]);

  return { status, step, rounds, seconds, error, start, stop, preview };
}
