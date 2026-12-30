# portfolio

[![CI](https://github.com/tanmaysinghx/portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/tanmaysinghx/portfolio/actions/workflows/ci.yml)

Source for **[tanmaysinghx.com](https://www.tanmaysinghx.com)**, the portfolio and [blog](https://www.tanmaysinghx.com/blog) of Tanmay Singh, a Java full-stack engineer.

- **Portfolio:** work history, open-source projects, stack and a small interactive terminal, all driven by JSON files.
- **Blog:** Markdown posts, grouped into topic pages, with Mermaid diagrams, interactive charts and playable system-design simulations.
- **Reader features:** search, saved reading progress, likes, shares and comments.
- **First-party analytics:** views and active reading time, with no third-party trackers. Do Not Track and Global Privacy Control are honoured.
- **Prerendered for search:** static HTML, Open Graph tags, JSON-LD, a sitemap and RSS for every post.
- **Extras:** seasonal themes, [Sudoku](https://www.tanmaysinghx.com/sudoku) and a [dino game](https://www.tanmaysinghx.com/play) that doubles as the 404 page.

## Architecture

```mermaid
flowchart LR
  B[Browser] --> V[Vercel]
  V -->|pages and posts| F[Static site<br/>frontend]
  V -->|/api| N[NestJS function<br/>backend]
  N --> M[(Postgres)]
```

| Part | Stack | Runs on |
| --- | --- | --- |
| [`frontend/`](frontend) | Angular 21, Tailwind CSS, Chart.js, Mermaid | Vercel |
| [`backend/`](backend) | NestJS 12, TypeScript, Postgres | Vercel function |

Both deploy together as one Vercel project. [`vercel.json`](vercel.json) sends `/api/*` to [`api/index.mjs`](api/index.mjs), the small file through which Vercel runs the backend.

**The site works without the backend.** Pages, posts and search are static. If the API is down, counts show "—" with a Retry link, and the page stops calling the API for 30 seconds so readers never wait on timeouts.

## Run it locally

You need Node.js 24.

```sh
git clone https://github.com/tanmaysinghx/portfolio.git
cd portfolio/frontend
npm ci
npm start        # http://localhost:4200, draft posts included
```

That is enough to work on pages and posts. Likes and comments show their offline state until you connect a backend.

### With the backend

You also need a Postgres database. Copy `backend/.env.example` to `backend/.env`, fill it in, then:

```sh
cd backend
npm ci
npm run dev      # http://127.0.0.1:8787, restarts when you save
```

`npm start` in `frontend/` already sends `/api` to that address. Set `BACKEND_URL` to use another one.

## Change the content

| To change | Edit |
| --- | --- |
| Profile, work, projects, stack, navigation | JSON files in [`frontend/public/data/`](frontend/public/data) |
| Blog posts | `frontend/public/posts/<slug>/index.md`; see the [writing guide](frontend/BLOGGING.md) |
| Résumé | `frontend/public/resume/Tanmay-Singh-Resume.pdf` |

## Test

```sh
cd frontend
npm test -- --watch=false    # unit tests
npm run build                # production build and prerender

cd ../backend
npm test                     # set TEST_DATABASE_URL to include the Postgres tests
```

[CI](.github/workflows/ci.yml) runs all of these, including the Postgres tests, on every pull request and every push to `main`.

## Deploy

Every push to `main` deploys the site and the API to Vercel.

**First time only:**

1. In the Vercel project, leave **Root Directory** empty, so Vercel can see both folders.
2. Under **Storage**, add a Postgres database such as Neon and connect it to the project. Check that this adds a `DATABASE_URL` variable.
3. Add these under **Settings → Environment Variables**, then redeploy:

   | Variable | Required | Value |
   | --- | --- | --- |
   | `DATABASE_URL` | yes | `postgresql://user:password@host/database?sslmode=require`, usually added in step 2 |
   | `DEPLOY_HOOK_URL` | to publish from `/admin` | **Settings → Git → Deploy Hooks**: create one for the `main` branch and paste its URL here. Keep it secret |
   | `DATABASE_CA` | for Aiven | Contents of the `ca.pem` file Aiven gives you |
   | `SESSION_SECRET` | yes | Random, at least 32 characters |
   | `VISITOR_HASH_SALT` | yes | Random, at least 16 characters |
   | `ADMIN_TOKEN` | no | Random, at least 32 characters; enables comment moderation |
   | `SITE_URL` | no | Defaults to `https://www.tanmaysinghx.com` |

4. Open `/api/health`. `{"data":{"status":"ok"}}` means everything is connected. The tables are created automatically.

## Documentation

- [Writing a blog post](frontend/BLOGGING.md)
- [Frontend guide](frontend/README.md)
- [Backend and API reference](backend/README.md)
