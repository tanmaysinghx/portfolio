-- Which posts are live, and since when. The text stays in git (frontend/public/posts); each production
-- build adds and updates rows from there, and /admin changes only `live` and `published_at`.
CREATE TABLE blog_posts (
    slug            text PRIMARY KEY,
    title           text NOT NULL,
    description     text NOT NULL,
    reading_minutes integer NOT NULL,
    live            boolean NOT NULL,
    -- Kept after a post is taken down, so it can go back with its old date.
    published_at    timestamptz(3),
    -- False once the post's folder is gone from git.
    in_repo         boolean NOT NULL DEFAULT true,
    created_at      timestamptz(3) NOT NULL,
    CHECK (NOT live OR published_at IS NOT NULL)
);
