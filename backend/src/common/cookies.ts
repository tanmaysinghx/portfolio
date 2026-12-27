import type { Request, Response } from 'express';

export function readCookie(request: Request, name: string): string | undefined {
  return request.headers.cookie?.split(';').map(c => c.trim()).find(c => c.startsWith(`${name}=`))?.slice(name.length + 1);
}

/** Cookies are Secure except on a plain-http local site. */
export function setCookie(request: Request, response: Response, cookie: string): void {
  const insecure = request.headers.origin?.startsWith('http://');
  response.append('set-cookie', `${cookie}; HttpOnly${insecure ? '' : '; Secure'}`);
}
