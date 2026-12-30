import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { InsightsService } from '../site/insights.service.js';

export const CLEANUP_TARGETS = ['ips', 'activity', 'rejected-comments'] as const;
export type CleanupTarget = (typeof CLEANUP_TARGETS)[number];

/** Which rows each cleanup covers. $1 is the cutoff time. */
const RULES: Record<CleanupTarget, { table: string; where: string }[]> = {
  ips: [{ table: 'visitor_networks', where: 'last_seen < $1' }],
  activity: [{ table: 'site_page_views', where: 'created_at < $1' }, { table: 'site_engagement', where: 'updated_at < $1' }],
  'rejected-comments': [{ table: 'blog_comments', where: "status = 'rejected' AND created_at < $1" }]
};

const TABLES: { name: string; time: string }[] = [
  { name: 'site_page_views', time: 'created_at' },
  { name: 'site_engagement', time: 'created_at' },
  { name: 'visitor_networks', time: 'first_seen' },
  { name: 'isps', time: 'created_at' },
  { name: 'blog_post_events', time: 'created_at' },
  { name: 'blog_comments', time: 'created_at' },
  { name: 'blog_posts', time: 'created_at' },
  { name: 'resume_downloads', time: 'created_at' },
  { name: 'resume_contacts', time: 'created_at' }
];

export interface TableStats { name: string; rows: number; bytes: number; oldest: Date | null }

/** Database size, and deleting old data by hand. */
@Injectable()
export class MaintenanceService {
  constructor(private readonly db: DatabaseService, private readonly insights: InsightsService) {}

  async report(): Promise<{ bytes: number; tables: TableStats[] }> {
    const [[{ bytes }], tables] = await Promise.all([
      this.db.rows<{ bytes: number }>('SELECT pg_database_size(current_database())::float8 AS bytes'),
      this.db.rows<TableStats>(TABLES.map(({ name, time }) =>
        `SELECT '${name}' AS name, COUNT(*)::int AS rows, pg_total_relation_size('${name}')::float8 AS bytes, MIN(${time}) AS oldest FROM ${name}`
      ).join(' UNION ALL '))
    ]);
    return { bytes, tables: tables.sort((a, b) => b.bytes - a.bytes || (a.name < b.name ? -1 : 1)) };
  }

  count(target: CleanupTarget, olderThanDays: number): Promise<number> {
    const counts = RULES[target].map(({ table, where }) => `(SELECT COUNT(*) FROM ${table} WHERE ${where})`);
    return this.total(`SELECT (${counts.join(' + ')})::int AS total`, olderThanDays);
  }

  /** One statement, so either every table is cleaned or none is. */
  async remove(target: CleanupTarget, olderThanDays: number): Promise<number> {
    const rules = RULES[target];
    const deletes = rules.map(({ table, where }, i) => `d${i} AS (DELETE FROM ${table} WHERE ${where} RETURNING 1)`);
    const counts = rules.map((_, i) => `(SELECT COUNT(*) FROM d${i})`);
    const removed = await this.total(`WITH ${deletes.join(', ')} SELECT (${counts.join(' + ')})::int AS total`, olderThanDays);
    this.insights.clear();
    return removed;
  }

  private async total(sql: string, olderThanDays: number): Promise<number> {
    const [{ total }] = await this.db.rows<{ total: number }>(sql, [new Date(Date.now() - olderThanDays * 86_400_000)]);
    return total;
  }
}
