import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

const PAGE_SIZE = 25;
const PAGES_PER_VISITOR = 50;
const CHART_DAYS = 30;

export interface VisitorNetwork { ip: string; country: string; region: string; city: string; isp: string; lastSeen: Date }
export interface VisitorPage { path: string; days: number; seconds: number }
export interface Visitor {
  /** The start of the visitor's hash: enough to tell people apart. */
  id: string; firstSeen: Date; lastSeen: Date; pageViews: number; seconds: number; resumeDownloads: number;
  /** Most recent first. Empty for visits from before addresses were recorded, or after a cleanup. */
  networks: VisitorNetwork[];
  /** Most time first. */
  pages: VisitorPage[];
}

/** Who visited, from where, and what they read. Only for the signed-in dashboard. */
@Injectable()
export class VisitorsService {
  constructor(private readonly db: DatabaseService) {}

  async list(page: number, slug: string): Promise<{ visitors: Visitor[]; total: number; page: number; pageSize: number }> {
    const path = slug ? `/blog/${slug}` : '';
    const rows = await this.db.rows<Omit<Visitor, 'id' | 'networks' | 'pages'> & { hash: string }>(
      `WITH activity AS (
         SELECT visitor_hash, path, 1 AS views, 0 AS seconds, created_at AS first, created_at AS last FROM site_page_views
         UNION ALL
         SELECT visitor_hash, path, 0, seconds, created_at, updated_at FROM site_engagement
       )
       SELECT visitor_hash AS hash, MIN(first) AS "firstSeen", MAX(last) AS "lastSeen", SUM(views)::int AS "pageViews", SUM(seconds)::float8 AS seconds,
              (SELECT COUNT(*)::int FROM resume_downloads r WHERE r.visitor_hash = activity.visitor_hash) AS "resumeDownloads"
       FROM activity GROUP BY visitor_hash HAVING $1 = '' OR bool_or(path = $1)
       ORDER BY MAX(last) DESC, visitor_hash LIMIT $2 OFFSET $3`,
      [path, PAGE_SIZE, (page - 1) * PAGE_SIZE]
    );
    const hashes = rows.map(row => row.hash);
    const [[{ total }], networks, pages] = await Promise.all([
      this.db.rows<{ total: number }>(
        `SELECT COUNT(*)::int AS total FROM (
           SELECT visitor_hash FROM site_page_views WHERE $1 = '' OR path = $1
           UNION SELECT visitor_hash FROM site_engagement WHERE $1 = '' OR path = $1) people`,
        [path]
      ),
      this.db.rows<VisitorNetwork & { hash: string }>(
        `SELECT visitor_hash AS hash, ip, country, region, city, COALESCE(isps.name, 'AS' || asn, '') AS isp, last_seen AS "lastSeen"
         FROM visitor_networks LEFT JOIN isps USING (asn) WHERE visitor_hash = ANY($1) ORDER BY last_seen DESC`,
        [hashes]
      ),
      this.db.rows<VisitorPage & { hash: string }>(
        `SELECT visitor_hash AS hash, path, COUNT(DISTINCT bucket)::int AS days, SUM(seconds)::float8 AS seconds FROM (
           SELECT visitor_hash, path, bucket, 0 AS seconds FROM site_page_views WHERE visitor_hash = ANY($1)
           UNION ALL SELECT visitor_hash, path, bucket, seconds FROM site_engagement WHERE visitor_hash = ANY($1)) visits
         GROUP BY visitor_hash, path ORDER BY SUM(seconds) DESC, path`,
        [hashes]
      )
    ]);
    const of = <T extends { hash: string }>(items: T[], hash: string) => items.filter(i => i.hash === hash).map(({ hash: _, ...rest }) => rest);
    const visitors = rows.map(({ hash, ...row }) => ({
      id: hash.slice(0, 10), ...row, networks: of(networks, hash), pages: of(pages, hash).slice(0, PAGES_PER_VISITOR)
    }));
    return { visitors, total, page, pageSize: PAGE_SIZE };
  }

  /** Page views and visitors for each of the last 30 UTC days, oldest first, including quiet days. */
  async daily(): Promise<{ day: string; pageViews: number; visitors: number }[]> {
    const days = Array.from({ length: CHART_DAYS }, (_, i) => new Date(Date.now() - (CHART_DAYS - 1 - i) * 86_400_000).toISOString().slice(0, 10));
    const rows = await this.db.rows<{ day: string; pageViews: number; visitors: number }>(
      `SELECT bucket AS day, COUNT(*)::int AS "pageViews", COUNT(DISTINCT visitor_hash)::int AS visitors
       FROM site_page_views WHERE bucket >= $1 GROUP BY bucket`,
      [days[0]]
    );
    const found = new Map(rows.map(row => [row.day, row]));
    return days.map(day => found.get(day) ?? { day, pageViews: 0, visitors: 0 });
  }
}
