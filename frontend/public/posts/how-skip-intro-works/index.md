---
title: How does "Skip intro" know where the intro is?
description: The skip button appears at just the right second, in every episode. I hid the same tune in two fake episodes and got a small program to find it, to the second.
tags: [streaming, video, fundamentals, product-engineering]
cover: listing-cover.svg
ogImage: cover.png
coverAlt: Two ink-drawn sound waves with a matching rust-coloured section at different positions, and a Skip intro button
featured: true
---

*Ta-dum.* A minute of story. Then the theme song starts, and in the corner, right on time: **Skip intro**.

In the next episode, the theme starts at a completely different moment. The button is still on time.

In 2022, Netflix said people press it **136 million times on a typical day**, saving 195 years of life between them. Do the division and that's about 45 seconds a press.

So who's sitting there writing down when every theme song starts?

## 1. It began with impatient people

The idea came from watching what viewers already did. Netflix was considering plain 10-second skip buttons. Then its research showed that about 15% of the time, members were **manually jumping ahead within the first five minutes** of a series.

They weren't bored with the show. They were hunting for the end of the theme song.

It started small: 250 series, in three countries, on the web only. TVs got it in August 2017.

## 2. The clue hiding in plain sight

How would *you* find the intro without being told?

You'd notice it's **the same every time**. The story changes in each episode and the theme doesn't. So:

> **The intro is the part that two episodes have in common.**

You don't need to understand music, or read the titles, or know what an intro *is*. You need to find a match.

## 3. Shazam for theme songs

You can't just compare the files byte by byte. Two episodes are compressed separately, so even the same tune ends up as different numbers.

So you compare **fingerprints**. For each moment, write down a few simple facts: which notes are strong? Which are getting louder? That gives a short code that hardly changes when the sound is squashed or a bit noisy.

It's like recognising a friend by their walk. The clothes change every day, and the walk doesn't.

```mermaid
flowchart LR
  A[Episode 1 sound] --> B[Fingerprints]
  C[Episode 2 sound] --> D[Fingerprints]
  B --> E{Longest matching run?}
  D --> E
  E --> F["Intro: start and end"]
  F --> G[Show the button]
```

## 4. I tried it

I wrote a small program that makes two fake "episodes", two minutes each, from random music. Then I hid the **same 30-second tune** in both, at different places, and added different background noise to each so they'd never match exactly.

Then I compared every moment of one with every moment of the other. Dark means "these sound alike".

![A square grid comparing two episodes. It is mostly faint speckle, with one clear diagonal line starting at 48 seconds in episode 1 and 21 seconds in episode 2](match.webp "Episode 1 runs down and episode 2 runs across. The diagonal line is the shared tune.")

There's the intro. A **diagonal line** means both episodes keep matching as time moves forward, second after second. The rest is coincidence.

The program knew nothing about where I'd hidden the tune. Here's what it said:

| | I hid it at | It found it at |
| --- | --- | --- |
| Episode 1 | 48 s | **48.0 s** |
| Episode 2 | 21 s | **21.0 s** |
| Length | 30 s | **29.5 s** |

The heart of it is short:

```python
# a, b: one row of yes/no facts per moment, for each episode
same = (a[:, None] == b[None]).mean(axis=2)   # how alike is every pair of moments?

for shift in range(-len(b) + 1, len(a)):      # slide one episode along the other
    line = np.diagonal(same, -shift)          # one diagonal of the picture
    # remember the longest stretch where `line` stays above 0.8
```

> [!NOTE]
> Mine is a toy with clean, made-up music. But the idea is real: a popular open-source add-on for the Jellyfin media server [compared audio fingerprints](https://github.com/ConfusedPolarBear/intro-skipper) to find intros. Netflix hasn't published the details of how it does this, as far as I could find.

## 5. Real shows fight back

| The trap | What goes wrong | A fix |
| --- | --- | --- |
| "Previously on…" | It repeats clips from other episodes | Only accept long, unbroken matches |
| A tune used in many scenes | The background music matches as well | Look only near the start |
| New theme each season | Season 2 doesn't match season 1 | Compare neighbouring episodes |
| A first episode with no intro | Nothing to find | Show no button |
| An opening that changes every week | The picture differs, the tune may not | Trust the sound |

The Jellyfin add-on has rules just like these. It looks only in the first quarter of an episode, or the first 10 minutes, whichever is shorter. And it accepts only matches between 15 seconds and 2 minutes.

Those limits aren't clever. They're **common sense written as code**, and they do a huge share of the work.

## 6. Getting it wrong is worse than not trying

Imagine the button jumps 5 seconds too far and skips the line that explains the murder. You'd never trust it again.

So a good system is *shy*:

- If the match is weak, **don't show the button**.
- Land a touch **early** rather than late. Hearing the last note is fine. Missing a line isn't.
- Have a **person check** the big shows.

And it's a button, not automatic, for a good reason. Some theme songs are the best part.

## TL;DR

- The intro is **the part two episodes share**, so you can find it without understanding it.
- Compare **audio fingerprints**, not raw files, because every copy is slightly different.
- A shared section shows up as a **diagonal line**. My toy version found it to within half a second.
- Simple limits on place and length avoid most mistakes.
- When unsure, **show nothing**.

Someone at Netflix noticed people fumbling with a slider, and gave them back 45 seconds. Good features often start like that.

### Sources

- [Looking back on the origin of Skip Intro](https://about.netflix.com/en/news/looking-back-on-the-origin-of-skip-intro-five-years-later), Netflix, 2022
- [Intro Skipper](https://github.com/ConfusedPolarBear/intro-skipper), an archived Jellyfin plugin
- [Chromaprint](https://acoustid.org/chromaprint), an open-source audio fingerprint library
