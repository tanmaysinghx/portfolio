---
title: The tiny URL parameter that ruins your cache
description: Add ?utm_source= to a link and your CDN may treat it as a brand new page. How one cached file becomes thousands, how to spot it, and a small fix you can copy.
tags: [cdn, caching, scalability, system-design]
cover: listing-cover.svg
ogImage: cover.png
coverAlt: One ink-drawn page turning into a long stack of identical copies, the front one marked with a utm parameter
featured: true
---

The marketing team sends the big email. The links look lovely. A hundred thousand people click.

Your page is cached on a CDN, so you relax. This is exactly what it's for.

Then the database alarm goes off. The CDN is passing request after request to your server, for **the same page**. It has a copy, right there, and it isn't using it.

The culprit is at the end of the link: `?utm_source=newsletter`.

## 1. A cache is a cloakroom

You hand over a coat and get a ticket with a number. Later, the ticket finds the coat. The attendant never looks at the coat. **Only the ticket matters.**

A cache works the same way, and its ticket is called the **cache key**. It's often the full address, including everything after the `?`.

So to the cache, these are five different coats:

![Five links to the same sale page each create their own cached copy. After cleaning the key, all five lead to one copy](keys.svg "Your server knows these are one page. The cache can't tell.")

`/sale` and `/sale?utm_source=mail` produce exactly the same page. But the tickets differ, so the cache shrugs and asks your server again.

## 2. From annoying to disastrous

UTM tags are the *mild* version. A campaign might have 20 combinations, so 20 copies. Wasteful, but fine.

The real trouble is **click IDs**. Facebook adds `fbclid` to links, and Google Ads adds `gclid`. These can be different **for every single click**.

A ticket that's used once is never matched again. That's not a cache any more. It's a very expensive way to forget things.

```chart
{
  "type": "bar",
  "height": 270,
  "caption": "Worked example: 100,000 views of one page through one cache, where nothing expires. In the last case, 40% of visitors arrive with a unique click ID.",
  "data": {
    "labels": ["Clean links", "20 UTM combinations", "40% have unique click IDs"],
    "datasets": [{ "label": "Requests that reach your server", "data": [1, 20, 40001] }]
  },
  "options": { "indexAxis": "y" }
}
```

One page went from **1** request to **40,001**. No code changed. Someone just bought ads.

And there's a cruel twist: it gets worse exactly when a campaign *works*.

## 3. Does your CDN do this?

The defaults differ, which catches people out when they switch:

| CDN | Is the query string part of the key by default? |
| --- | --- |
| Cloudflare | **Yes.** Its docs even use `?utm_source=newsletter` as the example |
| Amazon CloudFront | **No.** By default, only the domain and path |

Neither is *wrong*. Including everything is safe but wasteful. Ignoring everything is efficient but dangerous, because `?page=2` really is a different page.

> [!TIP]
> **Test yours in ten seconds.** Request a cached page twice, then add a made-up parameter:
>
> `curl -sI "https://your-site.com/page?test=123" | grep -i -E "cache|age"`
>
> If the plain page says `HIT` and the new one says `MISS`, the parameter is in your key.

## 4. The fix: clean the ticket

Before looking in the cache, throw away the parts that don't change the page.

```mermaid
flowchart TD
  A["/sale?utm_source=x&page=2&fbclid=a81"] --> B[Drop tracking parts]
  B --> C[Sort the rest]
  C --> D["/sale?page=2"]
  D --> E{In cache?}
  E -->|Yes| F[Serve instantly]
  E -->|No| G[Ask the server once]
```

In code that runs at the edge, it looks something like this:

```js
const TRACKING = /^(utm_.+|fbclid|gclid|msclkid)$/i;

function cacheKey(rawUrl) {
  const url = new URL(rawUrl);
  for (const name of [...url.searchParams.keys()]) {
    if (TRACKING.test(name)) url.searchParams.delete(name);
  }
  url.searchParams.sort();   // ?a=1&b=2 and ?b=2&a=1 become the same
  return url.toString();
}

cacheKey('https://shop.example/sale?utm_source=x&page=2&fbclid=a81');
// "https://shop.example/sale?page=2"
```

Your analytics still work. The tracking script runs in the browser, and the browser's address bar still has the full link. You've only cleaned the *cache's* ticket.

Many CDNs can do this with settings and no code. On Cloudflare, ignoring the *whole* query string is available on every plan, which is great for images. Choosing individual parameters needs an Enterprise plan. On CloudFront, you list the ones you want in a cache policy.

## 5. The one mistake to avoid

Only drop a parameter if it **never changes the page**.

Suppose your page prints "Welcome, newsletter readers!" by reading `utm_source`. You remove it from the key. Now the first visitor's version is stored and **everyone** sees it.

That's a silly bug with a greeting. With something nastier in the parameter, it becomes a security hole called cache poisoning. I explain it in [when a CDN shows your page to strangers](/blog/when-a-cdn-shows-your-page-to-strangers).

> **If it changes the page, keep it in the key. If it doesn't, take it out.**

## 6. Same disease, other symptoms

Once you know to look for it, you'll find it everywhere:

- **`?a=1&b=2` and `?b=2&a=1`.** Same meaning, two tickets. Sort them.
- **`Vary: User-Agent`.** This tells caches to keep a copy per browser version. There are *thousands*.
- **A login token in a video's address.** `segment-42.ts?token=asha` gives each viewer a private copy of a shared file. On a live stream, that can melt your servers.
- **Random numbers added "to avoid caching".** They work a bit too well.

## TL;DR

- A cache finds things by **key**, and the key often includes everything after `?`.
- Tracking tags create **duplicate copies**. Click IDs can create one **per visitor**.
- Drop tracking parameters and sort the rest **before** the cache lookup.
- Never drop anything that changes the page.
- Watch your **hit rate** during campaigns. It falls when you most need it.

The page was in the cache all along. You were just asking for it by the wrong name.

### Sources

- [Cache keys](https://developers.cloudflare.com/cache/how-to/cache-keys/), Cloudflare
- [Understand the cache key](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/understanding-the-cache-key.html), Amazon CloudFront
- The traffic numbers are a worked example
