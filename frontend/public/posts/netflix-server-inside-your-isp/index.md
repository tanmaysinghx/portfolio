---
title: Netflix put a server inside your ISP
description: Netflix gives internet providers free boxes that hold up to 120 TB, then fills them overnight with what it thinks you'll watch tomorrow. Here's how it works.
tags: [cdn, streaming, networking, system-design]
cover: listing-cover.svg
ogImage: cover.png
coverAlt: An ink-drawn server sitting inside a building labelled your ISP, with a thick short line to a house where a video is playing
featured: true
---

You press play at 9 PM. So does half your city. Somehow the film starts in a second or two.

It feels as if the video crossed an ocean to reach you. It probably didn't. There's a good chance it came from a metal box **in a building run by your own internet provider**, and that the film was copied onto it while you were asleep.

Netflix makes those boxes, and qualifying providers get them **for free**.

## 1. The problem: 10,000 people, one pipe

Say 10,000 customers of one ISP are watching at the same time, at about 5 Mbps each. That's:

```text
10,000 viewers × 5 Mbps = 50 Gbps
```

Without a local copy, all 50 Gbps has to travel into the ISP's network from outside, every evening. Most of it is the *same few shows*, sent again and again.

![Two routes: without a box every viewer's stream crosses the whole internet path, and with a box one overnight copy is followed by short local trips](path.svg "The same evening, two ways. The long part of the trip happens once instead of thousands of times.")

It's like a whole street ordering the same book from another country, one parcel each. It would be simpler to stock the local bookshop.

## 2. Meet the box

The programme is called **Open Connect**, and Netflix started it in 2011. The boxes are Open Connect Appliances, or OCAs. Netflix's [hardware page](https://openconnect.netflix.com/en/appliances/) lists two:

| | Storage appliance | Global appliance |
| --- | --- | --- |
| Made for | Larger ISPs and internet exchanges | Smaller ISPs and emerging markets |
| Storage | Up to 120 TB | Up to 60 TB |
| Speed | About 200 Gbps | About 80 Gbps |
| Peak power | About 400 W | About 250 W |

Read that power figure again. At 5 Mbps per viewer, 200 Gbps is enough for **40,000 streams** on paper, from a box that draws less power than many gaming PCs.

They live in two kinds of places:

- **Inside an ISP.** Netflix supplies the server. The ISP supplies power, space and a connection.
- **At internet exchanges**, the buildings where many networks plug into each other.

> [!NOTE]
> The box is deliberately boring. Netflix says it stores no viewing history, no member data and no DRM information. It holds video files and hands them out.

## 3. What happens when you press play

The clever part isn't on the box. It runs in Amazon's cloud, where Netflix keeps its "brain".

```mermaid
sequenceDiagram
  participant B as Box in your ISP
  participant N as Netflix brain (AWS)
  participant Y as Your TV
  B->>N: I'm healthy, here are my files and routes
  Y->>N: Play this film
  N->>N: Allowed? Which files suit this TV?
  N->>N: Which boxes are close and have them?
  N-->>Y: Here are the addresses
  Y->>B: Send me the video
  B-->>Y: Video, from down the road
```

So pressing play involves two very different systems:

| | The brain (AWS) | The boxes |
| --- | --- | --- |
| Job | Decide | Deliver |
| Handles | Login, licences, choosing files and boxes | Sending bytes |
| Data size | Tiny | Enormous |

It's a pattern worth stealing: **keep decisions central, and keep heavy data close to people.**

## 4. The best trick: filling up overnight

Most CDNs are *reactive*. The first person to ask for a file waits while it's fetched, and the copy is kept for everyone after.

Netflix has an unusual advantage. It knows its whole catalogue, and it says it can predict **with high accuracy** what members will watch and when. So it doesn't wait to be asked. It fills the boxes in a quiet window, usually overnight.

```chart
{
  "type": "line",
  "height": 300,
  "caption": "Illustrative day for one ISP: evening viewing comes from the box, while the outside link is used mostly at night.",
  "data": {
    "labels": ["00", "02", "04", "06", "08", "10", "12", "14", "16", "18", "20", "22"],
    "datasets": [
      { "label": "Video served to homes (Gbps)", "data": [20, 8, 4, 4, 8, 12, 16, 17, 20, 32, 48, 50] },
      { "label": "Coming in from outside (Gbps)", "data": [2, 3, 3, 3, 1, 1, 1, 1, 1, 2, 3, 3] }
    ]
  },
  "options": { "scales": { "y": { "beginAtZero": true, "title": { "display": true, "text": "Gbps" } } } }
}
```

Do the sums on a big night's update of 10 TB, spread over 8 hours:

```text
10 TB × 8 bits ÷ 28,800 seconds ≈ 2.8 Gbps
```

That's 2.8 Gbps at 4 AM, when the link is nearly empty, in place of up to 50 Gbps at 9 PM.

Boxes can also **copy from each other**, so a new season doesn't need to make the long trip once per box.

### What if the prediction is wrong?

You decide to watch a 1970s documentary nobody else in your city has touched. If it isn't on the nearest box, the brain sends you to another one that has it. You might never notice.

## 5. Why would an ISP say yes?

Because everybody gets something:

- **The ISP** brings far less video in from outside, and its customers complain less.
- **Netflix** gets fewer stalls and more control over quality.
- **You** get a film that starts quickly and doesn't drop to a blur at 9 PM.

It's a rare deal where the free gift really does help the person receiving it.

## 6. Where the trick stops working

Pre-filling needs a file that *already exists*. A live match doesn't. Nobody can copy the last over onto a box the night before.

That's why live streaming is a different sport, with crowds arriving in the same second and video that's only moments old. I wrote about it in [how JioHotstar scales live streaming](/blog/jiohotstar-streaming-at-scale), and about a new protocol for it in [Media over QUIC](/blog/media-over-quic-moq-explained).

> [!TIP]
> **See it yourself.** Play something on Netflix in a browser, open DevTools → Network, and look for requests to hosts ending in `nflxvideo.net`. Those are the video servers you were sent to.

## TL;DR

- Netflix gives qualifying ISPs **free servers** and also puts them at internet exchanges.
- A box can hold up to **120 TB** and send around **200 Gbps**.
- A brain in AWS decides which box you use. The box only sends bytes.
- Boxes are filled **off-peak with predicted favourites**, so evening traffic stays local.
- It works because the catalogue is known in advance. **Live video can't be pre-filled.**

The fastest way to send a film across the world is to have sent it yesterday.

### Sources

- [Open Connect Overview](https://openconnect.netflix.com/Open-Connect-Overview.pdf), Netflix (PDF)
- [Open Connect Appliances](https://openconnect.netflix.com/en/appliances/), Netflix
- The viewer counts, bitrates and daily chart are my own worked examples, not Netflix figures
