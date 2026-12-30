// Also loaded by scripts/prerender-blog.mjs, so this file must not import anything.

export interface Topic { tag: string; name: string; description: string; count: number }

/** Topics with fewer posts than this get a page, but aren't promoted or indexed by search engines. */
export const MIN_POSTS_TO_PROMOTE = 2;

/** Names the tag alone can't produce. Other tags are title-cased: "system-design" -> "System Design". */
const NAMES: Record<string, string> = {
  aws: 'AWS', cdn: 'CDN', ffmpeg: 'FFmpeg', golang: 'Go', jvm: 'JVM', 'case-study': 'Case Studies'
};

/** Shown under the heading and in search results. Topics without one get a generic sentence. */
const DESCRIPTIONS: Record<string, string> = {
  'system-design': 'How large systems are put together: the trade-offs, the diagrams, and what breaks first when millions of people arrive at once.',
  scalability: 'What happens when a crowd arrives, and the queues, caches and limits that keep a system standing.',
  'how-systems-die': 'A series on real failure modes: one bad line, one expired cache key, one busy minute, and how to design around them.',
  java: 'Java from the bytecode up: how the JVM runs your code, building with it, and when teams move away from it.',
  jvm: 'Inside the JVM: class loading, bytecode, JIT compilation and garbage collection.',
  'case-study': 'Close readings of how real companies built, scaled or rewrote the systems behind their products.',
  streaming: 'Video streaming end to end: encoding, HLS, CDNs and live events with millions of viewers.',
  cdn: 'How content delivery networks work: finding a nearby server, caching, purging, and keeping private pages private.',
  caching: 'Keeping copies close and correct: cache keys, expiry, purging, and what happens when a cache forgets.',
  video: 'How video gets from a file to your screen: compression, playlists, protection and the small tricks in every player.',
  networking: 'What happens between your device and the server: DNS, routing, QUIC and the cost of distance.',
  ticketing: 'Selling a fixed number of seats to far too many people at once, without selling any of them twice.',
  'distributed-systems': 'Many machines acting as one: messaging, ordering, location data and partial failure.',
  architecture: 'End-to-end architectures, from first principles to the services you would actually deploy.',
  'food-delivery': 'The systems behind food delivery apps: kitchen predictions, dispatch and live tracking.',
  'product-engineering': 'Where engineering meets the product: why an app behaves the way it does.',
  aws: 'Building on AWS, and lessons from how Amazon builds AWS itself.'
};

export function topicName(tag: string): string {
  return NAMES[tag] ?? tag.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

export function topicDescription(tag: string): string {
  return DESCRIPTIONS[tag] ?? `Posts about ${topicName(tag)} by Tanmay Singh.`;
}

/** Every topic in use, most posts first. */
export function listTopics(posts: readonly { tags: readonly string[] }[]): Topic[] {
  const counts = new Map<string, number>();
  for (const tag of posts.flatMap(post => [...new Set(post.tags)])) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts]
    .map(([tag, count]) => ({ tag, count, name: topicName(tag), description: topicDescription(tag) }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
