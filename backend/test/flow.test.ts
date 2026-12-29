import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import pg from 'pg';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.ts';
import { runCheck } from '../src/monitor.ts';
import { probe } from '../src/check.ts';

test('private addresses are blocked', async () => {
  for (const url of ['http://127.0.0.1', 'http://169.254.169.254', 'http://localhost', 'http://[::ffff:127.0.0.1]']) assert.equal((await probe(url, { allowPrivate: false })).error, 'BLOCKED', url);
});

test('detect, explain, recover', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  process.env.ALLOW_PRIVATE_URLS = 'true';
  const db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query(fs.readFileSync(new URL('../src/schema.sql', import.meta.url), 'utf8'));
  let code = 200, alerts = 0;
  const target = http.createServer((_q, r) => { if (_q.method === 'POST') alerts++; r.statusCode = _q.method === 'POST' ? 200 : code; r.end(); }).listen(0);
  const server = createApp(db).listen(0);
  const call = (path: string, method = 'GET', body?: object, cookie = '') => fetch(`http://localhost:${(server.address() as AddressInfo).port}/api/${path}`, { method, headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) });
  const join = async (n: string) => (await call('auth/register', 'POST', { name: n, email: `${n}${Date.now()}@x.com`, password: 'password123' })).headers.get('set-cookie')!.split(';')[0];
  const a = await join('anna'), b = await join('ben');
  assert.equal((await call('auth/login', 'POST', { email: 'a@x.com', password: 12345678 })).status, 400);
  const service: any = await (await call('services', 'POST', { name: 'api', url: `http://127.0.0.1:${(target.address() as AddressInfo).port}` }, a)).json();
  assert.equal((await call('webhook', 'PUT', { url: `http://127.0.0.1:${(target.address() as AddressInfo).port}` }, a)).status, 204);
  assert.equal((await call(`services/${service.id}`, 'PATCH', { paused: true }, b)).status, 404);
  const tick = async (n: number) => { while (n--) await runCheck(db, service); };
  const view = async (c: string): Promise<any> => (await call('dashboard', 'GET', undefined, c)).json();
  await tick(2); code = 503; await tick(3);
  let [incident] = (await view(a)).incidents;
  assert.equal(incident.cause, 'Server error');
  assert.equal((await call(`steps/${incident.steps[0].id}`, 'PATCH', { done: true }, b)).status, 404);
  assert.equal((await call(`steps/${incident.steps[4].id}`, 'PATCH', { done: true }, a)).status, 404);
  assert.equal((await view(b)).services.length, 0);
  code = 200; await tick(3);
  [incident] = (await view(a)).incidents;
  assert.ok(incident.resolved_at && incident.steps[4].done_at);
  await new Promise(r => setTimeout(r, 300));
  assert.equal(alerts, 3);
  server.close(); target.close(); await db.end();
});
