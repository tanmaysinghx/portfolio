import { Quote } from './models/portfolio.model';

/** Steps through the list one quote per day, changing at the visitor's local midnight. */
export function quoteOfTheDay(quotes: Quote[], now = new Date()): Quote | undefined {
  const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000;
  return quotes[day % quotes.length];
}
