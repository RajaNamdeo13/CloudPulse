export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export interface Incident { id: number; service: string; cause: string; evidence: string[]; started_at: Date; resolved_at: Date | null; steps: { title: string; done_at: Date | null; auto: string | null }[]; failed: number }

export function postmortem(i: Incident) {
  const end = i.resolved_at ?? new Date(), mins = Math.max(1, Math.round((end.getTime() - i.started_at.getTime()) / 60000));
  return [`# Postmortem: ${i.service} - ${i.cause}`, '',
    '## Summary', `${i.service} had an incident (${i.cause}) that ${i.resolved_at ? `lasted about ${mins} minute(s) and is resolved` : 'is still open'}.`, '',
    '## Timeline (UTC)', `- ${i.started_at.toISOString()}: incident opened after consecutive bad checks`,
    ...i.steps.filter(s => s.done_at).map(s => `- ${s.done_at!.toISOString()}: ${s.title}${s.auto ? ' (verified automatically)' : ''}`),
    i.resolved_at ? `- ${i.resolved_at.toISOString()}: incident resolved after consecutive good checks` : '- Still open', '',
    '## Impact', `${i.failed} failed or slow check(s) were recorded during the incident.`, '',
    '## Evidence', ...i.evidence.map(e => `- ${e}`), '',
    '## Root cause', '_To be completed by the team._', '',
    '## What went well / what went badly', '_To be completed by the team._', '',
    '## Action items', '- [ ] _Add follow-up tasks with owners._', ''].join('\n');
}

export function statusPage(name: string, services: { name: string; status: string; uptime: number | null }[], incidents: { name: string; cause: string; started_at: Date; resolved_at: Date | null }[]) {
  const ok = services.length > 0 && services.every(s => s.status === 'HEALTHY');
  const colour = (s: string) => s === 'HEALTHY' ? '#16a34a' : s === 'DOWN' ? '#dc2626' : '#d97706';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name)} status</title>
<style>body{font:16px system-ui;max-width:680px;margin:40px auto;padding:0 16px;color:#111}.b{padding:16px;border-radius:12px;color:#fff;font-weight:600;background:${ok ? '#16a34a' : '#d97706'}}.r{display:flex;justify-content:space-between;padding:12px 0;border-bottom:1px solid #ddd}small{color:#555}</style></head><body>
<h1>${esc(name)} status</h1><div class="b">${ok ? 'All systems operational' : 'Some services need attention'}</div>
${services.map(s => `<div class="r"><span>${esc(s.name)}</span><span style="color:${colour(s.status)}">${esc(s.status)} · ${s.uptime ?? '-'}% (24h)</span></div>`).join('')}
<h2>Last 7 days</h2>${incidents.length ? incidents.map(i => `<p>${esc(i.name)}: ${esc(i.cause)}<br><small>${i.started_at.toISOString()} → ${i.resolved_at ? i.resolved_at.toISOString() : 'ongoing'}</small></p>`).join('') : '<p>No incidents.</p>'}
<small>Powered by CloudPulse</small></body></html>`;
}
