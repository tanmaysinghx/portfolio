import { Injectable, Logger } from '@nestjs/common';
import type { Request } from 'express';
import { isIP } from 'node:net';
import { DatabaseService } from '../database/database.service.js';

export interface Network { ip: string; country: string; region: string; city: string; asn: number | null }

/** Records where visitors connect from. Location and network number come from Vercel's request headers. */
@Injectable()
export class NetworkService {
  private readonly logger = new Logger('Network');
  private readonly known = new Set<number>();

  constructor(private readonly db: DatabaseService) {}

  async record(request: Request, visitor: string): Promise<void> {
    const network = readNetwork(request);
    if (!network) return;
    await this.db.execute(
      `INSERT INTO visitor_networks (visitor_hash, ip, country, region, city, asn, first_seen, last_seen) VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
       ON CONFLICT (visitor_hash, ip) DO UPDATE
       SET country = EXCLUDED.country, region = EXCLUDED.region, city = EXCLUDED.city, asn = EXCLUDED.asn, last_seen = EXCLUDED.last_seen`,
      [visitor, network.ip, network.country, network.region, network.city, network.asn, new Date()]
    );
    if (network.asn) await this.learnIsp(network.asn);
  }

  /** Looks a provider's name up once, in Team Cymru's public DNS list of networks. Only the network number leaves the server, never an IP address. */
  private async learnIsp(asn: number): Promise<void> {
    if (this.known.has(asn)) return;
    this.known.add(asn); // also after a failure, so this instance doesn't retry on every request
    const found = await this.db.rows('SELECT 1 FROM isps WHERE asn = $1', [asn]);
    if (found.length) return;
    try {
      const url = `https://cloudflare-dns.com/dns-query?name=AS${asn}.asn.cymru.com&type=TXT`;
      const response = await fetch(url, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(2000) });
      const reply = await response.json() as { Answer?: { data: string }[] };
      const name = ispName((reply.Answer?.[0]?.data ?? '').replace(/"/g, ''));
      if (name) await this.db.execute('INSERT INTO isps (asn, name, created_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [asn, name, new Date()]);
    } catch (error) {
      this.logger.warn(`no name for AS${asn}: ${(error as Error).message}`);
    }
  }
}

/** Vercel overwrites these headers, so a visitor can't fake them in production. */
export function readNetwork(request: Pick<Request, 'headers' | 'socket'>): Network | null {
  const header = (name: string) => String(request.headers[name] ?? '');
  const ip = (header('x-real-ip') || header('x-forwarded-for').split(',')[0] || request.socket.remoteAddress || '').trim().replace(/^::ffff:/i, '');
  if (!isIP(ip)) return null;
  const asn = Number(header('x-vercel-ip-as-number'));
  return {
    ip,
    country: place(header('x-vercel-ip-country')),
    region: place(header('x-vercel-ip-country-region')),
    city: place(header('x-vercel-ip-city')),
    asn: Number.isSafeInteger(asn) && asn > 0 ? asn : null
  };
}

/** City names arrive URL-encoded. */
function place(value: string): string {
  try { value = decodeURIComponent(value); } catch { /* keep it as it came */ }
  return value.replace(/\p{Cc}/gu, '').slice(0, 100);
}

/** "24560 | IN | apnic | 2006-02-13 | AIRTEL-AS-AP - Bharti Airtel Ltd., IN" -> "Bharti Airtel Ltd." */
export function ispName(record: string): string {
  const full = (record.split('|')[4] ?? '').trim().replace(/, [A-Z]{2}$/, '');
  return full.slice(full.includes(' - ') ? full.indexOf(' - ') + 3 : 0).trim().slice(0, 120);
}
