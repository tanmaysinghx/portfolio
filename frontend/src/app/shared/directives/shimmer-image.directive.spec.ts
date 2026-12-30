import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ShimmerImageDirective } from './shimmer-image.directive';

@Component({ imports: [ShimmerImageDirective], template: `<img appShimmer alt="">` })
class Host {}

describe('ShimmerImageDirective', () => {
  for (const event of ['load', 'error']) {
    it(`stops shimmering on ${event}`, () => {
      const complete = vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
      const fixture = TestBed.createComponent(Host);
      fixture.detectChanges();
      const image = fixture.nativeElement.querySelector('img') as HTMLImageElement;
      expect(image.classList.contains('shimmer')).toBe(true);
      image.dispatchEvent(new Event(event));
      expect(image.classList.contains('shimmer')).toBe(false);
      complete.mockRestore();
    });
  }
});
