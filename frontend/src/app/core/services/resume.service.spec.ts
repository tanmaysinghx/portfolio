import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ResumeService } from './resume.service';

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  fetchMock = vi.fn().mockResolvedValue(new Response('{"data":{"accepted":true}}', { status: 202 }));
  vi.stubGlobal('fetch', fetchMock);
  document.body.innerHTML = '<app-footer><a href="/resume/x.pdf"><span>Get</span></a></app-footer><a id="other" href="/blog">Blog</a>';
  document.body.addEventListener('click', e => e.preventDefault());
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('counts résumé clicks and offers the form only once', () => {
  const service = new ResumeService();
  service.start();
  document.querySelector<HTMLElement>('#other')!.click();
  expect(fetchMock).not.toHaveBeenCalled();

  document.querySelector<HTMLElement>('span')!.click();
  expect(fetchMock.mock.calls[0][0]).toBe('/api/resume/download');
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ source: 'footer' });
  vi.runAllTimers();
  expect(service.formOpen()).toBe(true);

  service.close();
  document.querySelector<HTMLElement>('span')!.click();
  vi.runAllTimers();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(service.formOpen()).toBe(false);
});

it('reports the server message when the form is rejected', async () => {
  fetchMock.mockResolvedValue(new Response('{"error":{"code":"invalid_request","message":"Fill in at least one field."}}', { status: 400 }));
  await expect(new ResumeService().send({})).rejects.toThrow('Fill in at least one field.');
});
