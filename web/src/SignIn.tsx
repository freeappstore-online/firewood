import { fas } from './api';

export default function SignIn() {
  return <section className="wood-panel signin"><h2>Sign in once. Share a spot.</h2><p>Your name and contact details won’t appear on sightings. There’s no inbox to manage.</p><div className="wood-actions"><button className="wood-primary" onClick={() => fas.auth.signIn('google')}>Continue with Google</button><button onClick={() => fas.auth.signIn('github')}>Continue with GitHub</button></div></section>;
}
