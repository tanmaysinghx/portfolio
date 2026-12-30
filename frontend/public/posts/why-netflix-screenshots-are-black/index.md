---
title: Why your Netflix screenshot is black
description: You can see the film, but your screenshot can't. A simple look at DRM, secret keys your own device won't show you, and the protected path from the server to your eyes.
tags: [streaming, video, web-security, fundamentals]
cover: listing-cover.svg
ogImage: cover.png
coverAlt: Two ink-drawn phones with a camera between them; the first shows mountains and a sun, the second shows a solid black screen
featured: true
---

You pause on the perfect frame. You take a screenshot to send to the group chat. You open it, and there it is: the pause button, the subtitles, and a big **black rectangle** where the film should be.

Your screen clearly showed the picture. You were looking at it. So how can your own device not know what was on its own screen?

Because part of your device is **keeping a secret from the rest of it**.

## 1. Two layers, one screen

What you see looks like one picture. On many devices it's really several layers combined just before they reach the display.

![On the left, buttons and protected video are joined on the way to the display. On the right, the screenshot contains the buttons and a black hole where the video would be](layers.svg "Simplified. The screenshot tool gets the normal layer and a gap where the protected one should be.")

- **Normal layers** hold buttons, subtitles and your other apps. Any screenshot tool can ask for them.
- **A protected layer** holds the film. The system refuses to give it to anything except an approved display.

The screenshot isn't broken. It faithfully recorded everything it was *allowed* to see.

Android spells this out. An app can mark its window with `FLAG_SECURE`, and Google's documentation says that when a screenshot is taken, "the resulting image is blank". Windows has a similar setting that shows a window on the monitor while it appears "with no content" everywhere else.

## 2. Why bother? The locked box problem

Suppose you run a streaming service. You want millions of people to *watch* a film but not *keep* it.

The obvious step is to encrypt it. But then you have to give viewers the key, and the viewer is exactly the person you're worried about:

| Situation | Who has the key? | Who might copy it? |
| --- | --- | --- |
| Sending a private message | Your friend | A stranger in the middle |
| Streaming a film | The viewer | **The viewer** |

HTTPS solves the first one. It doesn't help with the second. That needs **DRM**, digital rights management. Its odd goal is to let your device *use* a key without letting you *have* it.

Picture a film in a locked box, delivered with a sealed robot. The robot can open the box and project the film on your wall. It won't hand you the key, however nicely you ask.

## 3. How your device gets a key it won't show you

That robot is a piece of software or hardware called a **CDM**, a Content Decryption Module. In a browser, the page talks to it through a web standard called **Encrypted Media Extensions**.

```mermaid
sequenceDiagram
  participant P as Web page
  participant C as CDM (the sealed robot)
  participant L as Licence server
  P->>P: This video is encrypted
  P->>C: Here is the info about its key
  C-->>P: A sealed request
  P->>L: Pass it on, with your login
  L->>L: Has this person paid? What device?
  L-->>P: A sealed licence
  P->>C: Pass it back
  C->>C: Unlock the key, decrypt the video
  Note over P,C: The page never sees the key
```

The web page is only a **postman**. It carries two sealed envelopes and can't read either one.

The licence can also carry rules, such as an expiry date. That's how a downloaded film can stop playing after a while even though the file is still on your phone.

> [!NOTE]
> The web standard doesn't include any DRM of its own. Its first page says it "does not define a content protection or Digital Rights Management system". It defines how a page *talks* to one.

### One film, several robots

Different devices use different systems:

| System | From | You'll meet it on |
| --- | --- | --- |
| **Widevine** | Google | Android, Chrome, many TVs |
| **FairPlay** | Apple | iPhone, iPad, Mac, Apple TV |
| **PlayReady** | Microsoft | Windows, Xbox, many TVs |

A standard called **Common Encryption** lets different systems unlock the same encrypted video, so a service doesn't always need a separate copy for each.

## 4. Why the same film can look worse on another device

Not all robots are equally tough. Widevine has levels:

```mermaid
flowchart LR
  F[Encrypted film] --> Q{How well can this device guard it?}
  Q -->|"L1: inside secure hardware"| H["HD, 4K and HDR on most platforms"]
  Q -->|"L3: ordinary software"| S["Often limited to lower quality"]
```

- **L1:** decryption and video processing happen in a walled-off part of the hardware. Even the operating system can't peek in.
- **L3:** everything happens in ordinary software. That's easier to attack, so services often hold back their best quality.

It's up to each service, which leads to odd results. Netflix's own [browser list](https://help.netflix.com/en/node/23742) gives Safari on a Mac up to 4K, Chrome on the same Mac up to 1080p, and Edge on it up to 720p. The screen and the internet connection are the same. The level of trust isn't.

## 5. The cable is guarded too

There's one more gap. If the video leaves your laptop over HDMI, couldn't you record the cable?

That's the job of **HDCP**. The laptop and the TV check each other, then encrypt the video while it's on the wire. If a cable, adapter or old projector fails that check, you may get a lower resolution, an error, or our old friend the black screen.

```mermaid
flowchart LR
  A[Encrypted file] --> B[Protected decryption]
  B --> C[Protected memory]
  C --> D[Protected layer]
  D -->|HDCP| E[TV]
  E --> F[Your eyes]
  D -.-x|blocked| G[Screenshot]
```

The film stays guarded the whole way. The first unprotected point is the light leaving the screen.

## 6. So does it work?

Partly. DRM doesn't make copying impossible, and pirated films clearly exist. What it does is stop **casual** copying, and it meets the terms studios set before they license a film.

It also has real costs:

- Fair uses, like a still for a review or a class, get blocked along with piracy.
- Honest customers get the black screens and the resolution limits.
- Sometimes your perfectly legal projector just doesn't pass the test.

You can think it's reasonable or think it's a nuisance. Either way, the engineering is fascinating: a machine you own, holding a secret from you, in your own living room.

## TL;DR

- The film sits in a **protected layer** that screenshot tools aren't allowed to read, so they get black.
- **DRM** lets a device use a key without revealing it.
- The page only **passes sealed messages** between the CDM and the licence server.
- Devices with **stronger hardware protection** are usually trusted with better quality.
- **HDCP** guards the cable between your device and the TV.

Your phone knows exactly what was on the screen. It just isn't allowed to tell you.

### Sources

- [Encrypted Media Extensions](https://www.w3.org/TR/encrypted-media/), W3C
- [Widevine security levels](https://developer.bitmovin.com/playback/docs/widevine-security-levels-in-web-video-playback), Bitmovin
- [Protecting activities with FLAG_SECURE](https://developer.android.com/security/fraud-prevention/activities), Android
- [SetWindowDisplayAffinity](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowdisplayaffinity), Microsoft
- Exact behaviour varies by device, browser and app; the layer drawing is a simplified model
