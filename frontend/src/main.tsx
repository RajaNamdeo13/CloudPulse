import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Landing from './Landing';
import Dashboard from './Dashboard';
import { Clouds, Logo } from './Sky';
import './styles.css';
import type { Act, DashboardData } from './types';

async function api(path: string, method = 'GET', body?: object): Promise<any> {
  const res = await fetch(`/api/${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(Error(data?.error?.message || 'Cannot reach the server'), { status: res.status });
  return data;
}

function Auth({ done, back, initial }: { done: () => void; back: () => void; initial: boolean }) {
  const [register, setRegister] = useState(initial);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const field = (key: 'name' | 'email' | 'password', type: string, hint: string) => <input type={type} placeholder={hint} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} />;
  const submit = async (e: React.FormEvent) => { e.preventDefault(); try { await api(`auth/${register ? 'register' : 'login'}`, 'POST', register ? form : { email: form.email, password: form.password }); done(); } catch (err) { setError((err as Error).message); } };
  return <main className="auth night"><button className="back-link" onClick={back}>← Back</button><Clouds /><div className="auth-card"><Logo /><h1>{register ? 'Create your account' : 'Welcome back'}</h1>
    <form onSubmit={submit}>{register && field('name', 'text', 'Full name')}{field('email', 'email', 'Email')}{field('password', 'password', 'Password (8+ characters)')}{error && <div className="error">{error}</div>}<button className="primary wide">{register ? 'Create account' : 'Sign in'}</button></form>
    <button className="link" onClick={() => setRegister(!register)}>{register ? 'Already have an account? Sign in' : 'Create an account'}</button></div><Clouds /></main>;
}

function App() {
  const [start, setStart] = useState(true);
  const [data, setData] = useState<DashboardData | null>(null), [view, setView] = useState('loading'), [error, setError] = useState('');
  const load = async () => {
    try { setData(await api('dashboard')); setView('app'); setError(''); }
    catch (err) { const e = err as Error & { status?: number }; if (e.status === 401) setView(v => v === 'auth' ? v : 'landing'); else setError(e.message); }
  };
  useEffect(() => { load(); const timer = setInterval(load, 5000); return () => clearInterval(timer); }, []);
  const act: Act = async (...args) => { try { await api(...args); await load(); return true; } catch (e) { setError((e as Error).message); return false; } };
  if (view === 'landing') return <Landing start={register => { setStart(register); setView('auth'); }} />;
  if (view === 'auth') return <Auth initial={start} done={load} back={() => setView('landing')} />;
  return data ? <Dashboard data={data} act={act} error={error} /> : <div className="loading">{error || 'Loading…'}</div>;
}
createRoot(document.getElementById('root')!).render(<App />);