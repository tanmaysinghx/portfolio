import { Injectable, signal } from '@angular/core';

const ASKED_KEY = 'resume:asked';
/** Lets the browser start the download before the form appears. */
const FORM_DELAY_MS = 800;

/** Counts résumé downloads, then offers an optional form, once per browser. */
@Injectable({ providedIn: 'root' })
export class ResumeService {
  readonly formOpen = signal(false);
  private started = false;

  /** Call once from the root component. One listener covers every résumé link on the site. */
  start(): void {
    if (this.started || typeof document === 'undefined') return;
    this.started = true;
    document.addEventListener('click', event => {
      const link = (event.target as Element | null)?.closest?.('a[href^="/resume/"]');
      if (!link) return;
      const source = link.closest('app-footer') ? 'footer' : link.closest('app-search-modal') ? 'search' : 'hero';
      // The download itself never waits for this, and a failure only means one uncounted download.
      this.post('download', { source }).catch(() => undefined);
      if (this.asked()) return;
      try { localStorage.setItem(ASKED_KEY, '1'); } catch { /* Optional browser storage. */ }
      setTimeout(() => this.formOpen.set(true), FORM_DELAY_MS);
    });
  }

  close(): void {
    this.formOpen.set(false);
  }

  /** Rejects with a message to show the person. */
  async send(details: Record<string, string>): Promise<void> {
    const response = await this.post('contact', details).catch(() => null);
    if (response?.ok) return;
    const reply = await response?.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(reply?.error?.message ?? 'Could not send your details. Please try again.');
  }

  private post(path: string, body: unknown): Promise<Response> {
    return fetch(`/api/resume/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true });
  }

  private asked(): boolean {
    try { return localStorage.getItem(ASKED_KEY) !== null; } catch { return false; }
  }
}
