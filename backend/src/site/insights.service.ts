import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

/** A visitor counts as a reader of a post after this much active time on it. */
const READER_THRESHOLD_S = 30;
const CACHE_MS = 30_000;

export interface PostInsight {
  slug: string; views: number; likes: number; shares: number; comments: number;
  /** People with any reading time on the post. */
  visitors: number;
  /** Of those, the ones who passed the threshold. */
  readers: number; readingSeconds: number; avgReadSeconds: number;
}

export interface Insights {
  site: {
    pageViews: number; visitors: number; postViews: number; likes: number; shares: number; comments: number;
    timeOnSiteSeconds: number; readingSeconds: number; avgVisitSeconds: number;
  };
  /** Every post with any activity, most read first. */
  posts: PostInsight[];
  readerThresholdSeconds: number;
  generatedAt: string;
}

@Injectable()
export class InsightsService {
  private readonly logger = new Logger('Insights');
  private cached?: { at: number; value: Insights };
  private pending?: Promise<Insights>;

  constructor(private readonly db: DatabaseService) {}

  /**
   * Cached for 30 s. Concurrent requests share one computation (see "One cache miss, a million
   * queries" on the blog), and the last good copy is served if the database fails.
   */
  get(): Promise<Insights> {
    if (this.cached && Date.now() - this.cached.at < CACHE_MS) return Promise.resolve(this.cached.value);
    this.pending ??= this.refresh().finally(() => { this.pending = undefined; });
    return this.pending;
  }

  /** Makes the next request recount, after data was deleted. */
  clear(): void {
    this.cached = undefined;
  }

  private async refresh(): Promise<Insights> {
    try {
      const value = await this.compute();
      this.cached = { at: Date.now(), value };
      return value;
    } catch (error) {
      if (!this.cached) throw error;
      this.logger.warn('serving stale insights after a database error');
      return this.cached.value;
    }
  }

  private async compute(): Promise<Insights> {
    const [[views], [time], events, comments, reading] = await Promise.all([
      this.db.rows<{ pageViews: number; visitors: number }>(
        'SELECT COUNT(*)::int AS "pageViews", COUNT(DISTINCT visitor_hash)::int AS visitors FROM site_page_views'
      ),
      this.db.rows<{ total: number; reading: number; visits: number }>(
        // float8, because the driver returns bigint as a string.
        `SELECT COALESCE(SUM(seconds), 0)::float8 AS total,
                COALESCE(SUM(seconds) FILTER (WHERE slug <> ''), 0)::float8 AS reading,
                COUNT(DISTINCT (visitor_hash, bucket))::int AS visits
         FROM site_engagement`
      ),
      this.db.rows<Pick<PostInsight, 'slug' | 'views' | 'likes' | 'shares'>>(
        `SELECT slug, COUNT(*) FILTER (WHERE kind = 'view')::int AS views, COUNT(*) FILTER (WHERE kind = 'like')::int AS likes,
                COUNT(*) FILTER (WHERE kind = 'share')::int AS shares
         FROM blog_post_events GROUP BY slug`
      ),
      this.db.rows<Pick<PostInsight, 'slug' | 'comments'>>(
        "SELECT slug, COUNT(*)::int AS comments FROM blog_comments WHERE status = 'published' GROUP BY slug"
      ),
      // Per post: total seconds, and visitors whose total time on it passes the threshold.
      this.db.rows<Pick<PostInsight, 'slug' | 'readingSeconds' | 'visitors' | 'readers'>>(
        `SELECT slug, SUM(total)::float8 AS "readingSeconds", COUNT(*)::int AS visitors, COUNT(*) FILTER (WHERE total >= $1)::int AS readers
         FROM (SELECT slug, visitor_hash, SUM(seconds) AS total
               FROM site_engagement WHERE slug <> '' GROUP BY slug, visitor_hash) per_visitor
         GROUP BY slug`,
        [READER_THRESHOLD_S]
      )
    ]);

    const bySlug = new Map<string, PostInsight>();
    for (const row of [...events, ...comments, ...reading]) {
      const empty = { slug: row.slug, views: 0, likes: 0, shares: 0, comments: 0, visitors: 0, readers: 0, readingSeconds: 0, avgReadSeconds: 0 };
      bySlug.set(row.slug, { ...(bySlug.get(row.slug) ?? empty), ...row });
    }
    const posts = [...bySlug.values()]
      .map(p => ({ ...p, avgReadSeconds: p.readers ? Math.floor(p.readingSeconds / p.readers) : 0 }))
      .sort(byMostRead);
    const sum = (key: 'views' | 'likes' | 'shares' | 'comments') => posts.reduce((total, p) => total + p[key], 0);

    return {

      site: {
        pageViews: views.pageViews,
        visitors: views.visitors,
        postViews: sum('views'),
        likes: sum('likes'),
        shares: sum('shares'),
        comments: sum('comments'),
        timeOnSiteSeconds: time.total,
        readingSeconds: time.reading,
        avgVisitSeconds: time.visits ? Math.floor(time.total / time.visits) : 0
      },
      posts,
      readerThresholdSeconds: READER_THRESHOLD_S,
      generatedAt: new Date().toISOString()
    };
  }
}

/** Readers, then total reading time, then views, then slug so the order is stable. */
export function byMostRead(a: PostInsight, b: PostInsight): number {
  return b.readers - a.readers || b.readingSeconds - a.readingSeconds || b.views - a.views || (a.slug < b.slug ? -1 : 1);
}
