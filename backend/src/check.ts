import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';

const blocked = new net.BlockList();
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16]] as const) blocked.addSubnet(ip, bits);
for (const [ip, bits] of [['::', 127], ['fc00::', 7], ['fe80::', 10]] as const) blocked.addSubnet(ip, bits, 'ipv6');
export const isPrivate = (ip: string) => blocked.check(ip, net.isIPv6(ip) ? 'ipv6' : 'ipv4');
const refuse = () => Object.assign(new Error('Private address blocked'), { code: 'BLOCKED' });

// Checked at connect time, so a hostname cannot pass once and later point somewhere private.
const safeLookup: net.LookupFunction = (host, options, done) => dns.lookup(host, { ...options, all: true }, (error: NodeJS.ErrnoException | null, list: dns.LookupAddress[]) => {
  if (error) return done(error, '');
  if (list.some(a => isPrivate(a.address))) return done(refuse(), '');
  options.all ? done(null, list) : done(null, list[0].address, list[0].family);
});

export interface ProbeResult { ok: boolean; error: string | null; latency: number }
export function probe(url: string, { timeout = 5000, allowPrivate = process.env.ALLOW_PRIVATE_URLS === 'true', body }: { timeout?: number; allowPrivate?: boolean; body?: string } = {}): Promise<ProbeResult> {
  const started = performance.now();
  return new Promise<ProbeResult>(resolve => {
    const finish = (ok: boolean, error: string | null = null) => resolve({ ok, error, latency: Math.round(performance.now() - started) });
    const fail = (e: NodeJS.ErrnoException) => finish(false, e.name === 'AbortError' || e.name === 'TimeoutError' ? 'TIMEOUT' : e.code || e.message);
    try {
      const target = new URL(url);
      const host = target.hostname.replace(/[[\]]/g, '');
      if (!allowPrivate && net.isIP(host) && isPrivate(host)) throw refuse();
      const client = target.protocol === 'https:' ? https : http;
      client.request(target, { method: body ? 'POST' : 'GET', headers: body ? { 'content-type': 'application/json' } : {}, agent: false, signal: AbortSignal.timeout(timeout), ...(allowPrivate ? {} : { lookup: safeLookup }) },
        res => { const code = res.statusCode ?? 0; finish(code < 400, code < 400 ? null : `HTTP ${code}`); res.destroy(); }).on('error', fail).end(body);
    } catch (e) { fail(e as NodeJS.ErrnoException); }
  });
}
