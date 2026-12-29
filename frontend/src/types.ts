export interface Service { id: number; name: string; url: string; status: string; checked_at: string | null; paused: boolean; uptime: number | null; p95: number | null; latencies: number[] | null }
export interface Step { id: number; title: string; hint: string; auto: string | null; done_at: string | null }
export interface Incident { id: number; service: string; cause: string; evidence: string[]; started_at: string; resolved_at: string | null; steps: Step[] }
export interface DashboardData { user: string; webhook: string | null; email: string | null; telegram: string | null; slug: string | null; services: Service[]; incidents: Incident[] }
export type Act = (path: string, method?: string, body?: object) => Promise<boolean>;
