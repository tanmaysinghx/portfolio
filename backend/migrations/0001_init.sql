-- Reactions: one row per (post, visitor, kind, channel, bucket). The unique constraint makes
-- retries and double clicks harmless.
--   view  -> bucket = UTC day ("2026-11-05"), so a visitor counts once per post per day
--   like  -> bucket = "forever", so a visitor can like a post once
--   share -> bucket = UTC day, per channel
CREATE TABLE blog_post_events (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug         text NOT NULL,
    kind         text NOT NULL CHECK (kind IN ('view', 'like', 'share')),
    channel      text NOT NULL DEFAULT '',
    visitor_hash text NOT NULL,
    bucket       text NOT NULL,
    created_at   timestamptz(3) NOT NULL,
    UNIQUE (slug, kind, channel, visitor_hash, bucket)
);

-- Ids are UUIDv7, so ordering by id is ordering by creation time.
CREATE TABLE blog_comments (
    id           uuid PRIMARY KEY,
    slug         text NOT NULL,
    author_name  varchar(60) NOT NULL,
    body         varchar(1000) NOT NULL,
    status       text NOT NULL CHECK (status IN ('pending', 'published', 'rejected')),
    visitor_hash text NOT NULL,
    created_at   timestamptz(3) NOT NULL,
    updated_at   timestamptz(3) NOT NULL
);
CREATE INDEX blog_comments_slug_status ON blog_comments (slug, status, id);
CREATE INDEX blog_comments_status ON blog_comments (status, id);
CREATE INDEX blog_comments_visitor ON blog_comments (visitor_hash, created_at);

-- Site-wide page views: one row per (path, visitor, UTC day), so refreshes don't inflate counts.
CREATE TABLE site_page_views (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    path         text NOT NULL,
    visitor_hash text NOT NULL,
    bucket       text NOT NULL,
    created_at   timestamptz(3) NOT NULL,
    UNIQUE (path, visitor_hash, bucket)
);

-- Active seconds a visitor spent on a path on a UTC day. Heartbeats add to the row.
-- slug is set for blog posts (/blog/{slug}) so reading time can be ranked per post.
CREATE TABLE site_engagement (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    path         text NOT NULL,
    slug         text NOT NULL DEFAULT '',
    visitor_hash text NOT NULL,
    bucket       text NOT NULL,
    seconds      integer NOT NULL,
    created_at   timestamptz(3) NOT NULL,
    updated_at   timestamptz(3) NOT NULL,
    UNIQUE (path, visitor_hash, bucket)
);
CREATE INDEX site_engagement_slug ON site_engagement (slug);
