import { ApiError } from './api-error.js';

const NAME_MAX = 60;
const BODY_MIN = 2;
const BODY_MAX = 1000;
export const SHARE_CHANNELS = ['copy', 'linkedin', 'x', 'native'] as const;
/** Where the résumé links are. */
export const RESUME_SOURCES = ['hero', 'footer', 'search'] as const;
export type ResumeSource = (typeof RESUME_SOURCES)[number];
export type ShareChannel = (typeof SHARE_CHANNELS)[number];

/** Post slugs are folder names under frontend/public/posts. */
export function isSlug(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(value);
}

export function requireSlug(value: unknown): string {
  if (!isSlug(value)) throw new ApiError(400, 'Invalid post slug.');
  return value;
}

/** Drops query and fragment, lowercases, trims a trailing slash, and accepts only short, plain paths. */
export function requireSitePath(value: unknown): string {
  if (typeof value !== 'string') throw new ApiError(400, 'Invalid path.');
  let path = value.split(/[?#]/)[0].toLowerCase();
  if (path.length > 1) path = path.replace(/\/+$/, '');
  const segments = path.split('/');
  const ok = /^\/[a-z0-9/_.-]{0,199}$/.test(path) && !path.includes('//') && segments.length <= 5 &&
    !segments.some(s => s === '.' || s === '..');
  if (!ok) throw new ApiError(400, 'Invalid path.');
  return path;
}

/** `/blog/{slug}` -> slug, and '' for any other page (including /blog/topic/…). */
export function blogSlug(path: string): string {
  const slug = path.startsWith('/blog/') ? path.slice('/blog/'.length) : '';
  return isSlug(slug) ? slug : '';
}

/** Trims, removes control characters, and collapses long runs of blank lines. */
function cleanText(input: string, keepNewlines: boolean): string {
  const text = input.replace(/\r\n?/g, '\n').replace(/\p{Cc}/gu, c => (keepNewlines && c === '\n' ? c : ''));
  return text.trim().replace(/\n{3,}/g, '\n\n');
}

/** Length in characters as people count them, so one emoji isn't two. Postgres counts the same way. */
function length(text: string): number {
  return [...text].length;
}

export function requireCommentName(value: string): string {
  const name = cleanText(value, false);
  if (!name || length(name) > NAME_MAX) throw new ApiError(400, `Name must be 1–${NAME_MAX} characters.`);
  return name;
}

export function requireCommentBody(value: string): string {
  const body = cleanText(value, true);
  if (length(body) < BODY_MIN || length(body) > BODY_MAX) throw new ApiError(400, `Comment must be ${BODY_MIN}–${BODY_MAX} characters.`);
  return body;
}

/** The optional form after a résumé download: any field may be blank, but not all of them. */
export function requireContact(body: Record<string, unknown>): { name: string; email: string; company: string; message: string } {
  const field = (key: string, label: string, max: number) => {
    const value = body[key] ?? '';
    if (typeof value !== 'string') throw new ApiError(400, `${label} must be text.`);
    const text = cleanText(value, key === 'message');
    if (length(text) > max) throw new ApiError(400, `${label} must be at most ${max} characters.`);
    return text;
  };
  const contact = { name: field('name', 'Name', NAME_MAX), email: field('email', 'Email', 254), company: field('company', 'Company', 100), message: field('message', 'Message', BODY_MAX) };
  if (contact.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)) throw new ApiError(400, 'Enter a valid email address, or leave it blank.');
  if (!Object.values(contact).some(Boolean)) throw new ApiError(400, 'Fill in at least one field.');
  return contact;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function requireId(value: unknown, kind: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new ApiError(400, `Invalid ${kind} id.`);
  return value.toLowerCase();
}

export function containsLink(text: string): boolean {
  return /https?:\/\/|www\.|href=|\[url/i.test(text);
}
