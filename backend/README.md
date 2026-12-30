# portfolio backend

The API behind [tanmaysinghx.com](https://www.tanmaysinghx.com): views, likes, shares, comments and site analytics, stored in Postgres.

- **Stack:** NestJS 12, TypeScript, `pg`, Node.js 24.
- **Where it runs:** as a Vercel function on the site's own domain, under `/api`.
- **When Postgres is down:** it answers `503` with `Retry-After` and tries again on the next request. The site shows its offline state in the meantime.

## Run locally

```sh
cp .env.example .env        # fill in DATABASE_URL and generate the secrets
npm ci
npm run dev                 # http://127.0.0.1:8787, restarts when you save
curl localhost:8787/api/health
```

Files in `migrations/` run once each, in name order, before the first query after a deploy. To change the schema, add a new file; never edit one that has been deployed.

```sh
npm test                                      # no database needed
TEST_DATABASE_URL="postgresql://…" npm test        # also runs the Postgres tests
```

Use a disposable database for the Postgres tests. They write rows under `zz-test-*` slugs and delete them afterwards.

## Layout

```text
src/vercel.ts      Entry point on Vercel
src/main.ts        Entry point for local development
src/config.ts      Reads and checks environment variables
src/blog/          Views, likes, shares, comments, and which posts are live
src/site/          Page views, reading time, visitor networks, insights
src/resume/        Résumé downloads and the optional contact form
src/admin/         Dashboard sign-in and data, cleanup, comment moderation
src/database/      Postgres pool and migrations
src/common/        Response shapes, validation, visitor cookie, request checks
```

Controllers handle HTTP. All SQL is in the `*.service.ts` files.

## Configuration

| Variable | Required | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | yes | `postgresql://user:pass@host/db?sslmode=require`. A pooled URL, such as Neon's default, works. |
| `DATABASE_CA` | for Aiven | Contents of the provider's `ca.pem`, when the database isn't signed by a public CA. |
| `SESSION_SECRET` | yes | At least 32 characters. Signs `/admin` dashboard sessions. |
| `ADMIN_PASSWORD_HASH` | strongly advised | The `/admin` password as `salt:hash`; `npm run admin-password` makes one. Without it, the old hash in this public repo still works. |
| `VISITOR_HASH_SALT` | yes | At least 16 characters. Visitor ids are stored as `sha256(salt:id)`. Changing it makes every past visitor look new. |
| `DEPLOY_HOOK_URL` | for publishing | A Vercel deploy hook for `main`. Publishing in `/admin` calls it to rebuild the site. Secret. |
| `ADMIN_TOKEN` | no | At least 32 characters. Enables comment moderation. |
| `COMMENT_MODERATION` | no | `links` (default: hold comments containing links), `all` or `off`. |
| `DB_MAX_CONNECTIONS` | no | Connections per function instance, default `3`. Use `1` on plans that allow few connections. |
| `PORT` | no | Local development only, default `8787`. |

Generate a secret: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`

## API

Every response has one of two shapes:

```jsonc
{ "data": { … } }                                                         // 2xx
{ "error": { "code": "invalid_request", "message": "Invalid path." } }    // 4xx and 5xx
```

Check `code` in programs; it doesn't change. `message` is for people. A `204` has no body.

| Code | Status | When |
| --- | --- | --- |
| `invalid_request` | 400 | Malformed JSON or a field that breaks a rule |
| `unauthorized` | 401 | Not signed in, or a wrong password or token |
| `forbidden` | 403 | The request came from another site |
| `not_found` | 404 | Unknown path or comment |
| `payload_too_large` | 413 | Body over 16 KB |
| `unsupported_media_type` | 415 | Body isn't JSON |
| `rate_limited` | 429 | Too many comments or sign-in attempts; see `Retry-After` |
| `internal_error` | 500 | A bug; the details are in the log |
| `unavailable` | 503 | The database or configuration isn't ready; see `Retry-After` |

This is what each endpoint puts in `data`:

| Method and path | Body | `data` |
| --- | --- | --- |
| `GET /api/stats?slug=` | | `{ views, likes, shares, comments }` |
| `POST /api/stats` | `{ slug, action: "view" \| "like" \| "share", channel? }` | Same as above |
| `GET /api/comments?slug=` | | `{ comments: [{ id, name, body, createdAt }] }`, oldest first, up to 500 |
| `POST /api/comments` | `{ slug, name, body, website }` | `201 { comment, status: "published" \| "pending" }` |
| `POST /api/track` | `{ type: "pageview", path }` or `{ type: "engagement", path, seconds }` | `202 { accepted: true }`, or `204` for Do Not Track |
| `GET /api/insights` | | Site totals, and every post, most read first |
| `POST /api/resume/download` | `{ source: "hero" \| "footer" \| "search" }` | `202 { accepted: true }`, or `204` for Do Not Track |
| `POST /api/resume/contact` | `{ name, email, company, message, website }`, all optional but not all blank | `201 { accepted: true }` |
| `GET`, `POST /api/admin` | `{ email, password }` or `{ action: "logout" }` | Totals with 30 days of traffic, and sign-in |
| `GET /api/admin/visitors?page=&slug=` | | Visitors with IP address, location, provider and time per page |
| `GET /api/admin/resume` | | Download counts and form details |
| `DELETE /api/admin/resume/contacts/<id>` | | `{ id, deleted: true }` |
| `GET /api/admin/posts` | | Every post in git, with `live` and `publishedAt` |
| `POST /api/admin/posts/<slug>` | `{ action: "publish" \| "unpublish", keepDate? }` | `{ post, deploy: "started" \| "failed" \| "off" }` |
| `POST /api/admin/deploy` | | `{ deploy }`; rebuilds the site |
| `GET /api/admin/database` | | Database size, and rows per table |
| `POST /api/admin/cleanup` | `{ target: "ips" \| "activity" \| "rejected-comments", olderThanDays, confirm? }` | `{ rows, deleted }`; only counts unless `confirm` is `true` |
| `GET /api/health` | | `{ status: "ok" }` when Postgres answers and migrations have run, otherwise `503` |

**What counts:**

- **Views** count once per visitor, per post, per UTC day.
- **Likes** count once per visitor, ever.
- **Shares** count once per visitor, per channel (`copy`, `linkedin`, `x`, `native`), per day.
- **Readers** are visitors who actively read a post for at least 30 seconds.
- **Comments** are limited to 3 in 10 minutes and 20 a day per visitor. Sending the same one twice returns the original. `website` is a hidden field that only bots fill in.

Visitors are told apart by a random cookie, stored as a salted hash. For each one the database also keeps the IP address, approximate location and network number that Vercel reports, shown only in `/admin`. Provider names are looked up by network number over DNS; IP addresses are never sent to another service. Browsers that send Do Not Track or Global Privacy Control are not recorded.

### Moderating comments

Send `Authorization: Bearer <ADMIN_TOKEN>`.

```sh
API=https://www.tanmaysinghx.com/api/v1/admin/comments
curl -H "Authorization: Bearer $ADMIN_TOKEN" "$API?status=pending"
curl -X PATCH -H "Authorization: Bearer $ADMIN_TOKEN" -H "content-type: application/json" \
     -d '{"status":"published"}' "$API/<id>"
curl -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" "$API/<id>"
```

The list also takes `slug`, `limit` (1–100) and `after`, the `nextCursor` of the previous page. Rejected comments still look pending to their author, so spammers can't tell.

## Deploy

It deploys with the site on every push to `main`. See the [project README](../README.md#deploy) for the one-time setup. If `/api/health` answers `503`, the function log in Vercel says why, for example `SESSION_SECRET is required`.
