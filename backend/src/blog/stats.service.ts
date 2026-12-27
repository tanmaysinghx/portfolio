import { Injectable } from '@nestjs/common';
import type { ShareChannel } from '../common/validate.js';
import { DatabaseService } from '../database/database.service.js';

export interface PostStats { views: number; likes: number; shares: number; comments: number }

@Injectable()
export class StatsService {
  constructor(private readonly db: DatabaseService) {}

  async forPost(slug: string): Promise<PostStats> {
    const [stats] = await this.db.rows<PostStats>(
      `SELECT COUNT(*) FILTER (WHERE kind = 'view')::int AS views,
              COUNT(*) FILTER (WHERE kind = 'like')::int AS likes,
              COUNT(*) FILTER (WHERE kind = 'share')::int AS shares,
              (SELECT COUNT(*)::int FROM blog_comments WHERE slug = $1 AND status = 'published') AS comments
       FROM blog_post_events WHERE slug = $1`,
      [slug]
    );
    return stats;
  }

  /** Counted once per visitor per UTC day. */
  recordView(slug: string, visitor: string): Promise<PostStats> {
    return this.record(slug, 'view', '', visitor, today());
  }

  /** One like per visitor, ever. */
  recordLike(slug: string, visitor: string): Promise<PostStats> {
    return this.record(slug, 'like', '', visitor, 'forever');
  }

  /** Counted once per visitor, per channel, per UTC day. */
  recordShare(slug: string, channel: ShareChannel, visitor: string): Promise<PostStats> {
    return this.record(slug, 'share', channel, visitor, today());
  }

  /** The table's unique constraint makes retries and double clicks harmless. */
  private async record(slug: string, kind: string, channel: string, visitor: string, bucket: string): Promise<PostStats> {
    await this.db.execute(
      `INSERT INTO blog_post_events (slug, kind, channel, visitor_hash, bucket, created_at) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT DO NOTHING`,
      [slug, kind, channel, visitor, bucket, new Date()]
    );
    return this.forPost(slug);
  }
}

/** The current UTC day, e.g. 2026-11-05. */
export function today(): string {
  return new Date().toISOString().slice(0, 10);
}
