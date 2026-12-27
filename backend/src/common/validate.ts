import { ApiError } from './api-error.js';

export const NAME_MAX = 60;
export const BODY_MIN = 2;
export const BODY_MAX = 1000;
export const SHARE_CHANNELS = ['copy', 'linkedin', 'x', 'native'] as const;
export type ShareChannel = (typeof SHARE_CHANNELS)[number];

/** Post slugs are folder names under frontend/public/posts. */
export function isSlug(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(value);
}

export function requireSlug(value: unknown): string {
  if (!isSlug(value)) throw new ApiError(400, 'invalid slug');
  return value;
}

/** Drops query and fragment, lowercases, trims a trailing slash, and accepts only short, plain paths. */
export function requireSitePath(value: unknown): string {
  if (typeof value !== 'string') throw new ApiError(400, 'invalid path');
  let path = value.split(/[?#]/)[0].toLowerCase();
  if (path.length > 1) path = path.replace(/\/+$/, '');
  const segments = path.split('/');
  const ok = /^\/[a-z0-9/_.-]{0,199}$/.test(path) && !path.includes('//') && segments.length <= 5 &&
    !segments.some(s => s === '.' || s === '..');
  if (!ok) throw new ApiError(400, 'invalid path');
  return path;
}

/** `/blog/{slug}` -> slug, and '' for any other page (including /blog/topic/…). */
export function blogSlug(path: string): string {
  const slug = path.startsWith('/blog/') ? path.slice('/blog/'.length) : '';
  return isSlug(slug) ? slug : '';
}

/** Trims, removes control characters, and collapses long runs of blank lines. */
export function cleanText(input: string, keepNewlines: boolean): string {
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

export function containsLink(text: string): boolean {
  return /https?:\/\/|www\.|href=|\[url/i.test(text);
}
