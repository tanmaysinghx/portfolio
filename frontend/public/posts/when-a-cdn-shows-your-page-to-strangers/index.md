---
title: When a CDN shows your private page to strangers
description: On Christmas Day 2015, Steam users opened the store and saw other people's accounts. How caches leak private pages, what deception and poisoning mean, and how to stay safe.
tags: [cdn, web-security, caching, case-study]
cover: listing-cover.svg
ogImage: cover.png
coverAlt: Asha's ink-drawn envelope goes into a shared cache and comes out in front of a stranger
featured: true
---

Christmas Day, 2015. People open Steam to spend their gift money, and something is very wrong.

The page isn't in their language. The name in the corner isn't theirs. Neither is the email address. They're looking at **somebody else's account**.

Nobody had stolen a password. No one had broken in. A cache had been told to remember the wrong thing.

## 1. What happened at Steam

Valve [explained it](https://store.steampowered.com/oldnews/19852) a few days later:

```mermaid
flowchart TD
  A["Attack traffic floods the store, up 2,000%"] --> B[New caching rules added to cope]
  B --> C["A second set of rules has a mistake"]
  C --> D[Pages of logged-in people get cached]
  D --> E[Other people are served those pages]
  E --> F[Store shut down, caches cleared]
```

For about an hour and a half, pages from roughly **34,000 users** may have been shown to others. Some included an email address, a billing address, purchase history, or the last two digits of a card. Valve said full card numbers and passwords weren't exposed, and that nobody could buy anything as someone else.

The painful part is that the caching was added **to protect the site**. It was an emergency change, on a holiday, under attack.

## 2. The receptionist who never checks your face

Imagine a receptionist who's asked the same questions all day. To save time, they keep a photocopy of each answer. Ask the same question, get the photocopy.

It works brilliantly for "what time do you close?"

Now Asha asks, "what's on **my** bill?" The receptionist photocopies the answer. Then Bilal walks up and asks, "what's on **my** bill?"

Same question. He gets **Asha's bill**.

That's the whole bug. `/account` is the same address for everyone but has a different answer for each person. A shared cache mustn't keep it.

## 3. The mistake, and the two attacks

Steam's case was an accident. The same weakness can also be used on purpose, in two ways:

![Two four-step rows. In cache deception a victim's private page is stored and the attacker collects it. In cache poisoning an attacker's harmful page is stored and visitors receive it](two-attacks.svg "Opposite directions. Deception takes something out of the cache. Poisoning puts something in.")

| | Cache deception | Cache poisoning |
| --- | --- | --- |
| In one line | **Stealing** a private page from the cache | **Planting** a bad page in the cache |
| Who gets hurt | The person who opened a crafted link | Everyone who visits afterwards |
| Root cause | Cache and server disagree about what a URL is | The page depends on something that isn't in the key |

### Deception: a page in disguise

Many caches have a rule like "always store files ending in `.css`". Many servers are relaxed about addresses, and treat `/profile/anything` as `/profile`.

Each is reasonable on its own. Put them together, and an address like `/profile/x.css` is *a stylesheet* to the cache and *your private profile* to the server. The profile gets stored where others can ask for it.

**Neither system is broken. They just disagree.**

### Poisoning: one bad answer for all

Here, an attacker sends an odd request that makes the server produce a harmful page. If the odd part isn't included in the [cache key](/blog/one-url-parameter-ruins-your-cache), the cache files the result under the *normal* address, and hands it to every visitor.

## 4. How to protect your site

**1. Mark private pages as private.** This is the big one:

```http
Cache-Control: private, no-store
```

`private` means shared caches must not keep it. `no-store` means nobody should. Put it on every page that depends on who's logged in.

**2. Choose what to cache, not what to skip.** "Cache only `/assets/` and `/blog/`" is safe when someone adds a new page. "Cache everything except `/account`" is a bomb with a timer, because one day someone adds `/billing`.

```mermaid
flowchart TD
  A[A response arrives] --> B{On the list of public paths?}
  B -->|No| X[Don't store it]
  B -->|Yes| C{Does it set a cookie or say private?}
  C -->|Yes| X
  C -->|No| D{Does the type match the address?}
  D -->|No| X
  D -->|Yes| S[Store it]
```

**3. Don't let the CDN overrule your server.** Settings like "cache everything" or a forced lifetime can ignore your `Cache-Control`. That's how careful code still leaks.

**4. Be strict about addresses.** If `/profile/x.css` isn't a real page, return a 404, not the profile.

**5. Turn on the seatbelt.** Cloudflare has [Cache Deception Armor](https://developers.cloudflare.com/cache/cache-security/cache-deception-armor/), which refuses to store a page when its type doesn't match its file ending. It's a good extra, but your own settings can override it.

## 5. Test your own site in five minutes

Only do this on a site you own or have permission to test.

1. Log in as test user **A** in one browser and open your account page.
2. Log in as test user **B** in another, and open the same address.
3. Do you see B's details? Good. A's? **Stop and fix it now.**
4. Then look at the headers, using a test account's cookie:

```bash
curl -sI -H "Cookie: session=TEST_ACCOUNT" https://your-site.com/account | grep -i -E "cache|age"
```

If you see `HIT`, or an `age` above zero, on a private page, a shared cache is storing it.

> [!WARNING]
> Found a leak? **Turn off caching for that path first, then purge.** If you purge first, the next visitor's private page simply takes its place. More in [how to delete a file from 300 cities](/blog/delete-a-file-from-300-cities).

## 6. The lesson from Steam

Caching looks like a *performance* setting. It lives in a performance menu, and it gets changed in a hurry when things are slow.

But a shared cache decides **who sees what**. That makes it an access rule, and it deserves the same care: a second pair of eyes, a test with two accounts, and a slow rollout. A small rule pushed everywhere at once is how [one line broke the internet](/blog/one-line-broke-the-internet).

## TL;DR

- A cache answers by **address**, not by person. Personal pages need special care.
- In 2015, a rushed caching rule at Steam exposed pages from about **34,000 users**.
- **Deception** steals a private page from a cache. **Poisoning** plants a harmful one.
- Send `private, no-store` on personal pages, and **list what may be cached**.
- Test with **two accounts**. It takes five minutes.

A cache has a perfect memory and no idea who it's talking to. Be careful what you tell it.

### Sources

- [Update on Christmas issues](https://store.steampowered.com/oldnews/19852), Valve, December 2015
- [Web cache deception](https://portswigger.net/web-security/web-cache-deception) and [web cache poisoning](https://portswigger.net/web-security/web-cache-poisoning), PortSwigger
- [Cache Deception Armor](https://developers.cloudflare.com/cache/cache-security/cache-deception-armor/), Cloudflare
