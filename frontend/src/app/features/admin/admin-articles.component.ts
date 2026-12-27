import { Component, computed, inject, input, output, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { BlogService } from '../../core/services/blog.service';
import { PostInsight } from '../../core/models/portfolio.model';
import { duration } from './admin-api.service';

type Sort = 'readingSeconds' | 'views' | 'visitors' | 'average' | 'likes' | 'shares' | 'comments' | 'date';
interface Row extends PostInsight { title: string; date: string; minutes: number; average: number; stayed: number }

/** Every post, including ones nobody has opened yet. */
@Component({
  selector: 'app-admin-articles', imports: [DatePipe, DecimalPipe], styleUrl: './admin.component.scss',
  template: `
    <section class="panel">
      <div class="heading"><div><h2>Article performance</h2><p class="muted">Time counts only while the tab is visible and the reader is active.</p></div>
        <div class="actions">
          <input aria-label="Filter articles" placeholder="Find an article…" [value]="query()" (input)="query.set($any($event.target).value)">
          <select aria-label="Sort articles" [value]="sort()" (change)="sort.set($any($event.target).value)">
            @for (option of sorts; track option[0]) { <option [value]="option[0]">{{ option[1] }}</option> }
          </select>
        </div></div>
      <div class="table-scroll"><table>
        <thead><tr><th>Article</th><th>Total time</th><th>Avg. per person</th><th>People</th><th>Stayed {{ threshold() }}s+</th><th>Views</th><th>Likes</th><th>Shares</th><th>Comments</th><th><span class="sr-only">Readers</span></th></tr></thead>
        <tbody>@for (row of rows(); track row.slug) {
          <tr [class.quiet]="!row.views && !row.visitors">
            <td><a [href]="'/blog/' + row.slug" target="_blank" rel="noopener">{{ row.title }}</a><small>@if (row.date) { {{ row.date | date:'mediumDate' }} · {{ row.minutes }} min read } @else { Not published now }</small></td>
            <td><span class="bar" aria-hidden="true"><i [style.width.%]="100 * row.readingSeconds / longest()"></i></span>{{ time(row.readingSeconds) }}</td>
            <td>{{ time(row.average) }}</td><td>{{ row.visitors | number }}</td><td>{{ row.visitors ? row.stayed + '%' : '–' }}</td>
            <td>{{ row.views | number }}</td><td>{{ row.likes | number }}</td><td>{{ row.shares | number }}</td><td>{{ row.comments | number }}</td>
            <td><button class="small" (click)="readers.emit(row.slug)" [attr.aria-label]="'Who read ' + row.title">Who read it</button></td>
          </tr> } @empty { <tr><td colspan="10">No articles match.</td></tr> }</tbody>
      </table></div>
    </section>`
})
export class AdminArticlesComponent {
  private readonly blog = inject(BlogService);
  posts = input.required<PostInsight[]>();
  threshold = input.required<number>();
  /** The slug whose readers to show. */
  readers = output<string>();
  readonly time = duration;
  readonly sorts: [Sort, string][] = [
    ['readingSeconds', 'Most time spent'], ['average', 'Longest average'], ['visitors', 'Most people'], ['views', 'Most views'],
    ['likes', 'Most likes'], ['shares', 'Most shares'], ['comments', 'Most comments'], ['date', 'Newest']
  ];
  query = signal(''); sort = signal<Sort>('readingSeconds');

  private readonly all = computed<Row[]>(() => {
    const stats = new Map(this.posts().map(p => [p.slug, p]));
    const published = new Map(this.blog.posts().map(p => [p.slug, p]));
    return [...new Set([...published.keys(), ...stats.keys()])].map(slug => {
      const post = published.get(slug);
      const s = stats.get(slug) ?? { slug, views: 0, likes: 0, shares: 0, comments: 0, visitors: 0, readers: 0, readingSeconds: 0, avgReadSeconds: 0 };
      return {
        ...s, title: post?.title ?? slug.replace(/-/g, ' '), date: post?.date ?? '', minutes: post?.readingMinutes ?? 0,
        average: s.visitors ? s.readingSeconds / s.visitors : 0, stayed: s.visitors ? Math.round(100 * s.readers / s.visitors) : 0
      };
    });
  });
  longest = computed(() => Math.max(1, ...this.all().map(r => r.readingSeconds)));
  rows = computed(() => {
    const words = this.query().trim().toLowerCase(), key = this.sort();
    return this.all().filter(r => `${r.title} ${r.slug}`.toLowerCase().includes(words))
      .sort((a, b) => (key === 'date' ? 0 : b[key] - a[key]) || b.date.localeCompare(a.date));
  });
}
