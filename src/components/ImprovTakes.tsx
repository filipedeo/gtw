import { useCallback, useEffect, useRef, useState } from 'react';

type Slot = 'before' | 'after';
type Takes = Partial<Record<Slot, Blob>>;
type StoredTake = { slot: Slot; blob: Blob };
type Phase = 'idle' | 'permission' | 'ready' | 'recording' | 'saving';

interface Props {
  signature: string;
  description: string;
  playing: boolean;
  startBacking: () => Promise<boolean>;
  stopBacking: () => void;
  onRecordingChange: (active: boolean) => void;
}

const slots: readonly Slot[] = ['before', 'after'];
const labels = { before: 'Before', after: 'After' };
const MAX_CAPTURE_MS = 120_000;
const READY_TIMEOUT_MS = 30_000;

async function takeStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('gtw-improv-takes', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('pairs');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction('pairs', mode);
      const request = work(transaction.objectStore('pairs'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

function TakePlayer({ blob, slot }: { blob: Blob; slot: Slot }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const nextUrl = URL.createObjectURL(blob);
    setUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [blob]);
  const extension = blob.type.startsWith('audio/mp4') ? 'm4a' : blob.type.startsWith('audio/ogg') ? 'ogg' : 'webm';
  if (!url) return null;
  return (
    <>
      <audio controls preload="metadata" src={url} aria-label={`${labels[slot]} take`} className="w-full max-w-sm" />
      <a className="text-accent underline underline-offset-4" href={url} download={`gtw-improv-${slot}.${extension}`}>
        Download {slot} take
      </a>
    </>
  );
}

export default function ImprovTakes({ signature, description, playing, startBacking, stopBacking, onRecordingChange }: Props) {
  const [saved, setSaved] = useState<{ signature: string; takes: Takes }>();
  const [phase, setPhase] = useState<Phase>('idle');
  const [expanded, setExpanded] = useState(false);
  const [slot, setSlot] = useState<Slot>('before');
  const [message, setMessage] = useState('');
  const [storageMessage, setStorageMessage] = useState('');
  const generation = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const capTimer = useRef<number>(undefined);
  const sawBacking = useRef(false);
  const actionRef = useRef<HTMLButtonElement>(null);
  const prepareButtons = useRef<Partial<Record<Slot, HTMLButtonElement | null>>>({});
  const focusTakeAction = useRef(false);
  const takes = saved?.signature === signature ? saved.takes : {};

  useEffect(() => {
    if (!focusTakeAction.current) return;
    (phase === 'idle' ? prepareButtons.current[slot] : actionRef.current)?.focus({ preventScroll: true });
    if (phase === 'idle') focusTakeAction.current = false;
  }, [phase, slot]);

  const releaseMic = useCallback(() => {
    window.clearTimeout(capTimer.current);
    capTimer.current = undefined;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    let current = true;
    setStorageMessage('');
    takeStore('readonly', store => store.getAll(IDBKeyRange.bound([signature, 'after'], [signature, 'before'])))
      .then((records: StoredTake[]) => {
        if (current) setSaved({
          signature, takes: Object.fromEntries(records.map(({ slot, blob }) => [slot, blob])),
        });
      }).catch(() => {
        if (current) {
          setSaved({ signature, takes: {} });
          setStorageMessage('This browser cannot access saved takes. Download captures before you leave.');
        }
      });
    return () => { current = false; };
  }, [signature]);

  useEffect(() => () => {
    generation.current += 1;
    const recorder = recorderRef.current;
    if (recorder) {
      recorder.onstop = null;
      recorder.onerror = null;
      if (recorder.state !== 'inactive') recorder.stop();
    }
    releaseMic();
  }, [releaseMic]);

  const finish = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;
    setPhase('saving');
    recorder.stop();
    stopBacking();
  }, [stopBacking]);

  useEffect(() => {
    if (phase !== 'recording') return;
    if (playing) sawBacking.current = true;
    else if (sawBacking.current) finish();
  }, [phase, playing, finish]);

  const idle = useCallback(() => {
    releaseMic();
    recorderRef.current = null;
    setPhase('idle');
    onRecordingChange(false);
  }, [releaseMic, onRecordingChange]);

  useEffect(() => {
    if (phase !== 'ready') return;
    const expire = () => {
      generation.current += 1;
      idle();
      setMessage('The microphone is off. Prepare the take again when ready.');
    };
    const onVisibilityChange = () => { if (document.hidden) expire(); };
    const timer = window.setTimeout(expire, READY_TIMEOUT_MS);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [phase, idle]);

  const prepare = async (nextSlot: Slot) => {
    const run = ++generation.current;
    focusTakeAction.current = true;
    setSlot(nextSlot);
    setMessage('');
    setPhase('permission');
    onRecordingChange(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      if (run !== generation.current || document.hidden) {
        stream.getTracks().forEach(track => track.stop());
        if (run === generation.current) {
          idle();
          setMessage('Return to this page before preparing a take.');
        }
        return;
      }
      streamRef.current = stream;
      setPhase('ready');
    } catch {
      if (run === generation.current) {
        idle();
        setMessage('Microphone access failed. Check your browser permissions or input device.');
      }
    }
  };

  const start = async () => {
    if (!streamRef.current || recorderRef.current || playing) return;
    const run = generation.current;
    try {
      const recorder = new MediaRecorder(streamRef.current);
      const chunks: Blob[] = [];
      recorderRef.current = recorder;
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => {
        if (run !== generation.current) return;
        generation.current += 1;
        recorder.onstop = null;
        stopBacking();
        idle();
        setMessage('The browser could not record this take.');
      };
      recorder.onstop = async () => {
        if (run !== generation.current) return;
        releaseMic();
        if (chunks.length) {
          const blob = new Blob(chunks, { type: recorder.mimeType || chunks[0].type });
          const next = { ...takes, [slot]: blob };
          setSaved({ signature, takes: next });
          try {
            await takeStore('readwrite', store => store.put({ slot, blob }, [signature, slot]));
            if (run === generation.current) setMessage(`${labels[slot]} take saved on this device.`);
          } catch {
            if (run === generation.current) setMessage('This take is ready to download, but the browser did not save it.');
          }
        } else {
          setMessage('The take is empty. Record for a few seconds before you stop.');
        }
        if (run === generation.current) idle();
      };
      recorder.start();
      sawBacking.current = false;
      setPhase('recording');
      capTimer.current = window.setTimeout(finish, MAX_CAPTURE_MS);
      if (!await startBacking()) throw new Error('Backing did not start');
    } catch {
      if (run !== generation.current) return;
      const recorder = recorderRef.current;
      if (recorder?.state === 'recording') {
        recorder.onstop = null;
        recorder.stop();
      }
      stopBacking();
      idle();
      setMessage('The take could not start. Check the microphone and backing controls.');
    }
  };

  const deleteTake = async (kind: Slot, button: HTMLButtonElement) => {
    if (!window.confirm(`Delete the ${kind} take from this browser? This cannot be undone.`)) return;
    try {
      await takeStore('readwrite', store => store.delete([signature, kind]));
      if (document.activeElement === button) {
        prepareButtons.current[kind]?.focus({ preventScroll: true });
      }
      setSaved(current => {
        if (current?.signature !== signature) return current;
        const next = { ...current.takes };
        delete next[kind];
        return { signature, takes: next };
      });
      setMessage(`${labels[kind]} take deleted.`);
    } catch {
      setMessage('This browser could not delete the take.');
    }
  };

  const supported = typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  return (
    <details
      className="rounded-card border border-line bg-surface p-4"
      open={phase !== 'idle' || expanded}
      onToggle={event => { if (phase === 'idle') setExpanded(event.currentTarget.open); }}
    >
      <summary
        className="cursor-pointer font-semibold text-fg-strong"
        onClick={event => { if (phase !== 'idle') event.preventDefault(); }}
      >
        Compare two takes
      </summary>
      <div className="mt-3 space-y-3 text-sm text-fg-muted">
        <p>Record up to two minutes of guitar over the same backing. Use headphones to keep the backing out of the mic.</p>
        <p>Prepare a take to open the microphone. No audio saves until you start the take.</p>
        <p>{description} · Your takes stay in this browser.</p>
        {storageMessage && <p>{storageMessage}</p>}
        {message && <p role="status">{message}</p>}
        {!supported && <p>Microphone recording needs a supported browser and a secure connection.</p>}
        {(phase === 'permission' || phase === 'ready') && (
          <div className="flex flex-wrap gap-2">
            {phase === 'ready' ? (
              <button ref={actionRef} type="button" className="btn-primary" onClick={() => void start()} disabled={playing}>
                Start {slot} take and backing
              </button>
            ) : <span role="status">Waiting for microphone permission…</span>}
            <button ref={phase === 'permission' ? actionRef : undefined} type="button" className="btn-secondary" onClick={() => { generation.current += 1; idle(); }}>
              Cancel
            </button>
          </div>
        )}
        {phase === 'recording' && <button ref={actionRef} type="button" className="btn-primary" onClick={finish}>Stop and save take</button>}
        {phase === 'saving' && <p role="status">Saving take…</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          {slots.map(kind => {
            const take = takes[kind];
            return (
              <div key={kind} className="min-w-0 space-y-2 rounded-control bg-surface-sunken p-3">
                <h3 className="font-semibold text-fg-strong">{labels[kind]}</h3>
                {take && <TakePlayer blob={take} slot={kind} />}
                {supported && phase === 'idle' && (
                  <button ref={element => { prepareButtons.current[kind] = element; }} type="button" className="btn-secondary block" disabled={playing || saved?.signature !== signature} onClick={() => void prepare(kind)}>
                    {take ? 'Replace' : 'Prepare'} {kind} take
                  </button>
                )}
                {take && phase === 'idle' && (
                  <button type="button" className="btn-secondary block" disabled={playing} onClick={event => void deleteTake(kind, event.currentTarget)}>
                    Delete {kind} take
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </details>
  );
}
