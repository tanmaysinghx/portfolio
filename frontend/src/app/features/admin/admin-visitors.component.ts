import { Component, effect, inject, model, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { BlogService } from '../../core/services/blog.service';
import { AdminApiService, VisitorPage, duration, message, place } from './admin-api.service';

@Component({
  selector: 'app-admin-visitors', imports: [DatePipe, DecimalPipe], styleUrl: './admin.component.scss',
  template: `
    <section class="panel">
      <div class="heading"><div><h2>Visitors</h2><p class="muted">Location comes from the IP address, so treat the city as approximate. VPNs show the VPN’s location.</p></div>
        <select aria-label="Show readers of" [value]="slug()" (change)="slug.set($any($event.target).value)">
          <option value="">All visitors</option>
          @for (post of blog.posts(); track post.slug) { <option [value]="post.slug" [selected]="post.slug === slug()">Read: {{ post.title }}</option> }
        </select></div>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      @if (data(); as result) {
        <p class="muted">{{ result.total | number }} {{ result.total === 1 ? 'person' : 'people' }}{{ slug() ? ' opened this article' : '' }}</p>
        @for (visitor of result.visitors; track visitor.id) {
          <details class="visitor">
            <summary>
              <span><strong>{{ visitor.networks.length ? where(visitor.networks[0]) : 'Location not recorded' }}</strong>
                <small>{{ visitor.networks[0]?.ip || 'No IP address stored' }}@if (visitor.networks[0]?.isp) { · {{ visitor.networks[0].isp }} }</small></span>
              <span><strong>{{ time(slug() ? on(visitor.pages) : visitor.seconds) }}</strong><small>{{ slug() ? 'on this article' : 'active time' }}</small></span>
              <span><strong>{{ visitor.pages.length }}</strong><small>{{ visitor.pages.length === 1 ? 'page' : 'pages' }}</small></span>
              <span><strong>{{ visitor.lastSeen | date:'d MMM, HH:mm' }}</strong><small>last seen</small></span>
            </summary>
            <div class="table-scroll"><table>
              <thead><tr><th>Page</th><th>Active time</th><th>Days visited</th></tr></thead>
              <tbody>@for (page of visitor.pages; track page.path) { <tr><td>{{ title(page.path) }}</td><td>{{ time(page.seconds) }}</td><td>{{ page.days }}</td></tr> }</tbody>
            </table></div>
            <p class="muted">Visitor {{ visitor.id }} · first seen {{ visitor.firstSeen | date:'medium' }}@if (visitor.resumeDownloads) { · downloaded your résumé {{ visitor.resumeDownloads === 1 ? 'once' : visitor.resumeDownloads + ' times' }} }</p>
            @if (visitor.networks.length > 1) {
              <p class="muted">Also seen from: @for (network of visitor.networks.slice(1); track network.ip) { {{ network.ip }} ({{ where(network) }}{{ network.isp ? ', ' + network.isp : '' }}){{ $last ? '' : '; ' }} }</p>
            }
          </details>
        } @empty { <p class="empty">{{ slug() ? 'Nobody has opened this article yet.' : 'No visitors yet.' }}</p> }
        @if (result.total > result.pageSize) {
          <div class="actions pager"><button (click)="load(result.page - 1)" [disabled]="busy() || result.page === 1">← Newer</button>
            <span class="muted">Page {{ result.page }} of {{ last(result) }}</span>
            <button (click)="load(result.page + 1)" [disabled]="busy() || result.page >= last(result)">Older →</button></div>
        }
      } @else if (!error()) { <p class="empty" role="status">Loading visitors…</p> }
    </section>`
})
export class AdminVisitorsComponent {
  private readonly api = inject(AdminApiService);
  readonly blog = inject(BlogService);
  /** Shows only people who opened this post; '' shows everyone. */
  slug = model('');
  data = signal<VisitorPage | null>(null); error = signal(''); busy = signal(false);
  readonly time = duration; readonly where = place;
  private request = 0;

  constructor() { effect(() => { this.slug(); void this.load(1); }); }

  async load(page: number): Promise<void> {
    const request = ++this.request;
    this.busy.set(true); this.error.set('');
    try {
      const slug = this.slug();
      const data = await this.api.get<VisitorPage>(`/visitors?page=${page}${slug ? `&slug=${slug}` : ''}`);
      if (request === this.request) this.data.set(data);
    } catch (e) { if (request === this.request) this.error.set(message(e)); }
    finally { if (request === this.request) this.busy.set(false); }
  }
  last(result: VisitorPage) { return Math.ceil(result.total / result.pageSize); }
  on(pages: { path: string; seconds: number }[]) { return pages.find(p => p.path === `/blog/${this.slug()}`)?.seconds ?? 0; }
  title(path: string) { return path === '/' ? 'Home' : this.blog.posts().find(p => `/blog/${p.slug}` === path)?.title ?? path; }
}
