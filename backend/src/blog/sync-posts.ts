import { loadConfig } from '../config.js';
import { DatabaseService } from '../database/database.service.js';
import { PostsService, type RepoPost } from './posts.service.js';

const ATTEMPTS = 3;

/** Used by frontend/scripts/build-blog.mjs in production builds. A failure stops the build, so the current site stays up. */
export async function syncPosts(posts: RepoPost[]): Promise<{ slug: string; publishedAt: Date }[]> {
  const config = loadConfig();
  const db = new DatabaseService(config);
  try {
    // A sleeping database can miss the first connection.
    for (let attempt = 1; ; attempt++) {
      try { return await new PostsService(db, config).sync(posts); }
      catch (error) { if (attempt === ATTEMPTS) throw error; }
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  } finally {
    await db.onApplicationShutdown();
  }
}
