import { Injectable } from '@nestjs/common';
import { blogSlug } from '../common/validate.js';
import { today } from '../blog/stats.service.js';
import { DatabaseService } from '../database/database.service.js';

/** One visitor can't add more than this to one path in a day. */
const MAX_DAILY_SECONDS = 4 * 3600;

@Injectable()
export class TrackingService {
  constructor(private readonly db: DatabaseService) {}

  /** Counted once per visitor, per path, per UTC day. */
  async pageView(path: string, visitor: string): Promise<void> {
    await this.db.execute(
      'INSERT INTO site_page_views (path, visitor_hash, bucket, created_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
      [path, visitor, today(), new Date()]
    );
  }

  /** Adds active seconds to the visitor's day on this path. */
  async engagement(path: string, seconds: number, visitor: string): Promise<void> {
    const now = new Date();
    await this.db.execute(
      `INSERT INTO site_engagement (path, slug, visitor_hash, bucket, seconds, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $6)
       ON CONFLICT (path, visitor_hash, bucket) DO UPDATE
       SET seconds = LEAST(site_engagement.seconds + EXCLUDED.seconds, $7), updated_at = EXCLUDED.updated_at`,
      [path, blogSlug(path), visitor, today(), seconds, now, MAX_DAILY_SECONDS]
    );
  }
}
