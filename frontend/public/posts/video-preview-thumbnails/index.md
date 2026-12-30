---
title: How do those tiny previews appear when you drag the video bar?
description: Drag a video's progress bar and a preview pops up instantly, for a part you haven't downloaded. The old video game trick behind it, with FFmpeg and JavaScript you can use.
tags: [streaming, video, ffmpeg, fundamentals]
cover: listing-cover.svg
ogImage: cover.png
coverAlt: An ink-drawn progress bar with a small preview picture popping up above the handle and a strip of frames behind it
featured: true
---

You're hunting for *that* scene. You drag the bar, and little pictures flash past above your thumb: car, kitchen, beach, **there it is**.

But hold on. You haven't watched that part. The video for it isn't on your phone yet. Jumping there takes a second to load. So how does the *preview* show up instantly?

Because those pictures aren't coming from the video at all.

## 1. The slow way

The obvious idea is to jump to that moment in the video and grab a frame.

To show one picture, the player would have to fetch a piece of video a few seconds long, find the nearest complete frame, and decode forward to the right spot. Now do it fifty times while someone waves their thumb about. Your data plan would like a word.

The next idea is a small image for each moment. For a two-hour film with a picture every 10 seconds:

```text
7,200 seconds ÷ 10 = 720 images = 720 separate requests
```

The images are tiny. The **asking** is what hurts.

## 2. The video game trick

In the 1980s, games had the same problem: lots of little pictures, and not much time to load them. Their answer was the **sprite sheet**. Put all the pictures on one big image, then show only the part you need.

Here's a real one. I drew a short scene of a day passing with a train going by, then packed 25 moments onto one sheet:

![A five by five grid of small pictures showing a night sky, sunrise, a red train crossing at noon, sunset and night again](sprite.webp "One image, 25 previews. Read it like a page: left to right, top to bottom.")

That whole sheet is **18 KB**. One request, and 25 previews are ready before your thumb gets there.

The two-hour film now needs **29 sheets**, not 720 images:

```chart
{
  "type": "bar",
  "height": 240,
  "caption": "Requests needed for a two-hour film with one preview every 10 seconds.",
  "data": {
    "labels": ["Separate images", "5 × 5 sprite sheets", "10 × 10 sprite sheets"],
    "datasets": [{ "label": "Requests", "data": [720, 29, 8] }]
  },
  "options": { "indexAxis": "y" }
}
```

Packing helps the file size too. As JPEGs at the same quality, my 25 separate pictures came to 50 KB, and one sheet was 40 KB. Saving the sheet as WebP brought it down to 18 KB.

## 3. Looking through a tiny window

The browser never cuts the sheet up. It makes a small window, 160 × 90 pixels, and **slides the big picture behind it**.

```mermaid
flowchart TD
  A["Thumb is at 47:20"] --> B["2,840 seconds"]
  B --> C["Preview number 284"]
  C --> D["Sheet 11"]
  D --> E["Column 4, row 1"]
  E --> F["Slide the picture there"]
```

The whole calculation is a few lines:

```js
const EVERY = 10, COLS = 5, ROWS = 5, W = 160, H = 90;

function previewAt(seconds) {
  const n = Math.floor(seconds / EVERY);      // which preview?
  const perSheet = COLS * ROWS;
  const sheet = Math.floor(n / perSheet);     // which sheet?
  const spot = n % perSheet;                  // where on it?
  return { sheet, x: (spot % COLS) * W, y: Math.floor(spot / COLS) * H };
}

previewAt(47 * 60 + 20); // { sheet: 11, x: 640, y: 90 }
```

Then you move the background:

```js
const { sheet, x, y } = previewAt(time);
box.style.backgroundImage = `url(/previews/sheet-${sheet}.jpg)`;
box.style.backgroundPosition = `-${x}px -${y}px`;
```

No video is decoded. It's a little arithmetic and a picture that's already there, which is why it keeps up with your thumb.

## 4. Make your own in one command

FFmpeg can build the sheets for you:

```bash
ffmpeg -i film.mp4 -vf "fps=1/10,scale=160:90,tile=5x5" -start_number 0 -q:v 5 sheet-%d.jpg
```

| Part | What it does |
| --- | --- |
| `fps=1/10` | Keep one frame every 10 seconds |
| `scale=160:90` | Shrink it |
| `tile=5x5` | Lay 25 of them on one sheet |
| `-start_number 0` | Name the first file `sheet-0.jpg`, to match the code above |

## 5. Telling any player where the pictures are

If you use a ready-made player, you don't write that maths. Many players accept a small **WebVTT** file, the same format used for subtitles. But each "subtitle" is a picture location:

```text
WEBVTT

00:00:00.000 --> 00:00:10.000
sheet-0.jpg#xywh=0,0,160,90

00:00:10.000 --> 00:00:20.000
sheet-0.jpg#xywh=160,0,160,90
```

`xywh` means x, y, width, height. So this says "from second 10 to 20, show the box that starts 160 pixels across".

> [!TIP]
> **Go and look.** Open a long YouTube video, open DevTools → Network → Img, and wave your mouse along the bar. You should see sheets like the one above arrive. Once you've spotted them, you can't unsee them.

## 6. The small choices that matter

- **How often?** Every 10 seconds is fine for a film. For a 30-second clip you'd want about one a second.
- **How big a sheet?** Bigger sheets mean fewer requests, but the *first* preview takes longer. Several medium ones are a good balance.
- **When to load?** Fetch the sheet around where the viewer is, then its neighbours. Don't fetch all 29 up front.
- **Spoilers.** That preview might show the final score. Sports apps have a real reason to think about this one.

## TL;DR

- Previews are **separate small pictures** made ahead of time, not frames pulled from the video.
- They're packed into **sprite sheets**, an old video game trick, to cut hundreds of requests to a few.
- The browser **slides the sheet behind a small window**. It's simple arithmetic.
- **One FFmpeg command** makes the sheets, and a WebVTT file tells players how to read them.

A feature you use every day, solved by a trick from when games came on cartridges.

### Sources

- [WebVTT-based thumbnails](https://developer.bitmovin.com/playback/docs/webvtt-based-thumbnails), Bitmovin
- The sprite sheet and its file sizes are from my own small test; real films will be larger
