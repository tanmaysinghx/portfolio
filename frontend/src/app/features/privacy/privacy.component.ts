import { Component } from '@angular/core';

/** Keep this in step with what the backend stores (backend/migrations). */
@Component({
  selector: 'app-privacy',
  template: `
    <main class="container py-16 md:py-24">
      <article class="max-w-[680px]">
        <h1 class="m-0 mb-4 text-[clamp(34px,4vw,48px)] font-medium tracking-[-0.035em] leading-[1.1]">Privacy</h1>
        <p>This is my personal site. I look at how it’s used to see which articles are worth writing more of. I don’t show ads or sell data.</p>

        <h2>What is recorded when you visit</h2>
        <ul>
          <li>The pages you open, how long you actively read them, and any likes, shares or résumé downloads.</li>
          <li>Your IP address, the approximate location it points to, and your internet provider.</li>
          <li>A random ID in a cookie, which lasts up to a year, so that repeat visits count as one person.</li>
        </ul>
        <p>I also use Vercel Web Analytics, from the company that hosts this site. It counts page views, referring sites, countries, browsers and devices, without cookies.</p>
        <p>Your browser also remembers a few things for you, such as where you stopped reading.</p>

        <h2>What you choose to send</h2>
        <p>If you comment, your name and comment are stored and shown publicly. If you fill in the form after downloading my résumé, only I see those details, and I use them to reply to you.</p>

        <h2>Where it is kept</h2>
        <p>The site runs on Vercel and its database is hosted by Aiven. Only I can see visitor records. I keep them until I clear out old data, and there is no fixed schedule for that.</p>

        <h2>Your choices</h2>
        <p>Turn on Do Not Track or Global Privacy Control in your browser, and your visits, reading time, IP address and résumé downloads are not recorded, and Vercel Web Analytics is not loaded. To see or delete what I have about you, <a href="mailto:tanmaysinghx@gmail.com" class="text-accent">email me</a>.</p>
      </article>
    </main>`,
  styles: [`
    p, li { font-size: 16px; line-height: 1.7; color: var(--muted); } p { margin: 0 0 16px; }
    ul { margin: 0 0 16px; padding-left: 20px; list-style: disc; } li { margin-bottom: 6px; }
    h2 { font-size: 21px; font-weight: 500; letter-spacing: -.02em; margin: 36px 0 10px; }
  `]
})
export class PrivacyComponent {}
