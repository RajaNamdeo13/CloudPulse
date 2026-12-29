import type pg from 'pg';
import { sendEmail, sendTelegram } from './alerts.ts';
import { probe, type ProbeResult } from './check.ts';

export interface Service { id: number; url: string; interval_s: number; bad: number; good: number }
export const SLOW_MS = 1500, LIMIT = 3;

export async function notify(db: pg.Pool, serviceId: number, message: string) {
  const { rows: [u] } = await db.query('SELECT u.webhook, u.alert_email, u.telegram_chat, s.name FROM users u JOIN services s ON s.user_id=u.id WHERE s.id=$1', [serviceId]);
  if (!u) return;
  const text = `CloudPulse: ${u.name} ${message}`;
  const log = (e: Error) => console.error('alert failed', e.message);
  if (u.webhook) probe(u.webhook, { body: JSON.stringify({ text, content: text }) }).then(r => r.ok || console.error('alert failed', r.error));
  if (u.alert_email) sendEmail(u.alert_email, `CloudPulse: ${u.name}`, text).catch(log);
  if (u.telegram_chat) sendTelegram(u.telegram_chat, text).catch(log);
}

export function explain(error: string | null): [cause: string, action: string] {
  if (!error) return ['Slow responses', 'Compare with recent releases, traffic and slow database queries.'];
  if (error === 'TIMEOUT') return ['Request timed out', 'Check whether the server is overloaded or waiting on a dependency.'];
  if (error === 'ECONNREFUSED') return ['Connection refused', 'Check that the process is running and listening on the right port.'];
  if (error === 'ENOTFOUND') return ['Domain not found', 'Check the DNS record and the spelling of the URL.'];
  if (error.startsWith('HTTP 5')) return ['Server error', 'Read the application logs around the start time.'];
  if (error.startsWith('HTTP 4')) return ['Request rejected', 'Check the health URL path and its access rules.'];
  return ['Connection failed', 'Check the certificate and network path.'];
}

export async function runCheck(db: pg.Pool, service: Pick<Service, 'id' | 'url'>) {
  const r = await probe(service.url);
  const good = r.ok && r.latency <= SLOW_MS;
  await db.query('INSERT INTO checks(service_id, ok, latency_ms, error) VALUES($1,$2,$3,$4)', [service.id, r.ok, r.latency, r.error]);
  const { rows: [s] } = await db.query(`UPDATE services SET checked_at=now(), good=CASE WHEN $2 THEN good+1 ELSE 0 END, bad=CASE WHEN $2 THEN 0 ELSE bad+1 END,
    status=CASE WHEN $2 THEN 'HEALTHY' WHEN NOT $3 AND bad+1>=$4 THEN 'DOWN' ELSE 'DEGRADED' END WHERE id=$1 AND NOT paused RETURNING *`, [service.id, good, r.ok, LIMIT]);
  if (!s) return;
  const { rows: [open] } = await db.query('SELECT id FROM incidents WHERE service_id=$1 AND resolved_at IS NULL', [s.id]);
  if (!open && s.bad >= LIMIT) return openIncident(db, s, r);
  if (!open) return;
  // Recovery steps are ticked only by real measurements.
  await db.query(`UPDATE steps SET done_at=CASE WHEN (auto='responding' AND $2) OR (auto='stable' AND $3) THEN COALESCE(done_at, now()) END WHERE incident_id=$1 AND auto IS NOT NULL`, [open.id, good, s.good >= LIMIT]);
  if (s.good >= LIMIT) {
    await db.query('UPDATE incidents SET resolved_at=now() WHERE id=$1', [open.id]);
    await notify(db, s.id, 'has recovered.');
  }
}

async function openIncident(db: pg.Pool, s: Service, r: ProbeResult) {
  const [cause, action] = explain(r.error);
  const { rows: [h] } = await db.query(`SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY latency_ms) FILTER (WHERE ok AND latency_ms<=$2) AS usual, max(at) FILTER (WHERE ok AND latency_ms<=$2) AS last_good FROM checks WHERE service_id=$1`, [s.id, SLOW_MS]);
  const { rows: [past] } = await db.query(`SELECT count(*)::int AS n FROM incidents WHERE service_id=$1 AND cause=$2 AND started_at>now()-interval '30 days'`, [s.id, cause]);
  const evidence = [`${s.bad} checks in a row were bad. Latest: ${r.error || 'slow'} after ${r.latency} ms.`,
    h.last_good ? `Last healthy check: ${h.last_good.toISOString()}. Usual response: ${Math.round(h.usual)} ms.` : 'No healthy check has been recorded yet.',
    past.n ? `Seen before: ${past.n} similar incident(s) in the last 30 days.` : 'First incident of this kind in 30 days.'];
  const { rows: [i] } = await db.query('INSERT INTO incidents(service_id, cause, evidence) VALUES($1,$2,$3) RETURNING id', [s.id, cause, evidence]);
  await notify(db, s.id, `has a new incident: ${cause}.`);
  for (const [title, hint, auto] of ([['Acknowledge', 'Say who is handling this.', null], ['Investigate', action, null], ['Fix or roll back', `Then test: curl -i ${s.url}`, null],
    ['Service responds normally', 'Ticked automatically by the next good check.', 'responding'], ['Stays healthy', `Ticked automatically after ${LIMIT} good checks.`, 'stable']] as const))
    await db.query('INSERT INTO steps(incident_id, title, hint, auto) VALUES($1,$2,$3,$4)', [i.id, title, hint, auto]);
}

export function startMonitor(db: pg.Pool) {
  const busy = new Set<number>();
  return setInterval(async () => {
    try {
      const { rows } = await db.query<Service>('SELECT * FROM services WHERE NOT paused AND (checked_at IS NULL OR checked_at <= now() - make_interval(secs => interval_s))');
      for (const s of rows.filter(x => !busy.has(x.id))) {
        busy.add(s.id);
        runCheck(db, s).catch(e => console.error('check failed', s.id, (e as Error).message)).finally(() => busy.delete(s.id));
      }
      await db.query(`DELETE FROM checks WHERE at < now() - interval '7 days'`);
      await db.query('DELETE FROM sessions WHERE expires_at < now()');
    } catch (e) { console.error('monitor', (e as Error).message); }
  }, 1000);
}
