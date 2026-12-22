'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  DURATIONS,
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_PROMPT_LENGTH,
  MODELS,
  RATIOS,
  estimateCredits,
  type ModelId,
} from '@/lib/video-options';

type State =
  | { step: 'idle' }
  | { step: 'uploading' }
  | { step: 'working' }
  | { step: 'done'; url: string }
  | { step: 'error'; message: string; canResume?: boolean };

const PASSWORD_KEY = 'studio-password';

async function readJson(response: Response) {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? 'Something went wrong. Try again.');
  return body;
}

type Props = {
  slug: string;
  name: string;
  initialPrompt: string;
  videos: { id: string; url: string; savedOn: string }[];
};

export function VideoStudio(props: Props) {
  const router = useRouter();
  const taskKey = `video-task:${props.slug}`;
  const [state, setState] = useState<State>({ step: 'idle' });
  const [preview, setPreview] = useState<string>();
  const [password, setPassword] = useState('');
  const [model, setModel] = useState<ModelId>('gen4_turbo');
  const [duration, setDuration] = useState<number>(DURATIONS[0]);
  const waiting = useRef<AbortController>(undefined);

  // Follow a video that has already been started. This never starts a new one.
  const follow = useCallback(
    async (id: string, studioPassword: string) => {
      waiting.current?.abort();
      const controller = new AbortController();
      waiting.current = controller;
      setState({ step: 'working' });
      try {
        for (;;) {
          const result = await readJson(
            await fetch(`/api/videos/${id}?tour=${props.slug}`, {
              headers: { 'x-studio-password': encodeURIComponent(studioPassword) },
              signal: controller.signal,
            }),
          );
          if (controller.signal.aborted) return;
          if (result.status === 'done') {
            localStorage.removeItem(taskKey);
            setState({ step: 'done', url: result.url });
            return router.refresh();
          }
          if (result.status === 'failed') {
            localStorage.removeItem(taskKey);
            return setState({ step: 'error', message: result.error });
          }
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        setState({ step: 'error', message: (error as Error).message, canResume: true });
      }
    },
    [taskKey, props.slug, router],
  );

  // After a reload, pick up a video that was still being made for this tour.
  useEffect(() => {
    const savedPassword = sessionStorage.getItem(PASSWORD_KEY) ?? '';
    const id = localStorage.getItem(taskKey);
    setPassword(savedPassword);
    if (id) void follow(id, savedPassword);
    return () => waiting.current?.abort();
  }, [follow, taskKey]);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const photo = form.get('photo') as File;
    if (photo.size > MAX_IMAGE_BYTES) {
      return setState({
        step: 'error',
        message: `The photo must be under ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`,
      });
    }
    setState({ step: 'uploading' });
    try {
      const { id } = await readJson(
        await fetch('/api/videos', {
          method: 'POST',
          headers: { 'x-studio-password': encodeURIComponent(password) },
          body: form,
        }),
      );
      localStorage.setItem(taskKey, id);
      sessionStorage.setItem(PASSWORD_KEY, password);
      await follow(id, password);
    } catch (error) {
      setState({ step: 'error', message: (error as Error).message });
    }
  }

  function resume() {
    const id = localStorage.getItem(taskKey);
    if (id) void follow(id, password);
  }

  async function remove(id: string, url: string) {
    if (!confirm('Remove this video from the page and delete it? This cannot be undone.')) return;
    try {
      await readJson(
        await fetch(`/api/videos/${id}?tour=${props.slug}`, {
          method: 'DELETE',
          headers: { 'x-studio-password': encodeURIComponent(password) },
        }),
      );
      setState((now) => (now.step === 'done' && now.url === url ? { step: 'idle' } : now));
      router.refresh();
    } catch (error) {
      alert((error as Error).message);
    }
  }

  const busy = state.step === 'uploading' || state.step === 'working';

  return (
    <section className="studio" aria-labelledby="studio-title">
      <form onSubmit={submit}>
        <h2 id="studio-title">Make a video</h2>
        <label>
          Destination photo
          <input
            type="file"
            name="photo"
            accept={IMAGE_TYPES.join(',')}
            required
            onChange={(event) => {
              const file = event.target.files?.[0];
              setPreview(file && URL.createObjectURL(file));
            }}
          />
        </label>
        <label>
          What should move?
          <textarea
            name="prompt"
            rows={4}
            required
            maxLength={MAX_PROMPT_LENGTH}
            defaultValue={props.initialPrompt}
          />
        </label>
        <div className="options">
          <label>
            Quality
            <select
              name="model"
              value={model}
              onChange={(event) => setModel(event.target.value as ModelId)}
            >
              {Object.entries(MODELS).map(([id, { label }]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Shape
            <select name="ratio">
              {Object.entries(RATIOS).map(([ratio, label]) => (
                <option key={ratio} value={ratio}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Length
            <select
              name="duration"
              value={duration}
              onChange={(event) => setDuration(Number(event.target.value))}
            >
              {DURATIONS.map((seconds) => (
                <option key={seconds} value={seconds}>
                  {seconds} seconds
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="hint">
          Runway crops the photo from the centre to fit the shape you pick. Neither side of the photo
          can be more than twice as long as the other.
        </p>
        <label>
          Studio password
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <button type="submit" disabled={busy}>
          {busy ? 'Making video…' : `Make video (${estimateCredits(model, duration)} credits)`}
        </button>
      </form>

      <div className="result" aria-live="polite">
        {state.step === 'done' ? (
          <>
            <video src={state.url} controls autoPlay muted loop playsInline />
            <p>
              Saved, and now showing on this page.{' '}
              <a href={state.url} download={`${props.slug}.mp4`}>
                Download
              </a>
            </p>
          </>
        ) : (
          <>
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt={`Your photo for ${props.name}`} />
            ) : (
              <p className="placeholder">Your photo and finished video will appear here.</p>
            )}
            {state.step === 'uploading' && <p>Uploading your photo…</p>}
            {state.step === 'working' && (
              <p>Runway is making your video. You can reload this page without losing it.</p>
            )}
            {state.step === 'error' && (
              <p className="error" role="alert">
                {state.message}{' '}
                {state.canResume && (
                  <button type="button" onClick={resume}>
                    Check again
                  </button>
                )}
              </p>
            )}
          </>
        )}
        {props.videos.length > 0 && (
          <>
            <h3>Videos on this page</h3>
            <ul className="saved">
              {props.videos.map(({ id, url, savedOn }, index) => (
                <li key={id}>
                  <a href={url} target="_blank">
                    Video {index + 1}
                  </a>
                  <span>{savedOn}</span>
                  <button
                    type="button"
                    className="quiet"
                    aria-label={`Remove video ${index + 1}`}
                    onClick={() => void remove(id, url)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
