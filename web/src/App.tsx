import { useEffect, useRef, useState } from 'react';
import type { User } from '@freeappstore/sdk';
import { type NavItem, Shell } from '@freeappstore/sdk/ui';
import { fas } from './api';
import Browse from './Browse';
import Post, { type SightingDraft } from './Post';
import About from './About';
import { pwa } from './pwa';

const NAV: NavItem[] = [
  { label: 'Find free stuff', href: '/', title: 'Free Stuff — spotted nearby' },
  { label: 'Spot something', href: '/post', title: 'Share a free-stuff sighting' },
  { label: 'My sightings', href: '/mine', title: 'My free-stuff sightings' },
  { label: 'About', href: '/about', title: 'About Free Stuff' },
];
export default function App() {
  const [path, setPath] = useState(window.location.pathname), [user, setUser] = useState<User | null>(fas.auth.user);
  // Shell replaces the page with Profile. Own the draft above that boundary.
  const [draft, setDraft] = useState<SightingDraft>({ capture: null, notes: '' });
  const [posting, setPosting] = useState(false);
  const draftBusy = useRef(false);
  draftBusy.current = posting || !!draft.capture || !!draft.notes;
  useEffect(() => pwa.addBusyGuard(() => draftBusy.current), []);
  useEffect(() => { setDraft({ capture: null, notes: '' }); }, [user?.id]);
  useEffect(() => {
    const unsubscribe = fas.auth.onChange(setUser), sync = () => setPath(window.location.pathname);
    window.addEventListener('popstate', sync);
    return () => { unsubscribe(); window.removeEventListener('popstate', sync); };
  }, []);
  function navigate(href: string) { window.history.pushState(null, '', href); setPath(window.location.pathname); }
  function posted() {
    setDraft({ capture: null, notes: '' });
    if (window.location.pathname === '/post') navigate('/mine');
  }
  return <Shell app={fas} appName="Free Stuff" nav={NAV} onNavigate={navigate}><div className="wood-app">
    {path === '/about' ? <About /> : path === '/post' ? <Post user={user} draft={draft} setDraft={setDraft} busy={posting} setBusy={setPosting} done={posted} /> : <Browse key={path} mine={path === '/mine'} user={user} post={() => navigate('/post')} />}
  </div></Shell>;
}
