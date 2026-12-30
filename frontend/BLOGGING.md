# Writing a blog post

Posts are Markdown files in git. Push them to `main` whenever they're ready, then choose when each goes live in `/admin` → **Posts**.

```
public/posts/
  my-new-post/          ← folder name = URL: /blog/my-new-post
    index.md
    cover.webp          ← images live next to the post
    architecture.png
```

## 1. Frontmatter

```markdown
---
title: Moving AIG's quote flow off JSF
description: One or two sentences for the blog list, search and link previews.
date: 2026-11-02           # leave out to publish from /admin; with a date, a new post is live as soon as you push
updated: 2026-11-10        # optional
tags: [angular, migration] # lowercase-with-dashes; each tag is a page at /blog/topic/<tag>
cover: cover.webp          # optional; relative to the post folder or an absolute /path
ogImage: cover.png         # optional; link-preview image (PNG/JPG; SVG covers fall back to a same-named .png)
coverAlt: Old JSF screen next to the new Angular one
featured: true             # optional; pins and tints the post on /blog for 20 days after publishing, then it sorts normally
draft: true                # optional; visible in `npm start`, never deployed
---
```

Posts also get a "New" badge on /blog for 2 days after publishing, with nothing to set.

## 2. What you can put in the body

| You write | You get |
| --- | --- |
| `![Alt](diagram.png "Caption")` | Figure with caption, click to zoom |
| ` ```mermaid ` block | Flowchart / sequence / ER / state diagram ([syntax](https://mermaid.js.org/intro/)) |
| ` ```chart ` block with Chart.js JSON | Interactive chart in the site palette, plus a "View data" table |
| ` ```sim ` block with `fan-out`, `stampede` or `tatkal` | Playable simulation (code in `src/app/features/blog/sims/`; add new names to `SIMS` in `markdown.ts`) |
| ` ```youtube ` block: URL, then optional caption line | Click-to-play video (privacy-enhanced embed) |
| `> [!NOTE]` / `[!TIP]` / `[!IMPORTANT]` / `[!WARNING]` / `[!CAUTION]` | Coloured callout box |
| ` ```java ` (any language) | Highlighted code with a Copy button |
| `## Heading` / `### Heading` | Entry in the "On this page" sidebar |

`public/posts/hello-blog/index.md` (a draft) shows every block in use. Copy from it.

## 3. Preview and publish

```bash
npm start                      # http://localhost:4200/blog, drafts included
git add public/posts/my-new-post
git commit -m "post: my new post"
git push                       # the post appears in /admin → Posts, not on the blog
```

Then open `/admin` → **Posts** and press **Publish**. That dates the post now and rebuilds the site, which usually
takes a few minutes. **Take down** removes it again; afterwards **Put back** restores it with its old date and
**Publish as new** gives it a new one.

- The database decides what's live in production. After a post's first push, its frontmatter `date` is ignored there.
- Unpublished posts are left out of the deployed site, and links to them from live posts become plain text.
  They are still readable on GitHub if the repository is public.
- Local and CI builds don't use the database: they include posts that have a `date`. `npm start` shows everything.
- Rebuilding needs `DEPLOY_HOOK_URL` in Vercel (Settings → Git → Deploy Hooks, branch `main`). Without it, changes
  are saved and show after the next push.

## Topics

Every tag gets its own page, such as `/blog/topic/system-design`. Names and descriptions live in
`src/app/features/blog/topics.ts`. A new tag works without an entry there, but a good description helps
the page rank. Once a topic has two posts, it's linked from `/blog` and added to the sitemap. Until then
its page is marked `noindex`, because a list of one post looks like thin content to search engines.

Reuse an existing tag before inventing a new one.

## Views, likes, shares and comments

All four are served by the NestJS API in [`../backend`](../backend/README.md), stored in Postgres. The
browser calls the site's own `/api`, where Vercel runs it as a function. The endpoints are listed in the backend README.

**Analytics** (`AnalyticsService`) sends one page view per route and *active* time. Time counts only
while the tab is visible and the reader has done something in the last 30 seconds. It's sent every
30 s, and with `sendBeacon` when the tab is hidden. No third parties are involved, and Do Not Track
or Global Privacy Control turn it off. On `/blog`, the stats strip (site views, visitors, likes,
reading time) and the **Most read** section (top 3 by readers; the featured card is unchanged and
isn't repeated) come from `/api/insights`. Both render only when that call succeeds.

**Local development:** run `npm run dev` in `../backend`, then `npm start` here. Without the backend,
reactions show their offline state.

**When the API is down** the article is unaffected. Counts show "—" (never a fake 0), a small
Retry link appears, comments show a retry state, the reader's comment draft stays on their device,
and share buttons still work. After one failed call the page stops calling the API for 30 seconds
(Retry overrides this), so readers never wait on repeated timeouts. Every response is validated,
so a 404, a 503, a timeout or an HTML page all count as "unavailable".

**Comments** are plain text. Name ≤ 60 characters, comment 2–1000. `website` is a honeypot: if a
bot fills it, the API pretends to accept the comment and drops it. By default comments
containing links are held as `pending` (see `COMMENT_MODERATION` in the backend); approve them
with the admin API described in the backend README.

## Google and link previews

`npm run build` (and so every Vercel deploy) runs `scripts/prerender-blog.mjs`, which writes static HTML
for `/blog` and each post with its title, description, canonical URL, Open Graph/Twitter tags and
JSON-LD, plus `sitemap.xml`, `robots.txt` and `rss.xml`. Nothing to do per post, but:

- **Write a good `description`.** It's the grey text under your link in Google (aim for 120–160 characters).
- **SVG cover?** Add a `cover.png` next to it (1200×630). LinkedIn, X and WhatsApp can't show SVG.
- **Different domain?** Set `SITE_URL` in Vercel's environment variables (defaults to `https://www.tanmaysinghx.com`).

One-time setup so Google finds the site sooner:

1. Open [Google Search Console](https://search.google.com/search-console) → **Add property** → **Domain** → `tanmaysinghx.com`.
2. Add the TXT record it gives you at your DNS provider (or Vercel → Domains if Vercel manages DNS).
3. **Sitemaps** → submit `sitemap.xml`.
4. For a new post, paste its URL into **URL inspection** → **Request indexing** to skip the wait.
