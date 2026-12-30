---
title: Why do dark scenes look so blocky?
description: Night scenes turn into muddy squares while bright ones look perfect. I compressed a moonlit sky and a storm of confetti to show what video compression throws away, and why.
tags: [video, streaming, ffmpeg, fundamentals]
cover: listing-cover.svg
ogImage: cover.png
coverAlt: A pale moon in a dark blue sky whose glow has broken into chunky square steps
featured: true
---

The hero walks into a dark forest. The music drops. This is the scene everyone's been talking about, and on your screen it looks like **a pile of dark grey Lego**.

You're paying for HD. Your internet is fine. The daytime scene a minute ago was gorgeous. So why does the night fall apart?

I made my own night to find out, and then I ruined it on purpose.

## 1. Let's break a sky

I drew a moonlit sky, then squeezed it hard, to about 46 kbps. That's far lower than a real service would use, so the damage is easy to see. Then I brightened both pictures by the same amount.

![Top: a smooth blue glow around the moon. Bottom: the same scene after compression, with square blocks, vertical bands and purple and green blotches](dark-comparison.webp "Same scene, brightened equally. Look for squares, stripes and stray colours in the lower one.")

The moon survived. The edge of the hill mostly did. What died was the part with *nothing in it*: the soft, slow glow.

That's the strange thing about compression. It's good at objects and bad at **gentle nothing**.

## 2. Why video has to throw things away

Raw 1080p video at 24 frames a second, in the usual 8-bit format, is about 600 Mbps. A streaming service might send you 5. So over 99% has to go, without you noticing.

It uses three big tricks:

| Trick | The idea | Goes wrong when… |
| --- | --- | --- |
| **Don't repeat yourself** | "Same as the last frame, but moved a bit" | Everything changes at once |
| **Blur the colour** | Eyes see brightness better than colour, so keep only a quarter of the colour detail | Tiny, bright-coloured things |
| **Round it off** | Cut the frame into blocks and drop faint detail | **The faint detail was the whole picture** |

The third one is what kills your night scene. In a bright street, the faint detail is noise nobody misses. In a dark forest, faint detail is *all there is*.

## 3. Darkness has very few steps

There's a second problem. Common 8-bit video has at most 256 levels of brightness, and a dark scene uses only the bottom few.

I counted. My whole night sky used just **41** different brightness levels in 8-bit. In 10-bit, the same sky had **160**.

![Two dark strips. The upper one is made of a few visible steps and the lower one fades smoothly](steps.webp "With few steps you see a staircase. With many, you see a ramp.")

Stretch 41 steps across a wide TV and each one becomes a stripe you can see. That's called **banding**. Netflix cares enough about it to have built a detector, [CAMBI](https://github.com/Netflix/vmaf/blob/master/resource/doc/cambi.md), which scores a video from 0 (no banding) up to about 24 ("unwatchable"). Around 5, it "starts to become slightly annoying".

And then your room joins in. With the lights off and the TV turned up, banding is easier to see. So the *perfect* setting for a scary film is also the perfect setting for spotting its flaws.

## 4. The opposite monster: confetti

If dark scenes suffer because they're too quiet, confetti suffers because it's **too loud**.

![Left: a simple cartoon person talking in front of a plain wall. Right: hundreds of coloured confetti pieces on a blue sky](easy-vs-hard.webp "Easy and hard. The left is nearly the same in every frame. The right never repeats.")

Remember trick one, "same as the last frame, but moved a bit"? With 700 spinning pieces all going their own way, there's no useful last frame.

I compressed three scenes with exactly the same quality setting and let the encoder use whatever it needed:

```chart
{
  "type": "bar",
  "height": 250,
  "caption": "Measured with x264 at CRF 23, on my own 720p test scenes. Same quality setting, very different appetite.",
  "data": {
    "labels": ["Person talking", "Moonlit night", "Confetti"],
    "datasets": [{ "label": "Data needed (kbps)", "data": [83, 184, 2867] }]
  },
  "options": { "indexAxis": "y" }
}
```

Confetti needed about **34 times** more data than a talking head. If your connection can't supply it, the picture goes soft and blocky at the exact moment your team lifts the trophy.

Rain, snow, waves, grass and crowds are all confetti in disguise.

```mermaid
flowchart TD
  A[A tricky scene] --> B{What kind?}
  B -->|"Dark and smooth"| C[Too little detail to protect]
  B -->|"Busy and moving"| D[Too much detail to send]
  C --> E[Stripes and squares]
  D --> F[Mush and blocks]
```

## 5. How the pros fix it

- **More levels.** 10-bit video gives four times as many brightness steps. It's standard for HDR.
- **Spend more on the dark.** Encoders can be told to give dark areas extra care. In x264 that's one setting:

```bash
ffmpeg -i night.mov -c:v libx264 -crf 20 -x264-params aq-mode=3 night.mp4
```

- **Add a little noise.** It sounds mad, but a fine sprinkle of grain hides the stripes by breaking up their edges. It's called **dithering**.
- **Fake the film grain.** Real grain is confetti: random in every frame. The AV1 format can remove it, send a short *description* of it, and let your device sprinkle fresh grain on top.

That last one is my favourite. Your TV may be showing you grain that **never crossed the internet**.

## 6. What you can do tonight

1. **Turn on a dim lamp** behind the TV. A bit of light in the room hides a lot.
2. **Turn off "vivid" or "dynamic" mode.** Film or cinema mode doesn't lift the shadows as much.
3. **Check the quality setting.** Apps often drop to a lower quality to save data.
4. **Pick the HDR version** if your screen supports it, for those extra brightness steps.

## TL;DR

- Compression drops faint detail, and a dark scene is **made of faint detail**.
- Dark scenes use few brightness levels, so smooth glows turn into **stripes**. My sky had only 41.
- Confetti fails for the opposite reason: **nothing repeats**, so it needs far more data.
- 10-bit video, smarter encoding and a sprinkle of noise all help. So does a lamp.

The night was never empty. It was full of tiny differences, and those are the first thing to go.

### Sources

- [CAMBI banding detector](https://github.com/Netflix/vmaf/blob/master/resource/doc/cambi.md), Netflix
- [Chroma subsampling](https://en.wikipedia.org/wiki/Chroma_subsampling) and [Film grain](https://en.wikipedia.org/wiki/Film_grain), Wikipedia
- The scenes and measurements are mine: computer-drawn clips, 4 seconds each. Real footage will give different numbers
