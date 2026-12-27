# portfolio frontend

The Angular 21 site behind [tanmaysinghx.com](https://www.tanmaysinghx.com). For setup and deployment, start with the [project README](../README.md).

## Commands

| Command | What it does |
| --- | --- |
| `npm start` | Dev server on `http://localhost:4200`, with drafts; sends `/api` to the backend |
| `npm run build` | Production build, then prerenders the pages, sitemap and RSS feed |
| `npm test` | Unit tests (Vitest) |
| `npm run blog` | Rebuilds `public/posts/index.json`, drafts included |

## Layout

```text
public/data/         Portfolio content as JSON
public/posts/        Blog posts, one folder each
scripts/             Blog index, prerendering
src/app/core/        Header, footer, search, shared services
src/app/features/    home, blog, admin, sudoku, not-found
_template-archive/   Unused sections from the original template
```

## How `/api` reaches the backend

The site always calls its own `/api`. In production, that is the NestJS backend running as a Vercel function in the same project.

Locally, `proxy.api.cjs` forwards it to `http://127.0.0.1:8787`, or to `BACKEND_URL` if that is set. If nothing is running there, reactions and comments show their offline state.

## Private analytics

`/admin` shows site totals, post views, engaged readers and a sortable post table. Nothing on the site links to it, and admin visits aren't counted.

- **Sign-in** is checked by the backend against a password hash. It sets an HttpOnly, SameSite cookie that lasts eight hours.
- **If stats fail,** open `/api/health`. `{"status":"ok"}` means the backend and its database are up.
