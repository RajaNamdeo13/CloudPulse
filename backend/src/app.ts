import express, { type Request, type Response, type NextFunction } from 'express';
import type pg from 'pg';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { probe } from './check.ts';
import { sendEmail, sendTelegram } from './alerts.ts';
import { postmortem, statusPage, type Incident } from './pages.ts';

declare global { namespace Express { interface Request { user: { id: number; name: string } } } }

const hash = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
const cookie = (req: Request) => /(?:^|; )cp=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
const account = z.object({ email: z.string().trim().toLowerCase().pipe(z.email()), password: z.string().min(8).max(72), name: z.string().trim().min(2).max(60).optional() });
const serviceInput = z.object({ name: z.string().trim().min(2).max(60), url: z.url({ protocol: /^https?$/ }).max(500), interval_s: z.number().int().min(5).max(3600).default(15) });

export function createApp(db: pg.Pool) {
  const app = express();
  if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }), express.json({ limit: '20kb' }));
  const q = async <T extends object = any>(sql: string, args?: unknown[]) => (await db.query<T>(sql, args)).rows;
  const fail = (res: Response, code: number, message: string) => res.status(code).json({ error: { message } });

  app.get('/health', async (_req, res) => { await q('SELECT 1'); res.json({ status: 'ok' }); });

  async function signIn(req: Request, res: Response, user: { id: number; name: string }) {
    const token = crypto.randomBytes(32).toString('hex');
    await q(`INSERT INTO sessions VALUES($1,$2,now()+interval '7 days')`, [hash(token), user.id]);
    res.cookie('cp', token, { httpOnly: true, sameSite: 'strict', secure: req.secure, maxAge: 7 * 864e5 }).json({ name: user.name });
  }
  app.use('/api/auth', rateLimit({ windowMs: 60_000, limit: 30 }));
  app.post('/api/auth/:mode', async (req, res, next) => {
    const { mode } = req.params;
    if (mode !== 'register' && mode !== 'login') return next();
    const p = account.safeParse(req.body);
    if (!p.success || (mode === 'register' && !p.data.name)) return fail(res, 400, 'Enter a name, a valid email and a password of 8+ characters');
    const { email, password, name } = p.data;
    if (mode === 'register') {
      const [user] = await q('INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING *', [name, email, await bcrypt.hash(password, 12)]);
      return user ? signIn(req, res, user) : fail(res, 409, 'Email already registered');
    }
    const [user] = await q('SELECT * FROM users WHERE email=$1', [email]);
    return user && await bcrypt.compare(password, user.password_hash) ? signIn(req, res, user) : fail(res, 401, 'Email or password is incorrect');
  });

  app.use('/api', async (req, res, next) => {
    const [user] = await q('SELECT u.id, u.name FROM sessions s JOIN users u ON u.id=s.user_id WHERE token_hash=$1 AND expires_at>now()', [hash(cookie(req) || '')]);
    if (!user) return fail(res, 401, 'Sign in required');
    req.user = user; next();
  });
  app.post('/api/auth/logout', async (req, res) => { await q('DELETE FROM sessions WHERE token_hash=$1', [hash(cookie(req) || '')]); res.clearCookie('cp').sendStatus(204); });

  app.get('/api/dashboard', async (req, res) => {
    const id = [req.user.id];
    const services = await q(`SELECT s.id, s.name, s.url, s.status, s.checked_at, s.paused, c.* FROM services s LEFT JOIN LATERAL (
      SELECT round(100.0*count(*) FILTER (WHERE ok)/NULLIF(count(*),0),2)::float AS uptime, round(percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms))::int AS p95,
      (array_agg(latency_ms ORDER BY at DESC))[1:40] AS latencies FROM checks WHERE service_id=s.id AND at>now()-interval '24 hours') c ON true WHERE s.user_id=$1 ORDER BY s.id`, id);
    const incidents = await q(`SELECT i.*, s.name AS service, (SELECT json_agg(t ORDER BY t.id) FROM steps t WHERE incident_id=i.id) AS steps
      FROM incidents i JOIN services s ON s.id=i.service_id WHERE s.user_id=$1 ORDER BY i.started_at DESC LIMIT 20`, id);
    const [u] = await q('SELECT webhook, alert_email AS email, telegram_chat AS telegram, status_slug AS slug FROM users WHERE id=$1', id);
    res.json({ user: req.user.name, ...u, services, incidents });
  });
  app.post('/api/services', async (req, res) => {
    const p = serviceInput.safeParse(req.body);
    if (!p.success) return fail(res, 400, 'Enter a name and a full http(s) URL');
    const [{ n }] = await q('SELECT count(*)::int AS n FROM services WHERE user_id=$1', [req.user.id]);
    if (n >= 10) return fail(res, 400, 'Limit of 10 services reached');
    const [row] = await q('INSERT INTO services(user_id,name,url,interval_s) VALUES($1,$2,$3,$4) RETURNING *', [req.user.id, p.data.name, p.data.url, p.data.interval_s]);
    res.status(201).json(row);
  });
  app.delete('/api/services/:id', async (req, res) => {
    const rows = await q('DELETE FROM services WHERE id=$1 AND user_id=$2 RETURNING id', [Number(req.params.id) | 0, req.user.id]);
    rows.length ? res.sendStatus(204) : fail(res, 404, 'Not found');
  });
  app.patch('/api/services/:id', async (req, res) => {
    const paused = req.body?.paused === true;
    const rows = await q(`UPDATE services SET paused=$3, status=CASE WHEN $3 THEN 'PAUSED' ELSE 'UNKNOWN' END, good=0, bad=0, checked_at=NULL WHERE id=$1 AND user_id=$2 RETURNING id`, [Number(req.params.id) | 0, req.user.id, paused]);
    rows.length ? res.sendStatus(204) : fail(res, 404, 'Not found');
  });
  app.put('/api/webhook', rateLimit({ windowMs: 60_000, limit: 10 }), async (req, res) => {
    const p = z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(500)]).safeParse(req.body?.url);
    if (!p.success) return fail(res, 400, 'Enter a full webhook URL, or leave it empty');
    if (p.data) {
      const test = await probe(p.data, { body: JSON.stringify({ text: 'CloudPulse alerts are on', content: 'CloudPulse alerts are on' }) });
      if (!test.ok) return fail(res, 400, `Test message failed: ${test.error}`);
    }
    await q('UPDATE users SET webhook=$2 WHERE id=$1', [req.user.id, p.data || null]);
    res.sendStatus(204);
  });
  app.put('/api/alerts', rateLimit({ windowMs: 60_000, limit: 10 }), async (req, res) => {
    const p = z.object({ email: z.union([z.literal(''), z.email()]), telegram: z.union([z.literal(''), z.string().regex(/^-?\d{5,20}$/)]) }).safeParse(req.body);
    if (!p.success) return fail(res, 400, 'Enter a valid email and a numeric Telegram chat ID, or leave them empty');
    try {
      if (p.data.email) await sendEmail(p.data.email, 'CloudPulse alerts are on', 'You will get an email when a service fails or recovers.');
      if (p.data.telegram) await sendTelegram(p.data.telegram, 'CloudPulse alerts are on');
    } catch (e) { return fail(res, 400, `Test message failed: ${(e as Error).message}`); }
    await q('UPDATE users SET alert_email=$2, telegram_chat=$3 WHERE id=$1', [req.user.id, p.data.email || null, p.data.telegram || null]);
    res.sendStatus(204);
  });
  app.put('/api/status-page', async (req, res) => {
    await q('UPDATE users SET status_slug=CASE WHEN $2 THEN COALESCE(status_slug, $3) END WHERE id=$1', [req.user.id, req.body?.enabled === true, crypto.randomBytes(5).toString('hex')]);
    res.sendStatus(204);
  });
  app.get('/api/incidents/:id/postmortem', async (req, res) => {
    const [i] = await q<Incident>(`SELECT i.id, s.name AS service, i.cause, i.evidence, i.started_at, i.resolved_at,
      (SELECT json_agg(t ORDER BY t.id) FROM steps t WHERE incident_id=i.id) AS steps,
      (SELECT count(*)::int FROM checks c WHERE c.service_id=s.id AND NOT c.ok AND c.at>=i.started_at AND c.at<=COALESCE(i.resolved_at, now())) AS failed
      FROM incidents i JOIN services s ON s.id=i.service_id WHERE i.id=$1 AND s.user_id=$2`, [Number(req.params.id) | 0, req.user.id]);
    if (!i) return fail(res, 404, 'Incident not found');
    i.steps = i.steps.map(s => ({ ...s, done_at: s.done_at && new Date(s.done_at) }));
    res.type('text/markdown').attachment(`postmortem-${i.id}.md`).send(postmortem(i));
  });
  app.patch('/api/steps/:id', async (req, res) => {
    const rows = await q(`UPDATE steps t SET done_at=CASE WHEN $3 THEN now() END FROM incidents i JOIN services s ON s.id=i.service_id
      WHERE t.id=$1 AND s.user_id=$2 AND t.incident_id=i.id AND t.auto IS NULL AND i.resolved_at IS NULL RETURNING t.id`, [Number(req.params.id) | 0, req.user.id, req.body?.done === true]);
    rows.length ? res.sendStatus(204) : fail(res, 404, 'This step cannot be changed');
  });

  app.get('/status/:slug', async (req, res) => {
    const [u] = await q('SELECT id, name FROM users WHERE status_slug=$1', [req.params.slug]);
    if (!u) return res.status(404).send('Status page not found');
    const services = await q(`SELECT s.name, s.status, round(100.0*count(c.*) FILTER (WHERE c.ok)/NULLIF(count(c.*),0),2)::float AS uptime FROM services s
      LEFT JOIN checks c ON c.service_id=s.id AND c.at>now()-interval '24 hours' WHERE s.user_id=$1 GROUP BY s.id ORDER BY s.id`, [u.id]);
    const incidents = await q(`SELECT s.name, i.cause, i.started_at, i.resolved_at FROM incidents i JOIN services s ON s.id=i.service_id
      WHERE s.user_id=$1 AND i.started_at>now()-interval '7 days' ORDER BY i.started_at DESC LIMIT 10`, [u.id]);
    res.send(statusPage(u.name, services, incidents));
  });
  app.use('/api', (_req, res) => fail(res, 404, 'Not found'));
  app.use(express.static(fileURLToPath(new URL('../../frontend/dist', import.meta.url))));
  app.use((error: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => { console.error(error.message); fail(res, error.status || 500, 'Request could not be completed'); });
  return app;
}
