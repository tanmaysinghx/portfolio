import { Injectable, signal } from '@angular/core';
import { ApiResponse, Insights } from '../../core/models/portfolio.model';

export interface AdminOverview extends Insights { daily: DailyTraffic[] }
export interface DailyTraffic { day: string; pageViews: number; visitors: number }
export interface VisitorNetwork { ip: string; country: string; region: string; city: string; isp: string; lastSeen: string }
export interface Visitor {
  id: string; firstSeen: string; lastSeen: string; pageViews: number; seconds: number; resumeDownloads: number;
  networks: VisitorNetwork[];
  pages: { path: string; days: number; seconds: number }[];
}
export interface VisitorPage { visitors: Visitor[]; total: number; page: number; pageSize: number }
export interface ResumeContact { id: string; name: string; email: string; company: string; message: string; createdAt: string }
export interface ResumeReport { downloads: number; people: number; sources: { source: string; downloads: number }[]; contacts: ResumeContact[] }
export interface DatabaseReport { bytes: number; tables: { name: string; rows: number; bytes: number; oldest: string | null }[] }
export interface ManagedPost { slug: string; title: string; description: string; readingMinutes: number; live: boolean; publishedAt: string | null }
/** `off`: the site has no deploy hook, so it can't rebuild itself. */
export type DeployResult = 'started' | 'failed' | 'off';
export interface CleanupResult { target: string; olderThanDays: number; rows: number; deleted: boolean }

/** Calls /api/admin with the session cookie. A 401 sends the page back to the sign-in form. */
@Injectable({ providedIn: 'root' })
export class AdminApiService {
  readonly authenticated = signal(false);

  get<T>(path = ''): Promise<T> { return this.send<T>('GET', path); }
  post<T>(path: string, body: unknown): Promise<T> { return this.send<T>('POST', path, body); }
  delete<T>(path: string): Promise<T> { return this.send<T>('DELETE', path); }

  private async send<T>(method: string, path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`/api/admin${path}`, {
        method, cache: 'no-store',
        ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      });
    } catch {
      throw new Error('Could not reach the server. Check your connection and try again.');
    }
    const reply = await response.json().catch(() => null) as (ApiResponse<T> & { error?: { message?: string } }) | null;
    if (response.status === 401) this.authenticated.set(false);
    if (!response.ok || reply?.data === undefined) throw new Error(reply?.error?.message || 'Something went wrong. Please try again.');
    return reply.data;
  }
}

export function duration(seconds: number): string {
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}m`;
  return seconds >= 60 ? `${Math.floor(seconds / 60)}m ${Math.floor(seconds % 60)}s` : `${Math.floor(seconds)}s`;
}

export function fileSize(bytes: number): string {
  return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(2)} GB` : bytes >= 1024 ** 2 ? `${(bytes / 1024 ** 2).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}

export function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

const countries = new Intl.DisplayNames(['en'], { type: 'region' });

/** "Mumbai, MH, India", leaving out whatever is unknown. */
export function place({ city, region, country }: Pick<VisitorNetwork, 'city' | 'region' | 'country'>): string {
  let name = country;
  try { name = countries.of(country) ?? country; } catch { /* unknown code */ }
  return [city, region, name].filter(Boolean).join(', ') || 'Unknown location';
}
