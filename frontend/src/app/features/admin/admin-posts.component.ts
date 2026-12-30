import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { BlogService } from '../../core/services/blog.service';
import { AdminApiService, DeployResult, ManagedPost, message } from './admin-api.service';

const CHECK_EVERY_MS = 10_000;
type Action = 'publish' | 'republish' | 'unpublish';

/** Publish posts and take them down. A change is saved at once, and shows on the site after a rebuild. */
@Component({
  selector: 'app-admin-posts', imports: [DatePipe], styleUrl: './admin.component.scss',
  template: `
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (waiting().length) {
      <div class="notice" role="status">
        @if (deploy() === 'off') { <p>Saved, but the site can’t rebuild itself yet: add <code>DEPLOY_HOOK_URL</code> in Vercel. Until then, this shows after your next push.</p> }
        @else if (deploy() === 'failed') { <p>Saved, but the rebuild didn’t start.</p> }
        @else { <p>{{ waiting().length === 1 ? 'One change is' : waiting().length + ' changes are' }} saved but not on the site yet. A rebuild usually takes a few minutes; this page checks by itself.</p> }
        @if (deploy() !== 'off') { <button class="small" (click)="rebuild()" [disabled]="busy()">Rebuild the site again</button> }
      </div>
    }
    @if (posts(); as all) {
      @for (group of groups(); track group.title) {
        <section class="panel"><h2>{{ group.title }} ({{ group.posts.length }})</h2><p class="muted">{{ group.note }}</p>
          @for (post of group.posts; track post.slug) {
            <article class="contact post">
              <div>
                <strong>@if (onSite(post.slug)) { <a [href]="'/blog/' + post.slug" target="_blank" rel="noopener">{{ post.title }}</a> } @else { {{ post.title }} }</strong>
                <small>{{ post.readingMinutes }} min read
                  @if (post.publishedAt) { · {{ post.live ? 'Published' : 'Was published' }} {{ post.publishedAt | date:'mediumDate' }} }
                  @if (pending(post)) { · <b>{{ post.live ? 'Going live…' : 'Coming down…' }}</b> }</small>
                <p class="muted">{{ post.description }}</p>
              </div>
              @if (asking()?.slug === post.slug) {
                <div class="confirm" role="alert"><p>{{ question(post) }}</p><div class="actions">
                  <button [class]="asking()!.action === 'unpublish' ? 'danger' : 'primary'" (click)="change()" [disabled]="busy()">{{ busy() ? 'Saving…' : asking()!.action === 'unpublish' ? 'Take down' : 'Publish' }}</button>
                  <button (click)="asking.set(null)" [disabled]="busy()">Cancel</button></div></div>
              } @else {
                <div class="actions">
                  @if (post.live) { <button class="small" (click)="ask(post, 'unpublish')" [attr.aria-label]="'Take down ' + post.title">Take down</button> }
                  @else {
                    @if (post.publishedAt) { <button class="small" (click)="ask(post, 'republish')" [attr.aria-label]="'Put back ' + post.title">Put back</button> }
                    <button class="small primary" (click)="ask(post, 'publish')" [attr.aria-label]="'Publish ' + post.title">{{ post.publishedAt ? 'Publish as new' : 'Publish' }}</button>
                  }
                </div>
              }
            </article>
          } @empty { <p class="empty">{{ group.empty }}</p> }
        </section>
      }
    } @else if (!error()) { <p class="empty" role="status">Loading…</p> }`,
  styles: `
    .post { flex-wrap: wrap; } .post > div:first-child { flex: 1 1 320px; min-width: 0; } .post strong { font-size: 15px; font-weight: 500; }
    .post a { color: inherit; } .post .confirm { margin: 0; flex: 0 1 340px; } .notice p { margin: 0; } .notice button { margin-top: 10px; }
  `
})
export class AdminPostsComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminApiService);
  private readonly blog = inject(BlogService);
  private timer?: ReturnType<typeof setInterval>;
  posts = signal<ManagedPost[] | null>(null); error = signal(''); busy = signal(false);
  deploy = signal<DeployResult>('started'); asking = signal<{ slug: string; action: Action } | null>(null);
  /** The site's own index says what readers can open right now. */
  private readonly published = computed(() => new Set(this.blog.posts().map(post => post.slug)));
  waiting = computed(() => (this.posts() ?? []).filter(post => this.pending(post)));
  groups = computed(() => {
    const all = this.posts() ?? [];
    return [
      { title: 'Ready to publish', note: 'Only you can see these here. Publishing uses today’s date.', empty: 'Nothing is waiting. Push a new post without a date, and it appears here.', posts: all.filter(p => !p.live) },
      { title: 'Live', note: 'On the blog, newest first.', empty: 'No posts are live.', posts: all.filter(p => p.live) }
    ];
  });

  async ngOnInit() {
    try {
      await this.blog.loadIndex();
      this.posts.set((await this.api.get<{ posts: ManagedPost[] }>('/posts')).posts);
    } catch (e) { this.error.set(message(e)); }
    this.timer = setInterval(() => { if (this.waiting().length && !document.hidden) void this.blog.loadIndex(); }, CHECK_EVERY_MS);
  }
  ngOnDestroy() { clearInterval(this.timer); }

  onSite(slug: string) { return this.published().has(slug); }
  pending(post: ManagedPost) { return this.blog.isLoaded() && post.live !== this.onSite(post.slug); }
  ask(post: ManagedPost, action: Action) { this.asking.set({ slug: post.slug, action }); }

  question(post: ManagedPost): string {
    switch (this.asking()?.action) {
      case 'unpublish': return 'Remove this from the blog? Its link will stop working until you publish it again.';
      case 'republish': return `Put this back with its old date, ${new Date(post.publishedAt!).toLocaleDateString('en', { dateStyle: 'medium' })}?`;
      default: return 'Publish this for everyone, dated today?';
    }
  }

  async change() {
    const { slug, action } = this.asking()!;
    await this.run(async () => {
      const result = await this.api.post<{ post: ManagedPost; deploy: DeployResult }>(`/posts/${slug}`,
        { action: action === 'unpublish' ? action : 'publish', keepDate: action === 'republish' });
      const others = (this.posts() ?? []).filter(post => post.slug !== slug);
      this.posts.set([result.post, ...others].sort((a, b) => (b.publishedAt ?? '9').localeCompare(a.publishedAt ?? '9')));
      this.deploy.set(result.deploy); this.asking.set(null);
    });
  }

  rebuild() { return this.run(async () => this.deploy.set((await this.api.post<{ deploy: DeployResult }>('/deploy', {})).deploy)); }

  private async run(work: () => Promise<void>) {
    this.busy.set(true); this.error.set('');
    try { await work(); } catch (e) { this.error.set(message(e)); }
    finally { this.busy.set(false); }
  }
}
