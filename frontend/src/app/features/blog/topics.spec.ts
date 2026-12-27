import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { BlogPostMeta } from '../../core/models/portfolio.model';
import { BlogService } from '../../core/services/blog.service';
import { listTopics, topicName } from './topics';

const post = (slug: string, tags: string[]): BlogPostMeta => ({
  slug, title: `Post ${slug}`, description: '', date: '2026-11-01', tags, coverAlt: '', featured: false, draft: false, readingMinutes: 3
});
const posts = [post('one', ['java', 'aws']), post('two', ['java', 'system-design']), post('three', ['system-design']), post('four', ['java'])];

describe('Topics', () => {
  it('names and counts topics, most posts first', () => {
    expect(topicName('system-design')).toBe('System Design');
    expect(topicName('aws')).toBe('AWS');
    expect(listTopics(posts).map(t => [t.tag, t.count])).toEqual([['java', 3], ['system-design', 2], ['aws', 1]]);
  });
});

describe('Topic pages', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideRouter(routes), provideHttpClient(), provideHttpClientTesting(),
      { provide: BlogService, useValue: {
        posts: signal(posts), isLoaded: signal(true), insights: signal(null),
        loadInsights: () => Promise.resolve(), loadSearch: () => Promise.resolve(), search: () => []
      } }
    ] });
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('lists only the posts in the topic, and links to the other topics', async () => {
    const harness = await RouterTestingHarness.create('/blog/topic/system-design');
    const page = harness.routeNativeElement!;
    expect(page.querySelector('h1')?.textContent).toBe('System Design');
    expect([...page.querySelectorAll('.article-row h3')].map(h => h.textContent?.trim())).toEqual(['Post two', 'Post three']);
    expect([...page.querySelectorAll('.topic-links a')].map(a => a.getAttribute('href'))).toEqual(['/blog/topic/java']);
    expect(TestBed.inject(Title).getTitle()).toBe('System Design · Tanmay Singh');
  });

  it('sends old ?tag= links to the topic page', async () => {
    const harness = await RouterTestingHarness.create('/blog?tag=java');
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/blog/topic/java');
  });

  it('shows the missing page for a topic nobody has written about', async () => {
    const harness = await RouterTestingHarness.create('/blog/topic/cobol');
    expect(harness.routeNativeElement?.querySelector('app-dino-not-found')).toBeTruthy();
  });
});
