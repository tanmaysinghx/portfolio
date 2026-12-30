import { Component, computed, inject } from '@angular/core';
import { PortfolioDataService } from '../../services/portfolio-data.service';
import { quoteOfTheDay } from '../../quote-of-the-day';

@Component({
  selector: 'app-daily-quote',
  standalone: true,
  template: `
    <figure class="container m-0 pt-3 min-h-[32px] text-[13px] leading-[20px] text-muted text-right" aria-label="Quote of the day">
      @if (quote(); as q) {
        <blockquote class="inline m-0 font-serif text-[14px] text-fg">“{{ q.text }}”</blockquote>
        <figcaption class="inline ml-2 text-[11px]">{{ q.author }}, {{ q.source }}</figcaption>
      } @else if (!loaded()) {
        <span class="shimmer ml-auto h-3 mt-1 w-[min(420px,80%)]" aria-hidden="true"></span>
      }
    </figure>
  `,
  styles: `
    :host { display: block; }
    /* Clear the string of lights hanging from the header. */
    :host-context([data-theme='christmas']) { padding-top: 16px; }
  `
})
export class DailyQuoteComponent {
  private dataService = inject(PortfolioDataService);
  readonly loaded = this.dataService.quotesLoaded;
  readonly quote = computed(() => quoteOfTheDay(this.dataService.quotes()));
}
