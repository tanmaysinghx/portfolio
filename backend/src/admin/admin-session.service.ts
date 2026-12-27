import { Inject, Injectable } from '@nestjs/common';
import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ApiError } from '../common/api-error.js';
import { CONFIG, type Config } from '../config.js';

const EMAIL = 'tanmaysinghx@gmail.com';
/** Used only until ADMIN_PASSWORD_HASH is set. This repo is public, so set it. */
const OLD_PASSWORD_HASH = Buffer.from('ccf8edb47c5865351faf5d491b2f4aae0c343ab273ea0b052079d94a55c47e2c407ad7306a5b742e0e328bfbb1bb253e25749029c78d8439670274a7bf768267', 'hex');
const OLD_PASSWORD_SALT = 'selfie-admin-v1';
export const SESSION_SECONDS = 8 * 60 * 60;
/** Per function instance, across all callers. */
const ATTEMPTS_PER_MINUTE = 10;

const derive = promisify<string, string, number, Buffer>(scrypt);

/** Password check and signed session tokens for the /admin dashboard. */
@Injectable()
export class AdminSessionService {
  private attempts: number[] = [];

  constructor(@Inject(CONFIG) private readonly config: Config) {}

  /** Returns a session token, or throws 401 or 429. */
  async login(email: unknown, password: unknown): Promise<string> {
    const invalid = new ApiError(401, 'Invalid email or password.');
    if (typeof email !== 'string' || typeof password !== 'string' || password.length > 256) throw invalid;
    // Slows guessing, and caps the memory that password hashing can use.
    const now = Date.now();
    this.attempts = this.attempts.filter(at => at > now - 60_000);
    if (this.attempts.length >= ATTEMPTS_PER_MINUTE) throw new ApiError(429, 'Too many sign-in attempts. Try again in a minute.', 60);
    this.attempts.push(now);

    const [salt, stored] = this.config.adminPasswordHash?.split(':') ?? [];
    const hash = await derive(password, salt ?? OLD_PASSWORD_SALT, 64);
    if (!timingSafeEqual(hash, stored ? Buffer.from(stored, 'hex') : OLD_PASSWORD_HASH) || email.trim().toLowerCase() !== EMAIL) throw invalid;
    return this.issue(Math.floor(now / 1000) + SESSION_SECONDS);
  }

  issue(expires: number): string {
    const value = `${expires}.${randomBytes(16).toString('hex')}`;
    return `${value}.${this.sign(value)}`;
  }

  verify(token: string | undefined): boolean {
    const match = token?.match(/^((\d{1,12})\.[a-f0-9]{32})\.([a-f0-9]{64})$/);
    if (!match) return false;
    const [, value, expires, signature] = match;
    return Number(expires) > Date.now() / 1000 && timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(this.sign(value), 'hex'));
  }

  private sign(value: string): string {
    return createHmac('sha256', this.config.sessionSecret).update(`admin-session:${value}`).digest('hex');
  }
}
