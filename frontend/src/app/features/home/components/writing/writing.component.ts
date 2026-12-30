import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { BlogService, isNew } from '../../../../core/services/blog.service';
import { ShimmerImageDirective } from '../../../../shared/directives/shimmer-image.directive';
import { topicName } from '../../../blog/topics';

/** The three newest posts, so the blog is discoverable from the home page. */
@Component({
  selector: 'app-writing',
  standalone: true,
  imports: [CommonModule, RouterLink, ShimmerImageDirective],
  template: `
    <section *ngIf="latest().length || !loaded()" id="writing" class="py-20 bg-bg-2 border-t border-hair" aria-labelledby="home-writing-title">
      <div class="container">
        <p class="eyebrow section-eyebrow">04 / WRITTEN DOWN</p>
        <div class="flex flex-wrap justify-between items-end gap-4 mb-8">
          <h2 id="home-writing-title" class="m-0 font-medium text-[clamp(28px,3.5vw,44px)] tracking-[-0.02em] leading-[1.15]">
            Latest from <span class="heading-highlight">the blog.</span>
          </h2>
          <a routerLink="/blog" class="inline-link"><span>All {{ total() || '' }} posts</span><span aria-hidden="true">→</span></a>
        </div>
        <div class="writing-grid">
          @if (!loaded()) {
            @for (card of [1, 2, 3]; track card) { <div class="shimmer h-[112px] md:h-[380px]" aria-hidden="true"></div> }
          }
          <a *ngFor="let post of latest()" [routerLink]="['/blog', post.slug]" class="writing-card">
            <img appShimmer *ngIf="post.cover" [src]="post.cover" alt="" width="1600" height="1000" loading="lazy" decoding="async" />
            <span class="writing-text">
              <span class="writing-meta">
                <span *ngIf="isNew(post)" class="writing-new">New</span>
                <span *ngIf="post.tags[0] as tag">{{ topicName(tag) }}</span>
                <span>{{ post.readingMinutes }} min read</span>
              </span>
              <span class="writing-title">{{ post.title }}</span>
              <span class="writing-description">{{ post.description }}</span>
            </span>
          </a>
        </div>
      </div>
    </section>
  `,
  styles: `
    .writing-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; }
    .writing-card { display: flex; flex-direction: column; min-width: 0; overflow: hidden; border: 1px solid var(--hair); border-radius: 6px; background: var(--bg); color: var(--fg); text-decoration: none; transition: border-color 0.15s; }
    .writing-card:hover { border-color: var(--accent); }
    .writing-card:hover .writing-title { color: var(--accent-ink); }
    .writing-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
    .writing-card img { display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: cover; border-bottom: 1px solid var(--hair); }
    .writing-text { display: flex; flex-direction: column; gap: 8px; min-width: 0; padding: 18px 20px 20px; }
    .writing-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; color: var(--muted); font-size: 12px; }
    .writing-new { padding: 1px 6px; border-radius: 3px; background: var(--accent); color: var(--bg); font: 500 10px/1.6 var(--mono); text-transform: uppercase; }
    .writing-title { font-size: 19px; font-weight: 500; line-height: 1.35; letter-spacing: -0.01em; transition: color 0.15s; }
    .writing-description { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; color: var(--muted); font-size: 14px; line-height: 1.6; }
    @media (max-width: 767px) {
      .writing-grid { grid-template-columns: minmax(0, 1fr); gap: 12px; }
      .writing-card { display: grid; grid-template-columns: 112px minmax(0, 1fr); }
      .writing-card img { height: 100%; aspect-ratio: auto; border-bottom: 0; border-right: 1px solid var(--hair); }
      .writing-text { padding: 14px; }
      .writing-title { font-size: 16px; }
      .writing-description { display: none; }
    }
  `
})
export class WritingComponent {
  private readonly blog = inject(BlogService);
  readonly isNew = isNew;
  readonly topicName = topicName;
  readonly loaded = this.blog.isLoaded;
  readonly total = computed(() => this.blog.posts().length);
  readonly latest = computed(() => [...this.blog.posts()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3));
}
