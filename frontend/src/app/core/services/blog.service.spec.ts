import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { BlogService } from './blog.service';

describe('Blog reactions', () => {
  let service: BlogService;
  let http: HttpTestingController;
  beforeEach(() => {
    localStorage.removeItem('blog:liked');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BlogService); http = TestBed.inject(HttpTestingController);
    http.expectOne('/posts/index.json').flush([]);
  });
  afterEach(() => { http.verify(); localStorage.removeItem('blog:liked'); });
  it('does not remember a failed like and allows a successful retry', async () => {
    const failed = service.like('example');
    const assertion = expect(failed).rejects.toBeTruthy();
    http.expectOne('/api/stats').flush({}, { status: 503, statusText: 'Unavailable' });
    await assertion;
    expect(service.hasLiked('example')).toBe(false);
    const retry = service.like('example');
    http.expectOne('/api/stats').flush({ data: { views: 2, likes: 1 } });
    await expect(retry).resolves.toEqual({ views: 2, likes: 1 });
    expect(service.hasLiked('example')).toBe(true);
  });
  it('rejects a malformed response or SPA fallback instead of claiming success', async () => {
    for (const response of [{ views: 2, likes: 1 }, { data: { views: -1, likes: 0 } }, '<html>fallback</html>']) {
      const pending = service.like('example'); const assertion = expect(pending).rejects.toThrow();
      http.expectOne('/api/stats').flush(response); await assertion;
      expect(service.hasLiked('example')).toBe(false);
    }
  });
});
