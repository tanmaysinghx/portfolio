import { quoteOfTheDay } from './quote-of-the-day';

describe('quoteOfTheDay', () => {
  const quotes = ['a', 'b', 'c'].map(text => ({ text, author: '', source: '' }));

  it('keeps one quote all day and moves to the next at midnight', () => {
    const morning = quoteOfTheDay(quotes, new Date(2026, 11, 30, 0, 1))!;
    expect(quoteOfTheDay(quotes, new Date(2026, 11, 30, 23, 59))).toBe(morning);
    const next = quoteOfTheDay(quotes, new Date(2026, 11, 31, 0, 1))!;
    expect(quotes.indexOf(next)).toBe((quotes.indexOf(morning) + 1) % 3);
  });

  it('returns nothing until quotes load', () => {
    expect(quoteOfTheDay([])).toBeUndefined();
  });
});
