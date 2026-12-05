import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { User } from '@freeappstore/sdk';
import { PageHeader } from '@freeappstore/sdk/ui';
import { fas, posts, message } from './api';
import SignIn from './SignIn';
import { available, boundingBox, captureLabel, directions, distance, isListing, locate, photoSource, type Listing, type Point } from './listings';

const PickupMap = lazy(() => import('./PickupMap'));

export default function Browse({ mine, user, post }: { mine: boolean; user: User | null; post: () => void }) {
  const [items, setItems] = useState<Listing[]>([]), [total, setTotal] = useState(0), [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [busy, setBusy] = useState('');
  const [photoCleanup, setPhotoCleanup] = useState<string[]>([]);
  const [center, setCenter] = useState<Point | null>(null), [radius, setRadius] = useState(5), [view, setView] = useState<'list' | 'map'>('list');
  const [search, setSearch] = useState(''), [selected, setSelected] = useState(''), [revision, setRevision] = useState(0), [now, setNow] = useState(Date.now());
  const generation = useRef(0);
  const mutation = useRef(false);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(timer); }, []);
  function queryOptions(nextOffset = 0) {
    const bbox = !mine && center ? boundingBox(center, radius) : undefined;
    return { limit: 100, offset: nextOffset, orderBy: 'created_at', order: 'desc' as const, ...(mine && user ? { owner: user.id } : {}), ...(bbox ? { bbox } : {}) };
  }
  useEffect(() => {
    const current = ++generation.current;
    if (mine && !user) { setItems([]); setLoading(false); return; }
    setLoading(true); setError(''); setItems([]); setOffset(0); setTotal(0);
    posts.query<Listing>(queryOptions()).then((result) => { if (generation.current === current) { setItems(result.documents.filter(isListing)); setOffset(result.documents.length); setTotal(result.total); } })
      .catch((e) => { if (generation.current === current) setError(message(e)); })
      .finally(() => { if (generation.current === current) setLoading(false); });
    return () => { generation.current++; };
  }, [mine, user?.id, center, radius, revision]);
  async function more() {
    if (loading) return;
    setError('');
    const current = generation.current; setLoading(true);
    try { const result = await posts.query<Listing>(queryOptions(offset)); if (current === generation.current) { setItems((old) => [...new Map([...old, ...result.documents.filter(isListing)].map((item) => [item.id, item])).values()]); setOffset(offset + result.documents.length); setTotal(result.documents.length ? result.total : offset); } }
    catch (e) { if (current === generation.current) setError(message(e)); }
    finally { if (current === generation.current) setLoading(false); }
  }
  async function useLocation() { setBusy('location'); setError(''); try { setCenter(await locate()); } catch (e) { setError(message(e)); } finally { setBusy(''); } }
  async function remove(item: Listing, gone = false) {
    if (mutation.current) return;
    if (!gone && !window.confirm('Remove this sighting and its photo?')) return;
    mutation.current = true;
    setBusy(item.id); setError('');
    try {
      if (gone) { await posts.update(item.id, { collected: true }); setItems((old) => old.map((x) => x.id === item.id ? { ...x, collected: true } : x)); }
      else { await posts.delete(item.id); setItems((old) => old.filter((x) => x.id !== item.id)); }
      try { await fas.photos.delete(item.photoId); }
      catch {
        setPhotoCleanup((old) => [...new Set([...old, item.photoId])]);
        setError('The sighting was updated, but its photo could not be deleted. Retry photo deletion.');
      }
    } catch (e) { setError(message(e)); } finally { mutation.current = false; setBusy(''); }
  }
  async function retryPhotoCleanup() {
    if (mutation.current) return;
    mutation.current = true; setBusy('photos'); setError('');
    try {
      for (const id of photoCleanup) {
        await fas.photos.delete(id);
        setPhotoCleanup((old) => old.filter((photoId) => photoId !== id));
      }
    } catch { setError('The photo could not be deleted. Try again.'); }
    finally { mutation.current = false; setBusy(''); }
  }
  const visible = items.filter((item) => (mine || available(item, now)) && (!center || mine || distance(center, item) <= radius) && `${item.title} ${item.notes} ${item.locality ?? ''} ${item.woodType ?? ''}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => center ? distance(center, a) - distance(center, b) : (b.capturedAt ?? b._createdAt ?? 0) - (a.capturedAt ?? a._createdAt ?? 0));
  return <><PageHeader title={mine ? 'Your sightings.' : 'Spotted here. Free to take.'} description={mine ? 'No replies or reservations to manage. Sightings expire automatically.' : 'A fresh photo. A time. A place. See what’s been left out nearby.'} />
    {mine && !user ? <SignIn /> : <>
      {!mine && <section className="wood-hero"><div><span className="wood-eyebrow">SNAP IT. SHARE THE SPOT. CARRY ON.</span><h2>See something useful?</h2><p>Take a photo where you are. We record the time and GPS location. Add a note if you like—that’s it.</p></div><button className="wood-primary" onClick={post}>📷 Share a sighting</button></section>}
      <div className="wood-toolbar"><label className="wood-search"><span className="sr-only">Search free stuff</span><input type="search" placeholder="Search free stuff…" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        {!mine && <><button onClick={useLocation} disabled={busy === 'location'}>{busy === 'location' ? 'Finding you…' : center ? '↻ Update location' : '⌖ Near me'}</button>{center && <><label className="sr-only" htmlFor="radius">Search radius</label><select id="radius" value={radius} onChange={(e) => setRadius(Number(e.target.value))}>{[1, 5, 10, 25, 50].map((r) => <option key={r} value={r}>{r} km</option>)}</select><button onClick={() => setCenter(null)}>Anywhere</button></>}<div className="wood-switch" aria-label="View"><button aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button><button aria-pressed={view === 'map'} onClick={() => setView('map')}>Map</button></div></>}
        <button aria-label="Refresh sightings" onClick={() => setRevision((n) => n + 1)} disabled={loading}>↻</button>
      </div>
      {error && <div className="wood-error" role="alert">{error} <button onClick={() => setRevision((n) => n + 1)}>Try again</button></div>}
      {photoCleanup.length > 0 && <button disabled={!!busy} onClick={retryPhotoCleanup}>Retry photo deletion</button>}
      <div className="wood-results"><p>{loading && !items.length ? 'Checking nearby sightings…' : `${visible.length} ${visible.length === 1 ? 'sighting' : 'sightings'}${center && !mine ? ` within ${radius} km` : ''}`}</p><span>No messages. No reservations.</span></div>
      {view === 'map' && !mine && <Suspense fallback={<div className="wood-map-loading">Loading map…</div>}><PickupMap listings={visible} center={center} onSelect={(id) => { setSelected(id); requestAnimationFrame(() => document.getElementById(`post-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })); }} /></Suspense>}
      {loading && !items.length ? <div className="wood-grid" aria-label="Loading sightings">{[1, 2, 3].map((n) => <div className="wood-skeleton" key={n} />)}</div> : !visible.length && !error ? <section className="wood-empty"><div className="wood-log">📦</div><h2>{search ? 'No matching sightings.' : mine ? 'Nothing to manage.' : 'Nothing spotted here yet.'}</h2><p>{search ? 'Try another search.' : center ? 'Try a wider radius, or share something you spot nearby.' : 'Spot something free, take a photo, and carry on with your day.'}</p><button className="wood-primary" onClick={post}>Share a sighting</button></section> : null}
      <div className="wood-grid">{visible.map((item) => <article id={`post-${item.id}`} className={`wood-card ${selected === item.id ? 'wood-selected' : ''}`} key={item.id}>
        <div className="wood-photo">{item.expiresAt > now && !item.collected ? <img src={photoSource(item.photoId)} alt={item.notes || 'Free items spotted at this location'} loading="lazy" onError={(e) => { e.currentTarget.hidden = true; }} /> : null}<span className="wood-photo-placeholder" aria-hidden="true">📦</span><span className="wood-badge">{item.collected ? 'Gone' : item.expiresAt <= now ? 'Expired' : 'FREE'}</span></div>
        <div className="wood-card-body"><p className="wood-locality">⌖ {center ? `${distance(center, item).toFixed(1)} km away` : item.locality || 'GPS location recorded'}</p><h2>{item.title}</h2>
          <p className="sighting-timestamp"><time dateTime={new Date(item.capturedAt ?? item._createdAt ?? now).toISOString()}>{captureLabel(item)}</time>{item.capturedAt && item.accuracy !== undefined ? <span>GPS accuracy ±{Math.max(1, Math.round(item.accuracy))} m</span> : null}</p>
          {item.notes && <p className="wood-notes">{item.notes}</p>}
          <div className="wood-card-footer"><span>{item._createdAt && item.capturedAt ? `Posted ${new Date(item._createdAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}` : 'Availability may have changed'}</span><a className="wood-link" href={directions(item)} target="_blank" rel="noopener noreferrer">Go to the spot ↗</a></div>
          {mine && <div className="wood-actions">{!item.collected && <button disabled={!!busy} onClick={() => remove(item, true)}>It’s gone</button>}<button disabled={!!busy} onClick={() => remove(item)}>Remove</button></div>}
        </div>
      </article>)}</div>
      {offset < total && <div className="wood-load-more"><button disabled={loading} onClick={more}>{loading ? 'Loading…' : 'Load more sightings'}</button></div>}
      <p className="wood-footnote">Sightings show what was there when photographed. Items may already be gone. New sightings expire after 48 hours. <a href="https://classifieds.proappstore.online">Selling something? Classifieds ↗</a></p>
    </>}
  </>;
}
