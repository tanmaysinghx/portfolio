import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { ApiError } from '../common/api-error.js';
import { containsLink } from '../common/validate.js';
import { CONFIG, type Config } from '../config.js';
import { DatabaseService } from '../database/database.service.js';

export type CommentStatus = 'pending' | 'published' | 'rejected';
export interface Comment { id: string; name: string; body: string; createdAt: Date }
export interface ModerationComment extends Comment { slug: string; status: CommentStatus }

const COLUMNS = 'id, slug, author_name AS name, body, status, created_at AS "createdAt"';
/** Sorts before every real id. */
const NIL_UUID = '00000000-0000-0000-0000-000000000000';
const MAX_PER_POST = 500;
const BURST_WINDOW_S = 600;
const BURST_LIMIT = 3;
const DAILY_LIMIT = 20;

@Injectable()
export class CommentsService {
  private readonly logger = new Logger('Comments');

  constructor(private readonly db: DatabaseService, @Inject(CONFIG) private readonly config: Config) {}

  /** Published comments, oldest first. */
  listPublished(slug: string): Promise<Comment[]> {
    return this.db.rows<Comment>(
      `SELECT id, author_name AS name, body, created_at AS "createdAt" FROM blog_comments
       WHERE slug = $1 AND status = 'published' ORDER BY id LIMIT ${MAX_PER_POST}`,
      [slug]
    );
  }

  async create(slug: string, name: string, body: string, visitor: string): Promise<{ comment: Comment; status: 'published' | 'pending' }> {
    const now = new Date();
    const burstStart = new Date(now.getTime() - BURST_WINDOW_S * 1000);

    // A retried submit (double click, flaky network) returns the original comment.
    const [duplicate] = await this.db.rows<ModerationComment>(
      `SELECT ${COLUMNS} FROM blog_comments WHERE visitor_hash = $1 AND slug = $2 AND body = $3 AND created_at > $4 LIMIT 1`,
      [visitor, slug, body, burstStart]
    );
    if (duplicate) {
      const { id, name: author, body: text, createdAt, status } = duplicate;
      // Rejected comments look pending to their author, so spammers learn nothing.
      return { comment: { id, name: author, body: text, createdAt }, status: status === 'published' ? 'published' : 'pending' };
    }

    const [{ burst, daily }] = await this.db.rows<{ burst: number; daily: number }>(
      `SELECT COUNT(*) FILTER (WHERE created_at > $1)::int AS burst, COUNT(*)::int AS daily
       FROM blog_comments WHERE visitor_hash = $2 AND created_at > $3`,
      [burstStart, visitor, new Date(now.getTime() - 86_400_000)]
    );
    if (burst >= BURST_LIMIT || daily >= DAILY_LIMIT) {
      throw new ApiError(429, 'You’ve posted a few comments in a row. Please wait a few minutes.', burst >= BURST_LIMIT ? BURST_WINDOW_S : 3600);
    }

    const { moderation } = this.config;
    const held = moderation === 'all' || (moderation === 'links' && (containsLink(body) || containsLink(name)));
    const status = held ? 'pending' : 'published';
    const id = uuidv7(now.getTime());
    await this.db.execute(
      `INSERT INTO blog_comments (id, slug, author_name, body, status, visitor_hash, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $7)`,
      [id, slug, name, body, status, visitor, now]
    );
    this.logger.log(`comment ${id} on ${slug}: ${status}`);
    return { comment: { id, name, body, createdAt: now }, status };
  }

  /** One page of the moderation queue. `after` is the last id of the previous page. */
  async listForReview(status: CommentStatus, slug: string, limit: number, after: string) {
    const rows = await this.db.rows<ModerationComment>(
      `SELECT ${COLUMNS} FROM blog_comments WHERE status = $1 AND ($2 = '' OR slug = $2) AND id > $3 ORDER BY id LIMIT $4`,
      [status, slug, after || NIL_UUID, limit + 1]
    );
    const comments = rows.slice(0, limit);
    return { comments, nextCursor: rows.length > limit ? comments[comments.length - 1].id : null };
  }

  /** False when there is no such comment. */
  async setStatus(id: string, status: CommentStatus): Promise<boolean> {
    return (await this.db.execute('UPDATE blog_comments SET status = $1, updated_at = $2 WHERE id = $3', [status, new Date(), id])) > 0;
  }

  /** False when there is no such comment. */
  async remove(id: string): Promise<boolean> {
    return (await this.db.execute('DELETE FROM blog_comments WHERE id = $1', [id])) > 0;
  }
}

/** A UUID that starts with the time, so sorting by id also sorts by creation time. */
export function uuidv7(timestamp: number): string {
  const bytes = randomBytes(16);
  bytes.writeUIntBE(timestamp, 0, 6);
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return bytes.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
