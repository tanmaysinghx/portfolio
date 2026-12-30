---
title: How does a CDN know where you are?
description: You and someone in London type the same address and reach different servers. How DNS steering and anycast work, why distance costs time, and when "nearest" goes wrong.
tags: [cdn, networking, fundamentals, system-design]
cover: listing-cover.svg
ogImage: cover.png
coverAlt: Ink-drawn people in London and Delhi both point to the same address, which leads to two different servers
featured: true
---

You're in Delhi. Your friend is in London. You both type the same address and hit Enter at the same moment.

You reach a server near Delhi. They reach one near London. Neither of you chose. Nobody asked for your location, and no permission box popped up.

So **who decided, and how did they know?**

## 1. Why anyone cares: light is too slow

Light in a glass fibre covers about 200,000 km a second. That sounds instant. It isn't, because opening a secure page takes several trips back and forth.

A fresh HTTPS visit over TCP needs about three round trips before the first byte of the page arrives: one to connect, one to agree on encryption, one to ask.

```chart
{
  "type": "bar",
  "height": 260,
  "caption": "Best possible wait for the first byte from Delhi: three round trips over a perfectly straight fibre. Real routes are longer and slower.",
  "data": {
    "labels": ["Server in Delhi (20 km)", "Mumbai (1,150 km)", "Singapore (4,150 km)", "Virginia, US (12,000 km)"],
    "datasets": [{ "label": "Minimum wait (ms)", "data": [0.6, 35, 125, 360] }]
  },
  "options": { "indexAxis": "y" }
}
```

You can't buy a faster speed of light. You can only **move the server closer**. That's what a CDN sells: copies of your site in lots of cities.

Which leaves the question of how to steer each person to the right copy.

## 2. Way one: DNS gives different people different answers

Before your browser can connect, it asks DNS, the internet's phone book, to turn a name into an IP address.

A phone book normally gives everyone the same number. A CDN runs a *sneaky* one. It looks at who's asking and replies with the number of a nearby branch.

```mermaid
sequenceDiagram
  participant Y as You (Delhi)
  participant R as Your DNS resolver
  participant C as CDN's DNS
  Y->>R: Where is video.example?
  R->>C: Where is video.example?
  C->>C: This resolver looks Indian
  C-->>R: Use the Delhi server
  R-->>Y: Use the Delhi server
```

There's a catch in that picture. The CDN never sees **you**. It sees your **resolver**, and assumes you're near it.

Usually that's fine. But if your resolver is in another country, you can be sent to a server over there. It's like a restaurant choosing your nearest branch from the location of the friend who phoned on your behalf.

### The fix that costs privacy

An extension called **EDNS Client Subnet** lets the resolver pass along part of your address. The standard strongly encourages cutting it down first, to 24 bits for IPv4:

```text
You are:         203.0.113.77
CDN is told:     203.0.113.0/24
```

That's enough to guess your area. It also tells more servers roughly who's asking. The standard admits to "known operational and privacy shortcomings" and recommends leaving the feature **off by default**. Not every resolver sends it.

## 3. Way two: one address that lives in many places

The second method sounds like it shouldn't be allowed.

With **anycast**, servers in lots of cities all announce **the same IP address**. London's servers say "203.0.113.7 is here". So do Delhi's. So do Tokyo's.

![DNS steering gives London and Delhi different addresses. Anycast gives both the same address, but the network carries each to a different server](steering.svg "DNS steering changes the answer. Anycast keeps the answer and lets the network choose the road.")

Internet routers don't find this strange. Each one simply knows a best route to that address and sends your packets that way. Yours end up in one city and your friend's in another.

It's like dialling the emergency number. Everyone in the country dials the same digits and gets a local control room.

And there's a lovely bonus: if the Delhi site goes down, it stops announcing the address. Routers find the next best path, and **traffic moves by itself**, with no DNS change to wait for.

## 4. When "nearest" isn't near

Here's something I didn't expect. Cloudflare has a small page that tells you which of its sites answered you. I ran this from India:

```bash
curl -s https://www.cloudflare.com/cdn-cgi/trace | grep -E 'colo|loc='
```

```text
colo=SIN
loc=IN
```

It knew I was in **India** (`loc=IN`), and I was served from **Singapore** (`SIN`).

One request doesn't prove a pattern, and your result may differ. But it shows the most important thing about anycast: routers don't measure distance or speed. They follow **business deals and path rules** between networks. If your ISP has a better arrangement with a network in Singapore, that's where you go.

> [!TIP]
> **Try it.** Run that command on your home Wi-Fi, then on mobile data. `colo` is an airport code. You may get two different cities without leaving your chair.

## 5. So which is better?

| | DNS steering | Anycast |
| --- | --- | --- |
| Who decides | The CDN | Internet routing |
| What you receive | Different addresses | The same address everywhere |
| Control | Fine: can weigh load and cost | Coarse: you can only nudge routes |
| A site fails | Wait for old DNS answers to expire | Routes shift on their own |
| Main weakness | Judges you by your resolver | Can pick a poor path |

They also work together: DNS can pick a region, and anycast can pick the site inside it.

There's a third way, too. The app itself can decide. When you press play on Netflix, its servers reply with the addresses of specific machines near you. I covered that in [Netflix put a server inside your ISP](/blog/netflix-server-inside-your-isp).

## 6. Quick quiz

1. You switch to a DNS resolver in another country. Which method might now send you to a distant server?
2. A whole CDN site loses power. Which method recovers without waiting for DNS answers to expire?
3. Your traffic goes to Singapore though there's a site in your own city. Is something broken?

> [!NOTE]
> **Answers.** **1** — DNS steering, because it judges you by your resolver. **2** — Anycast. **3** — Probably not. Routing follows network agreements, not maps.

## TL;DR

- Distance costs time, and secure connections pay it **several times over**.
- **DNS steering** gives people different addresses, based on their resolver.
- **Anycast** gives everyone the same address and lets routing choose the site.
- Neither one actually knows where you are. They're both making **good guesses**.

The internet doesn't have a map with you on it. It has thousands of signposts, and most of the time they agree.

### Sources

- [RFC 7871: Client Subnet in DNS Queries](https://www.rfc-editor.org/rfc/rfc7871), IETF
- [RFC 4786: Operation of Anycast Services](https://www.rfc-editor.org/rfc/rfc4786), IETF
- [Privacy and DNS Client Subnet](https://blog.apnic.net/2024/07/23/privacy-and-dns-client-subnet), APNIC
- Distances are approximate straight lines; the addresses in the examples are reserved for documentation
