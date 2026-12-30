import { Directive, ElementRef, OnInit, inject } from '@angular/core';

/** Shimmers behind an image until it has loaded, or failed to. */
@Directive({
  selector: 'img[appShimmer]',
  standalone: true,
  host: { '(load)': 'done()', '(error)': 'done()' }
})
export class ShimmerImageDirective implements OnInit {
  private readonly image = inject<ElementRef<HTMLImageElement>>(ElementRef).nativeElement;

  ngOnInit(): void {
    if (!this.image.complete) this.image.classList.add('shimmer');
  }

  done(): void {
    this.image.classList.remove('shimmer');
  }
}
