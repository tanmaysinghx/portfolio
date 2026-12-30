---
title: Two people, same match, different ads
description: How streaming services slip a different ad into the same live match for every viewer without re-encoding the video or wrecking the cache. Playlists, markers and a 30-second race.
tags: [streaming, video, cdn, system-design]
cover: listing-cover.svg
ogImage: cover.png
coverAlt: One ink-drawn cricket ground feeds two screens, one showing a cup of chai ad and the other a car ad
featured: true
---

Asha and Bilal are watching the same final in the same room, each on their own phone. The over ends.

Asha gets an ad for chai. Bilal gets an ad for a car. Thirty seconds later they're both back at the match, on the same ball.

With a million people watching, is someone really making **a million different videos**?

No. The trick is far cheaper: everybody gets a different **list**.

## 1. A stream is really a playlist

Streaming video isn't one long file. It's cut into pieces a few seconds long, and your player downloads a **playlist** that says what to fetch next. (I build one from scratch in [HLS video streaming](/blog/hls-streaming-ffmpeg-java).)

```text
over-41.ts
over-42.ts
over-43.ts
```

The player is obedient. It plays whatever the list says. So if you want someone to see an ad, you don't touch the video. **You edit their list.**

![Asha's and Bilal's playlists side by side. The match segments are identical, and only the two ad segments in the middle differ](playlists.svg "Match pieces are the same shared files. Only the ad lines differ.")

This is **server-side ad insertion**, or SSAI. It's done before the playlist reaches your phone.

## 2. "Ad break in three, two, one…"

First, the system has to know a break is coming. Broadcasters put an invisible marker in the live feed, using a standard called **SCTE-35**. It says, roughly, "a 30-second break starts here".

That sets off a quick auction-like scramble:

```mermaid
sequenceDiagram
  participant P as Asha's phone
  participant S as Ad stitcher
  participant A as Ad decision server
  participant O as Match playlist
  P->>S: What should I play next?
  S->>O: Get the latest match playlist
  O-->>S: Match pieces, plus "break starts here"
  S->>A: 30 seconds free. This viewer is in Pune, on a phone
  A-->>S: Chai ad, 30 seconds
  S-->>P: Match, chai ad, match
```

Bilal's phone asks the same question a moment later and gets a car.

Amazon's [MediaTailor](https://docs.aws.amazon.com/mediatailor/latest/ug/what-is-flow.html), one of the services that does this, describes the same steps: take the viewer's details, ask an ad decision server, and return a "fully personalized" playlist.

## 3. The ad has to wear the match's clothes

You can't paste in any old video file. If the match is 1080p at a certain frame rate and the ad isn't, the player may stutter or freeze at the join.

So each ad is **converted in advance** into the same set of qualities as the match. And the playlist warns the player about the change:

```text
#EXTINF:6.0,
over-42.ts
#EXT-X-DISCONTINUITY
#EXTINF:6.0,
chai-ad-1.ts
#EXTINF:6.0,
chai-ad-2.ts
#EXT-X-DISCONTINUITY
#EXTINF:6.0,
over-43.ts
```

`EXT-X-DISCONTINUITY` means "the next piece doesn't carry on from the last one, so reset your clocks". It's the streaming version of *"and now, a word from our sponsors"*.

What if a brand-new ad hasn't been converted yet? MediaTailor skips it this time and prepares it for later. Showing nothing special beats breaking the final.

> [!NOTE]
> Ever seen a "We'll be right back" card in a stream? That's a **slate**. It's what fills a break when there's no suitable ad for you.

## 4. What about the cache?

This is where it gets interesting for system design. CDNs are cheap because one copy serves everyone. Personal content ruins that. So look at what's personal and what isn't:

| Piece | Same for everyone? | Can be cached widely? | Size |
| --- | --- | --- | --- |
| Match video | Yes | **Yes** | Huge |
| Each ad's video | Yes, for everyone who gets that ad | **Yes** | Big |
| Playlist | **No, one per viewer** | No | Tiny |

Only the tiny part is personal. The heavy video is still shared. **Personalise the menu, not the food.**

The tiny part still adds up, though. In a live stream, the player keeps asking for a new playlist:

```text
1,000,000 viewers ÷ one request every 4 seconds = 250,000 requests a second
```

```chart
{
  "type": "bar",
  "height": 260,
  "caption": "My worked example for one million viewers refreshing every 4 seconds. A shared playlist is almost all cache; a personal one reaches your servers every time.",
  "data": {
    "labels": ["Shared playlist, cached for 2 seconds in 300 places", "Personal playlist"],
    "datasets": [{ "label": "Requests per second reaching your servers", "data": [150, 250000] }]
  },
  "options": { "indexAxis": "y" }
}
```

You've swapped a video problem for a **very busy little text file** problem.

## 5. The scariest second of the match

Now add the worst part. Ad breaks in live sport aren't spread out. The over ends for **everyone at once**.

So a million ad decisions want answers in the same few seconds. It's the [stampede problem](/blog/cache-stampede-thundering-herd) wearing a cricket jersey. The usual defences:

- **Decide early.** Fetch ads for the next break while the over is still going.
- **Spread it out.** Ask at slightly random moments, not all together.
- **Set a strict time limit.** If the ad server is slow, show a slate or a default ad and move on.
- **Group people.** "Phones in Pune" can share one decision. It's less personal and far cheaper.

The rule behind all four: **the match must never wait for an ad.**

## 6. Stitch it on the server, or in the app?

| | In the app | On the server |
| --- | --- | --- |
| How | App pauses the match and plays an ad | Ad is already in the playlist |
| Join | Can show a spinner | Smooth, like TV |
| Ad blockers | Easier to block: separate ad requests | Harder: looks like more video |
| Tapping on the ad | Easy | Needs extra work |
| Load on your servers | Low | High: a playlist per viewer |

Neither wins everywhere, and some services mix the two.

## TL;DR

- Nobody makes a million videos. Each viewer gets a different **playlist**.
- A **marker** in the live feed says when a break starts, and an **ad server** picks the ad.
- Ads are **pre-converted** to match the stream, and a discontinuity tag covers the join.
- The heavy video stays **shared and cacheable**. Only the small list is personal.
- Everyone hits the break **together**, so decide early and always have a fallback.

Next time you and a friend get different ads, you'll know: same match, same files, different shopping list.

### Sources

- [How MediaTailor ad insertion works](https://docs.aws.amazon.com/mediatailor/latest/ug/what-is-flow.html), AWS
- [RFC 8216: HTTP Live Streaming](https://www.rfc-editor.org/rfc/rfc8216), IETF
- The names, file names and load figures are invented for the example
