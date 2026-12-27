import { Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { CONFIG, type Config } from '../config.js';
import { readCookie, setCookie } from './cookies.js';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const COOKIE = 'visitor_id';

const ONE_YEAR_S = 31_536_000;

/** Do Not Track and Global Privacy Control are respected even if a client ignores them. */
export function optedOut(request: Request): boolean {
  return request.headers['dnt'] === '1' || request.headers['sec-gpc'] === '1';
}

/** Knows a visitor only by a random cookie. The database stores a salted hash of it, never the id. */
@Injectable()
export class VisitorService {
  constructor(@Inject(CONFIG) private readonly config: Config) {}

  /** The visitor's hash, setting the cookie first if they are new. */
  identify(request: Request, response: Response): string {
    const current = readCookie(request, COOKIE);
    if (current && UUID_V4.test(current)) return this.hash(current);
    const id = randomUUID();
    setCookie(request, response, `${COOKIE}=${id}; SameSite=Lax; Path=/api; Max-Age=${ONE_YEAR_S}`);
    return this.hash(id);
  }


  hash(id: string): string {
    return createHash('sha256').update(`${this.config.visitorHashSalt}:${id.toLowerCase()}`).digest('hex');
  }
}
