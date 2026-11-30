import React, { useState } from 'react';
import * as Icon from 'lucide-react';
import { apiUrl } from '../config';

export const SESSION_KEY = 'brisk-auth-session';

export function getSessionExpiry(session) {
  const token = session?.token;
  if (!token) return null;
  try {
    const encoded = token.split('.')[1];
    if (!encoded) return null;
    const payload = JSON.parse(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')));
    return Number(payload.exp) > 0 ? Number(payload.exp) * 1000 : null;
  } catch { return null; }
}

export function isSessionExpired(session) {
  const expiresAt = getSessionExpiry(session);
  return Boolean(expiresAt && expiresAt <= Date.now());
}

export function readSession() {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (isSessionExpired(session)) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return session;
  } catch { return null; }
}

export function notifyAuthExpired() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('auth-expired'));
}

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async event => { event.preventDefault(); setLoading(true); setError(''); try { const response = await fetch(apiUrl('/api/auth/login'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) }); const result = await response.json().catch(() => ({})); if (!response.ok) throw new Error(result.error || 'Unable to sign in.'); localStorage.setItem(SESSION_KEY, JSON.stringify(result)); onLogin(result); } catch (err) { setError(err.message); } finally { setLoading(false); } };
  return <main className="login-page"><section className="login-card"><div className="login-brand"><img src="/brisk-systems.png" alt="Brisk Systems" /></div><div className="login-intro"><span className="eyebrow">SECURE PORTAL ACCESS</span><h1>Welcome back</h1><p>Sign in to continue to your Brisk portal.</p></div><form onSubmit={submit}><label>Email address<input type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@brisk.com" autoComplete="username" required /></label><label>Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" autoComplete="current-password" required /></label>{error && <div className="login-error"><Icon.AlertCircle size={15} />{error}</div>}<button className="primary login-button" disabled={loading}>{loading ? 'Signing in…' : <><Icon.LogIn size={16} /> Sign in</>}</button></form><small className="login-note">Your access and portal features are controlled by your assigned role.</small></section></main>;
}
