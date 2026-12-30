import { Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { AdminApiService, CleanupResult, DatabaseReport, fileSize, message } from './admin-api.service';

const CLEANUPS = [
  { target: 'ips', name: 'IP addresses and locations', effect: 'Visitor totals and reading time stay. Those visitors show “Location not recorded”.' },
  { target: 'activity', name: 'Page views and reading time', effect: 'Lowers your totals and article times, including the “Most read” list on the blog. Likes, shares and comments stay.' },
  { target: 'rejected-comments', name: 'Rejected comments', effect: 'Published and waiting comments stay.' }
];

@Component({
  selector: 'app-admin-database', imports: [DatePipe, DecimalPipe], styleUrl: './admin.component.scss',
  template: `
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (done()) { <p class="notice" role="status">{{ done() }}</p> }
    <section class="panel"><div class="heading"><div><h2>Storage</h2><p class="muted">What this site keeps in Postgres.</p></div>@if (data(); as report) { <strong class="total">{{ size(report.bytes) }}</strong> }</div>
      @if (data(); as report) {
        <div class="table-scroll"><table><thead><tr><th>Data</th><th>Rows</th><th>Size</th><th>Oldest</th></tr></thead><tbody>
          @for (table of report.tables; track table.name) { <tr><td>{{ names[table.name] || table.name }}</td><td>{{ table.rows | number }}</td><td>{{ size(table.bytes) }}</td><td>{{ table.oldest ? (table.oldest | date:'mediumDate') : '–' }}</td></tr> }
        </tbody></table></div>
      } @else if (!error()) { <p class="empty" role="status">Loading…</p> }
    </section>
    <section class="panel"><h2>Clean up old data</h2><p class="muted">Counts first, then asks before deleting. Deleted data can’t be brought back from here.</p>
      <div class="actions cleanup">
        <select aria-label="What to delete" [value]="target()" (change)="target.set($any($event.target).value); checked.set(null)">@for (c of cleanups; track c.target) { <option [value]="c.target">{{ c.name }}</option> }</select>
        <select aria-label="How old" [value]="days()" (change)="days.set(+$any($event.target).value); checked.set(null)">
          <option value="365">Older than 1 year</option><option value="180">Older than 6 months</option><option value="90">Older than 90 days</option><option value="30">Older than 30 days</option><option value="0">Everything</option>
        </select>
        <button (click)="run(false)" [disabled]="busy()">Count matching rows</button>
      </div>
      <p class="muted">{{ selected().effect }}</p>
      @if (checked(); as result) {
        @if (result.rows) {
          <div class="confirm" role="alert"><p>This permanently deletes <strong>{{ result.rows | number }} {{ result.rows === 1 ? 'row' : 'rows' }}</strong> of {{ selected().name.toLowerCase().replace('ip ', 'IP ') }}{{ result.olderThanDays ? ' older than ' + result.olderThanDays + ' days' : '' }}.</p>
            <div class="actions"><button class="danger" (click)="run(true)" [disabled]="busy()">Delete for good</button><button (click)="checked.set(null)">Cancel</button></div></div>
        } @else { <p class="notice" role="status">Nothing matches, so there’s nothing to delete.</p> }
      }
    </section>`
})
export class AdminDatabaseComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  /** Data was deleted, so other tabs should reload. */
  changed = output<void>();
  readonly cleanups = CLEANUPS; readonly size = fileSize;
  readonly names: Record<string, string> = {
    site_page_views: 'Page views', site_engagement: 'Reading time', visitor_networks: 'IP addresses and locations', isps: 'Internet provider names',
    blog_post_events: 'Article views, likes and shares', blog_comments: 'Comments', blog_posts: 'Which posts are live', resume_downloads: 'Résumé downloads', resume_contacts: 'Résumé form details'
  };
  data = signal<DatabaseReport | null>(null); error = signal(''); done = signal(''); busy = signal(false);
  target = signal('ips'); days = signal(365); checked = signal<CleanupResult | null>(null);
  selected = computed(() => CLEANUPS.find(c => c.target === this.target())!);
  ngOnInit() { void this.load(); }
  async load() { try { this.data.set(await this.api.get<DatabaseReport>('/database')); } catch (e) { this.error.set(message(e)); } }
  async run(confirm: boolean) {
    this.busy.set(true); this.error.set(''); this.done.set('');
    try {
      const result = await this.api.post<CleanupResult>('/cleanup', { target: this.target(), olderThanDays: this.days(), confirm });
      if (!confirm) { this.checked.set(result); return; }
      this.checked.set(null);
      this.done.set(`Deleted ${result.rows.toLocaleString()} ${result.rows === 1 ? 'row' : 'rows'}.`);
      this.changed.emit();
      await this.load();
    } catch (e) { this.error.set(message(e)); }
    finally { this.busy.set(false); }
  }
}
