import { Inject, Injectable, Logger } from '@nestjs/common';
import { CONFIG, type Config } from '../config.js';
import { DatabaseService } from '../database/database.service.js';

/** A post as the build finds it in git. */
export interface RepoPost { slug: string; title: string; description: string; readingMinutes: number; date?: string }
export interface ManagedPost { slug: string; title: string; description: string; readingMinutes: number; live: boolean; publishedAt: Date | null }
/** `off` means DEPLOY_HOOK_URL isn't set. */
export type DeployResult = 'started' | 'failed' | 'off';

const COLUMNS = 'slug, title, description, reading_minutes AS "readingMinutes", live, published_at AS "publishedAt"';

/** Decides which posts are live. The site is static, so a change shows once a new build is deployed. */
@Injectable()
export class PostsService {
  private readonly logger = new Logger('Posts');

  constructor(private readonly db: DatabaseService, @Inject(CONFIG) private readonly config: Pick<Config, 'deployHookUrl'>) {}

  /** Posts waiting to be published first, then live ones, newest first. */
  list(): Promise<ManagedPost[]> {
    return this.db.rows<ManagedPost>(`SELECT ${COLUMNS} FROM blog_posts WHERE in_repo ORDER BY live, published_at DESC NULLS FIRST, title`);
  }

  /** Dates the post now, unless `keepDate` asks for the date it had before. Publishing a live post changes nothing. */
  async publish(slug: string, keepDate: boolean): Promise<ManagedPost | undefined> {
    const [post] = await this.db.rows<ManagedPost>(
      `UPDATE blog_posts SET live = true,
         published_at = CASE WHEN live OR ($2 = 'keep' AND published_at IS NOT NULL) THEN published_at ELSE $3::timestamptz END
       WHERE slug = $1 AND in_repo RETURNING ${COLUMNS}`,
      [slug, keepDate ? 'keep' : 'now', new Date()]
    );
    return post;
  }

  async unpublish(slug: string): Promise<ManagedPost | undefined> {
    const [post] = await this.db.rows<ManagedPost>(`UPDATE blog_posts SET live = false WHERE slug = $1 AND in_repo RETURNING ${COLUMNS}`, [slug]);
    return post;
  }

  /**
   * Called by the build. Records the posts in git and returns the live ones. A post seen for the first
   * time waits for /admin, unless its frontmatter has a date: then it is live from that date.
   */
  async sync(posts: RepoPost[]): Promise<{ slug: string; publishedAt: Date }[]> {
    await this.db.execute(
      `INSERT INTO blog_posts (slug, title, description, reading_minutes, live, published_at, created_at)
       SELECT slug, title, description, "readingMinutes", date IS NOT NULL, (date || 'T00:00:00Z')::timestamptz, $2
       FROM jsonb_to_recordset($1::jsonb) AS post (slug text, title text, description text, "readingMinutes" int, date text)
       ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description, reading_minutes = EXCLUDED.reading_minutes`,
      [JSON.stringify(posts), new Date()]
    );
    await this.db.execute('UPDATE blog_posts SET in_repo = (slug = ANY($1)) WHERE in_repo <> (slug = ANY($1))', [posts.map(post => post.slug)]);
    return this.db.rows('SELECT slug, published_at AS "publishedAt" FROM blog_posts WHERE live AND in_repo');
  }

  /** Asks Vercel to rebuild the site. */
  async deploy(): Promise<DeployResult> {
    if (!this.config.deployHookUrl) return 'off';
    try {
      const response = await fetch(this.config.deployHookUrl, { method: 'POST', signal: AbortSignal.timeout(5000) });
      if (response.ok) return 'started';
      this.logger.error(`deploy hook answered ${response.status}`);
    } catch (error) {
      this.logger.error(`deploy hook failed: ${(error as Error).name}`); // the message could contain the secret URL
    }
    return 'failed';
  }
}
