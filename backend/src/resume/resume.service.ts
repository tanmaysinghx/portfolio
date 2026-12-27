import { Injectable } from '@nestjs/common';
import { uuidv7 } from '../blog/comments.service.js';
import { ApiError } from '../common/api-error.js';
import type { ResumeSource } from '../common/validate.js';
import { DatabaseService } from '../database/database.service.js';

export interface ContactDetails { name: string; email: string; company: string; message: string }
export interface ResumeReport {
  downloads: number; people: number;
  sources: { source: string; downloads: number }[];
  contacts: (ContactDetails & { id: string; createdAt: Date })[];
}

const DAILY_CONTACTS = 5;
const MAX_LISTED = 200;

/** Résumé downloads, and the details people choose to leave afterwards. */
@Injectable()
export class ResumeService {
  constructor(private readonly db: DatabaseService) {}

  async recordDownload(source: ResumeSource, visitor: string): Promise<void> {
    await this.db.execute('INSERT INTO resume_downloads (source, visitor_hash, created_at) VALUES ($1, $2, $3)', [source, visitor, new Date()]);
  }

  async saveContact(details: ContactDetails, visitor: string): Promise<void> {
    const now = new Date();
    const [{ recent }] = await this.db.rows<{ recent: number }>(
      'SELECT COUNT(*)::int AS recent FROM resume_contacts WHERE visitor_hash = $1 AND created_at > $2',
      [visitor, new Date(now.getTime() - 86_400_000)]
    );
    if (recent >= DAILY_CONTACTS) throw new ApiError(429, 'You’ve already sent your details. Thank you.', 3600);
    await this.db.execute(
      'INSERT INTO resume_contacts (id, name, email, company, message, visitor_hash, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
      [uuidv7(now.getTime()), details.name, details.email, details.company, details.message, visitor, now]
    );
  }

  /** Newest contacts first. */
  async report(): Promise<ResumeReport> {
    const [[totals], sources, contacts] = await Promise.all([
      this.db.rows<{ downloads: number; people: number }>('SELECT COUNT(*)::int AS downloads, COUNT(DISTINCT visitor_hash)::int AS people FROM resume_downloads'),
      this.db.rows<{ source: string; downloads: number }>('SELECT source, COUNT(*)::int AS downloads FROM resume_downloads GROUP BY source ORDER BY 2 DESC, 1'),
      this.db.rows<ResumeReport['contacts'][number]>(
        `SELECT id, name, email, company, message, created_at AS "createdAt" FROM resume_contacts ORDER BY id DESC LIMIT ${MAX_LISTED}`
      )
    ]);
    return { ...totals, sources, contacts };
  }

  /** False when there is no such contact. */
  async removeContact(id: string): Promise<boolean> {
    return (await this.db.execute('DELETE FROM resume_contacts WHERE id = $1', [id])) > 0;
  }
}
