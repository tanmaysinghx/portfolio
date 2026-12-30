---
title: Media over QUIC (MoQ), explained simply
description: Live video has to choose between fast and big. A beginner's guide to MoQ, the new protocol that wants both, covering tracks, groups, relays and what works today.
date: 2026-12-30
tags: [streaming, video, networking, system-design, fundamentals]
cover: listing-cover.svg
ogImage: cover.png
coverAlt: An ink-drawn camera sending one line to a relay on warm paper, which fans out to a grid of small screens
---

You're watching the cricket final on your phone. Your neighbour is watching on cable. You hear them scream, and twenty seconds later you find out why.

Now think about your last video call. You spoke, and the other person answered almost instantly.

It's the same internet and the same phone. So why is one of them twenty seconds behind? Because live video has long made you pick: **fast**, or **big**. Media over QUIC, or **MoQ** (usually said "mock"), is an attempt to get both from one protocol.

## 1. Fast or big, pick one

Here is roughly how far behind real life each approach runs:

```chart
{
  "type": "bar",
  "height": 280,
  "caption": "Approximate worst-case delay in seconds, from figures in Cloudflare's MoQ announcement. The MoQ bar is the sub-second goal, not a benchmark.",
  "data": {
    "labels": ["HLS / DASH", "RTMP", "Low-Latency HLS", "MoQ (goal)", "WebRTC"],
    "datasets": [{ "label": "Delay (seconds)", "data": [30, 5, 3, 1, 0.5] }]
  },
  "options": { "indexAxis": "y", "scales": { "x": { "beginAtZero": true } } }
}
```

- **HLS and DASH** cut video into files a few seconds long and serve them like any other download. Ordinary CDNs can cache those files, so millions can watch. But the player usually buffers a few files before it starts, and that puts it 15–30 seconds behind. (I built one of these in [HLS from scratch](/blog/hls-streaming-ffmpeg-java).)
- **WebRTC** was built for calls. It's very quick, but a normal CDN can't cache a call. Growing the audience means running a fleet of specialised media servers.
- **RTMP** is the old workhorse for sending a stream *to* a platform. It runs over TCP, and it isn't CDN-friendly.

So a typical live platform stitches several of these together: one protocol in, another out, and conversion in the middle.

## 2. The idea in one sentence

> **MoQ is publish/subscribe for live media, running over QUIC, with relays in the middle that can copy a stream to many viewers.**

Think of a newspaper. The publisher prints one edition. You don't phone the printing press every morning to ask whether there's news. You **subscribe** once, and your local newsagent hands you each issue as it arrives.

In MoQ, the camera is the publisher, you are the subscriber, and the newsagent is a **relay**.

## 3. Why QUIC matters

TCP delivers everything in one strict line. If one packet goes missing, everything behind it waits, even data that has already arrived. That's **head-of-line blocking**, and for live video it means a freeze.

QUIC, the transport underneath HTTP/3, gives you many independent **streams** inside one connection. Picture a single-lane road becoming a motorway: a breakdown in one lane doesn't stop the others.

| | TCP | QUIC |
| --- | --- | --- |
| Lanes | One ordered queue | Many independent streams |
| A packet is lost | Everything behind it waits | Only that stream waits |
| Data is too old to be useful | Still delivered, in order | The sender can cancel that stream |
| Encryption | Added on top with TLS | Built in |

The third row is the big one. In a live match, a frame from four seconds ago is worthless. MoQ can **give up on old data** and move on to what's happening now.

## 4. The four words you need

MoQ organises media into a small hierarchy:

```mermaid
flowchart TD
  T["Track: match video, 1080p"] --> G1["Group 41"]
  T --> G2["Group 42 (new viewers can start here)"]
  G2 --> S1["Subgroup 0: base quality"]
  G2 --> S2["Subgroup 1: extra detail"]
  S1 --> O1["Object: frame"]
  S1 --> O2["Object: frame"]
  S2 --> O3["Object: frame detail"]
```

| Word | What it is | In a cricket stream |
| --- | --- | --- |
| **Track** | One continuous feed you can subscribe to | 1080p video, or Hindi commentary |
| **Group** | A chunk of a track, and a **join point** | A couple of seconds, starting with a full picture |
| **Subgroup** | Related objects in a group, sent on one QUIC stream where possible | The base quality layer |
| **Object** | The smallest addressable piece: just bytes | One video frame |

The video examples are typical choices, not rules. To MoQ, an object is only bytes, so the same machinery can carry captions, scores or chat.

Groups answer a practical question: when you join halfway through, where do you start? Most video frames only describe *what changed* since an earlier one, so you can't begin just anywhere. You begin at a group.

## 5. Relays: how one camera reaches a million phones

The camera uploads each track **once**. Relays do the copying.

```mermaid
sequenceDiagram
  participant C as Camera
  participant R as Nearby relay
  participant A as Asha
  participant B as Bilal
  A->>R: Subscribe to match video
  R->>C: Subscribe to match video
  C-->>R: Objects, as they are made
  R-->>A: Objects
  B->>R: Subscribe to match video
  Note over R: Already have it, no new upstream request
  R-->>B: Objects
```

Bilal costs the camera nothing. Neither do the next ten thousand people on that relay. Relays can also subscribe to other relays, forming a tree that spreads around the world. It's the scaling trick CDNs use, but on a **live flow** instead of finished files.

A relay also doesn't need to understand the video. It reads the labels on the outside (track, group, priority) and forwards the contents, so the media itself can stay encrypted end to end.

## 6. So what's so great about it?

**1. It pushes instead of polling.** Objects move as soon as they exist. Nobody waits for a six-second file to be finished.

**2. It degrades sensibly.** Every subscription and stream can carry a **priority**. On a weak train connection, an app can put audio first, then base video, then extra detail. You keep hearing the commentary while the picture softens.

**3. It knows when to let go.** Apps can set a **delivery timeout**. A video call might drop anything older than a fraction of a second, while a broadcast might wait longer for a cleaner picture. Same protocol, different setting.

**4. Live and catch-up share one model.** `SUBSCRIBE` means "send me what comes next". `FETCH` means "send me this range from the past". Rewinding doesn't have to be a separate system.

**5. One protocol can cover the whole trip.** Camera to platform, platform to relay, relay to viewer. That means less converting and fewer moving parts.

> [!TIP]
> If you remember one thing: HLS moves **files**, WebRTC runs **calls**, and MoQ moves **live, labelled pieces** that any relay can copy, prioritise or drop.

## 7. The honest part: it's still early

As of December 2026:

- **The standard isn't finished.** The core spec, MoQ Transport, is an IETF working draft ([revision 23](https://datatracker.ietf.org/doc/draft-ietf-moq-transport/), November 2026), not an RFC. Drafts can break each other, so your client and relay must speak compatible versions.
- **You can try it on a real network.** Cloudflare runs MoQ relays, [free during beta](https://developers.cloudflare.com/moq/), and has an [API for creating your own isolated ones](https://blog.cloudflare.com/moq-relays/).
- **Browsers are nearly there.** Web pages can't open raw QUIC connections, so they use an API called WebTransport. Chrome, Edge and Firefox support it, and Safari added it in 26.4. The [moq.dev client](https://doc.moq.dev/concept/transport) still uses a WebSocket fallback on Safari because of bugs in long sessions, and WebSocket runs on TCP, so head-of-line blocking comes back.
- **It isn't magic.** Physics still applies, and a tiny buffer still means more visible glitches on a bad network. MoQ lets you choose that trade-off. It doesn't remove it.

### Should you use it?

| You're building… | Reach for |
| --- | --- |
| Films, courses, recorded video | **HLS / DASH**. A few seconds of delay costs you nothing |
| Small video calls | **WebRTC**. Mature and supported everywhere |
| Live sport, auctions, betting or watch parties for big crowds | **Watch MoQ closely**, and prototype now |
| Something you must ship to every device this month | **HLS or WebRTC**, with MoQ as an experiment |

## TL;DR

- Live video used to choose between **fast** (WebRTC) and **big** (HLS). MoQ aims for sub-second delay at broadcast scale.
- It's **publish/subscribe over QUIC**: tracks contain groups, and groups contain objects.
- **Relays** copy one upload to huge audiences without needing to understand the video.
- **Priorities and timeouts** let it drop what's stale and protect what matters.
- The spec is still a **draft**, so experiment today and be careful with production.

If it works out, you and your neighbour will finally scream at the same time.

### Go deeper

- [MoQ: Refactoring the Internet's real-time media stack](https://blog.cloudflare.com/moq/), Cloudflare's introduction and the source of the delay figures above
- [Media over QUIC Transport](https://datatracker.ietf.org/doc/draft-ietf-moq-transport/), the IETF draft
- [moq.dev](https://moq.dev/), open-source libraries and demos
