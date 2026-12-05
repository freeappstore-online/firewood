import { useEffect, useRef, useState, type Dispatch, type SetStateAction, type FormEvent } from 'react';
import type { Photo, User } from '@freeappstore/sdk';
import { useVoiceInput } from '@freeappstore/sdk/hooks';
import { PageHeader } from '@freeappstore/sdk/ui';
import Camera, { type Capture } from './Camera';
import { fas, posts, message } from './api';
import SignIn from './SignIn';
import { SIGHTING_LIFETIME } from './listings';

export interface SightingDraft { capture: Capture | null; notes: string }

export default function Post({ user, draft, setDraft, busy, setBusy, done }: {
  user: User | null; draft: SightingDraft; setDraft: Dispatch<SetStateAction<SightingDraft>>;
  busy: boolean; setBusy: (busy: boolean) => void; done: () => void;
}) {
  const { capture, notes } = draft;
  const setCapture = (capture: Capture | null) => setDraft((old) => ({ ...old, capture }));
  const [preview, setPreview] = useState(''), [error, setError] = useState('');
  const submitting = useRef(false);
  const voice = useVoiceInput((text) => setDraft((old) => ({ ...old, notes: `${old.notes}${old.notes ? ' ' : ''}${text}`.slice(0, 500) })));
  useEffect(() => { if (!capture) { setPreview(''); return; } const url = URL.createObjectURL(capture.photo); setPreview(url); return () => URL.revokeObjectURL(url); }, [capture]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user || !capture || busy || submitting.current) return;
    if (voice.isListening) { voice.stop(); setError('Finish dictating your note, then post.'); return; }
    if (Date.now() - capture.capturedAt > 10 * 60_000) { setError('Take a fresh photo before posting this sighting.'); return; }
    submitting.current = true; setBusy(true); setError(''); let photo: Photo | undefined;
    try {
      photo = await fas.photos.upload(capture.photo, { visibility: 'public' });
      await posts.create({ kind: 'sighting', title: notes.trim().split('\n')[0]?.slice(0, 80) || 'Free stuff spotted', notes: notes.trim(),
        lat: capture.location.lat, lon: capture.location.lon, accuracy: capture.location.accuracy,
        capturedAt: capture.capturedAt, locationRecordedAt: capture.location.measuredAt,
        photoId: photo.id, expiresAt: Math.min(capture.capturedAt + SIGHTING_LIFETIME, photo.expiresAt), collected: false });
      done();
    } catch (e) { if (photo) await fas.photos.delete(photo.id).catch(() => {}); setError(message(e)); }
    finally { submitting.current = false; setBusy(false); }
  }
  return <><PageHeader title="Snap it. Share the spot. Carry on." description="No contact details. No replies. Just a fresh sighting." />
    {!user ? <SignIn /> : <form className="wood-form" onSubmit={submit}><fieldset disabled={busy}><legend>What’s here right now?</legend>
      {!capture ? <Camera onCapture={setCapture} /> : <><img className="sighting-preview" src={preview} alt="Your freshly captured sighting" /><div className="sighting-capture-meta"><p>Photo taken {new Date(capture.capturedAt).toLocaleString()}</p><p>GPS recorded · accuracy ±{Math.max(1, Math.round(capture.location.accuracy))} m</p></div><button type="button" onClick={() => setCapture(null)}>Retake photo</button></>}
      <label>Optional note<textarea value={notes} maxLength={500} rows={3} placeholder="E.g. Two chairs by the gate. One has a loose leg." onChange={(e) => { const notes = e.target.value; setDraft((old) => ({ ...old, notes })); }} /></label>
      {voice.isSupported && <button type="button" aria-pressed={voice.isListening} onClick={voice.toggle}>{voice.isListening ? 'Stop dictating' : '🎙 Dictate a note'}</button>}
      {voice.isListening && <p role="status">{voice.transcript || 'Listening…'}</p>}
      <p className="wood-help">The photo, capture time, GPS pin and optional note are public. No profile or contact details are shown. Only share items clearly offered for free.</p>
    </fieldset>{error && <p className="wood-error" role="alert">{error}</p>}<button className="wood-primary wood-submit" disabled={!capture || busy} type="submit">{busy ? 'Sharing the spot…' : 'Post sighting'}</button></form>}
  </>;
}
