---
title: How do you delete a file from 300 cities at once?
description: You fixed the typo, but half the world still sees the old page. How CDN cache purging works, why it's a race against the speed of light, and the trick that avoids it.
tags: [cdn, caching, distributed-systems, system-design]
cover: listing-cover.svg
ogImage: cover.png
coverAlt: A grid of rust-coloured dots being cleared in a spreading ripple from a single point
featured: true
---

11:58 PM. The sale goes live at midnight, and someone notices the banner says **₹99** instead of ₹999.

You fix it in seconds. You refresh. It still says ₹99.

Your server is right. The problem is that a CDN did its job *beautifully*: it copied your mistake to hundreds of cities, where it's being served, very fast, to everybody.

Now you need every one of those copies gone. **All of them, now.**

## 1. Copying is easy. Taking it back isn't

Spreading a rumour takes no effort, because people pass it on when asked. Taking it back means finding **everyone** who heard it.

A CDN has the same lopsided problem. Copies appear by themselves, when visitors ask. To delete one, you have to reach every place that *might* have it, including the one whose network link is having a bad day.

![Four layers in a row: browser, edge cache, upper-tier cache and origin. A purge clears the two cache layers but can't reach the browser](layers.svg "The mistake can be living in any of these. A CDN purge only reaches the middle two.")

And look at the first box. Some copies are on **people's own phones**. You can't reach those at all.

## 2. The ways to get rid of a copy

| Method | In plain words | Good for |
| --- | --- | --- |
| **Wait (TTL)** | "This is good for 5 minutes" | Things that can be a bit old |
| **Purge by URL** | "Throw away this page" | One wrong file |
| **Purge by tag** | "Throw away everything about product 42" | One change that affects many pages |
| **Purge everything** | "Burn it all" | Emergencies only |
| **New name** | "Ignore that one, use this one" | CSS, JavaScript, images |

### Tags are the clever one

Change one price, and it may appear on the product page, the category page, the home page and a search result. You'd never remember every address.

So you label things when you send them out:

```http
Surrogate-Key: product-42 category-shoes homepage
```

Then you say one thing, "purge `product-42`", and every page with that label goes. That's Fastly's header. Cloudflare's version is called `Cache-Tag`.

## 3. How fast can it be?

Cloudflare has published its numbers, and the improvement is remarkable:

```chart
{
  "type": "bar",
  "height": 220,
  "caption": "Cloudflare's typical (median) time to purge by tag, host name or prefix, worldwide. Source: Cloudflare, 2024.",
  "data": {
    "labels": ["May 2022", "August 2024"],
    "datasets": [{ "label": "Milliseconds", "data": [1570, 149] }]
  },
  "options": { "indexAxis": "y" }
}
```

How good is 149 ms? The far side of the planet is 20,000 km away, and light in fibre needs about **100 ms** to get there. So the message is travelling close to as fast as physics allows.

How did it get so quick? The old design sent each purge to a **central office** first, which then told everyone. The new one drops the central office. The site that receives your request tells the others directly.

```mermaid
flowchart LR
  subgraph New["After: site to site"]
    A2[Nearest site] --> B2[City]
    A2 --> C2[City]
    A2 --> D2[City]
  end
  subgraph Old["Before: through the centre"]
    A1[Nearest site] --> H[Central office]
    H --> B1[City]
    H --> C1[City]
    H --> D1[City]
  end
```

> [!NOTE]
> 149 ms is the *median*. Half of purges take longer, and the slowest take much longer. If you're removing something serious, check it's gone. Don't assume.

## 4. Three ways to purge and still lose

**You purge before you fix.** The caches empty, someone visits, and the *old* page is copied out again. Always: fix, **then** purge.

**The middle layer remembers.** Many CDNs have a second tier: small sites ask a bigger one before asking you. If a small site is cleared first and asks too soon, the big one can hand it the old file back. Good CDNs handle this for you. If you've stacked **two** caching systems, *you* need to: clear the one nearest your server first.

**You burn everything.** Every page is now missing, and every visitor lands on your server together. I wrote about that disaster in [one cache miss, a million queries](/blog/cache-stampede-thundering-herd). Purge the smallest thing that solves the problem.

A gentler choice, if your CDN has it, is a **soft purge**. The old copy is marked stale, not deleted. Visitors still get something while a fresh one is fetched.

## 5. The best purge is no purge

Here's the trick big sites lean on. Don't delete the old file. **Never reuse its name.**

```html
<!-- yesterday -->
<link rel="stylesheet" href="/app.3f9a1c.css">

<!-- today -->
<link rel="stylesheet" href="/app.b82e07.css">
```

The odd letters come from the file's contents. Change the contents and you get a new name. No cache anywhere has seen it, so nobody can have an old copy, **including the phones you can't reach**.

You can then keep each file for a year without worrying:

```http
Cache-Control: public, max-age=31536000, immutable
```

Only the small HTML page that *points* to them has to stay fresh.

Amazon recommends this over purging for files you change often. It's cheaper too: CloudFront's first 1,000 purge paths each month are free, and after that you pay for each one. New names cost nothing.

## 6. The midnight checklist

1. **Fix the source** and check it directly.
2. **Purge narrowly**, by URL or tag.
3. **Check from outside**, not just your own browser: `curl -sI https://your-site.com/sale | grep -i -E "age|cache"`. A small `age` means a fresh copy.
4. **Remember browsers.** If the page told them to keep it for a day, some will.
5. **Tomorrow:** use a short browser lifetime for HTML and new names for everything else.

## TL;DR

- CDN copies spread by themselves, but deleting them means **reaching everywhere**.
- You can purge by **URL**, by **tag**, or burn the lot, which is rarely wise.
- Modern purges can take around **150 ms** worldwide, close to the speed of light.
- **Fix first, then purge.** You can't purge people's browsers.
- Put a **fingerprint in the file name** and you rarely need to purge at all.

There are two hard things in computer science, the joke goes: cache invalidation and naming things. The best answer to the first turned out to be the second.

### Sources

- [Instant Purge](https://blog.cloudflare.com/instant-purge/), Cloudflare, 2024
- [Rethinking cache purge](https://blog.cloudflare.com/part1-coreless-purge/), Cloudflare, 2022
- [Working with surrogate keys](https://www.fastly.com/documentation/guides/full-site-delivery/purging/working-with-surrogate-keys/), Fastly
- [Invalidating files](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Invalidation.html), Amazon CloudFront
