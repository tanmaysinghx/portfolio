import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Meta } from '@angular/platform-browser';
import { BlogService } from '../../core/services/blog.service';
import { AdminApiService, AdminOverview, duration, message } from './admin-api.service';
import { AdminArticlesComponent } from './admin-articles.component';
import { AdminChartComponent } from './admin-chart.component';
import { AdminDatabaseComponent } from './admin-database.component';
import { AdminPostsComponent } from './admin-posts.component';
import { AdminResumeComponent } from './admin-resume.component';
import { AdminVisitorsComponent } from './admin-visitors.component';

const TABS = ['Overview', 'Posts', 'Articles', 'Visitors', 'Résumé', 'Database'] as const;
type Tab = (typeof TABS)[number];

@Component({
  selector: 'app-admin',
  imports: [DatePipe, FormsModule, AdminArticlesComponent, AdminChartComponent, AdminDatabaseComponent, AdminPostsComponent, AdminResumeComponent, AdminVisitorsComponent],
  templateUrl: './admin.component.html', styleUrl: './admin.component.scss'
})
export class AdminComponent implements OnInit, OnDestroy {
  private readonly meta = inject(Meta);
  private readonly blog = inject(BlogService);
  readonly api = inject(AdminApiService);
  readonly tabs = TABS; readonly time = duration;
  email = ''; password = '';
  tab = signal<Tab>('Overview'); readersOf = signal('');
  busy = signal(false); checking = signal(true); error = signal(''); data = signal<AdminOverview | null>(null);

  cards = computed(() => { const s = this.data()?.site; return s ? [
    { label: 'Visitors', value: s.visitors.toLocaleString(), detail: 'Different people, all time' },
    { label: 'Page views', value: s.pageViews.toLocaleString(), detail: 'Once per person, page and day' },
    { label: 'Average visit', value: duration(s.avgVisitSeconds), detail: 'Active time per person per day' },
    { label: 'Time on articles', value: duration(s.readingSeconds), detail: `Of ${duration(s.timeOnSiteSeconds)} on the whole site` },
    { label: 'Article views', value: s.postViews.toLocaleString(), detail: 'Once per person, article and day' },
    { label: 'Likes', value: s.likes.toLocaleString(), detail: 'Across all articles' },
    { label: 'Shares', value: s.shares.toLocaleString(), detail: 'Across all articles' },
    { label: 'Comments', value: s.comments.toLocaleString(), detail: 'Published' }
  ] : []; });
  days = computed(() => (this.data()?.daily ?? []).map(d => new Date(`${d.day}T00:00:00Z`).toLocaleDateString('en', { day: 'numeric', month: 'short', timeZone: 'UTC' })));
  traffic = computed(() => { const daily = this.data()?.daily ?? []; return [{ label: 'Page views', values: daily.map(d => d.pageViews) }, { label: 'Visitors', values: daily.map(d => d.visitors) }]; });
  top = computed(() => {
    const posts = [...(this.data()?.posts ?? [])].filter(p => p.readingSeconds).sort((a, b) => b.readingSeconds - a.readingSeconds).slice(0, 6);
    return posts.map(p => ({ slug: p.slug, title: this.blog.posts().find(b => b.slug === p.slug)?.title ?? p.slug.replace(/-/g, ' '), seconds: p.readingSeconds, share: 100 * p.readingSeconds / posts[0].readingSeconds }));
  });

  ngOnInit() { this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' }); void this.refresh(); }
  ngOnDestroy() { this.meta.removeTag('name="robots"'); }

  showReaders(slug: string) { this.readersOf.set(slug); this.tab.set('Visitors'); }

  async login() {
    this.busy.set(true); this.error.set('');
    try {
      await this.api.post('', { email: this.email, password: this.password });
      this.password = '';
      await this.refresh();
    } catch (e) { this.error.set(message(e)); }
    finally { this.busy.set(false); }
  }

  /** Reloads the totals. The open tab reloads itself, because `data` is briefly empty. */
  async refresh() {
    this.busy.set(true); this.error.set('');
    this.data.set(null);
    this.api.authenticated.set(true); // until the API says otherwise
    try { this.data.set(await this.api.get<AdminOverview>()); }
    catch (e) { if (this.api.authenticated()) this.error.set(message(e)); }
    finally { this.busy.set(false); this.checking.set(false); }
  }

  /** After a cleanup: new totals without leaving the Database tab. */
  async reloadTotals() {
    try { this.data.set(await this.api.get<AdminOverview>()); } catch (e) { this.error.set(message(e)); }
  }

  async logout() {
    this.busy.set(true);
    try { await this.api.post('', { action: 'logout' }); this.api.authenticated.set(false); this.data.set(null); this.error.set(''); }
    catch { this.error.set('Could not sign out. Please try again.'); }
    finally { this.busy.set(false); }
  }
}
