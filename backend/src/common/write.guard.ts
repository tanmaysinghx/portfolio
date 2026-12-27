import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';

import { ApiError } from './api-error.js';

/** Accepts only JSON writes, and only from our own pages. Browsers always send Origin on a cross-site POST. */
@Injectable()
export class WriteGuard implements CanActivate {

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'DELETE'].includes(request.method)) return true; // DELETE has no body, and needs a bearer token or a SameSite=Strict cookie
    const origin = request.headers.origin;
    if (origin && URL.parse(origin)?.host !== request.headers.host) throw new ApiError(403, 'Requests from other sites are not allowed.');
    if (!request.is('application/json')) throw new ApiError(415, 'Send the request body as JSON.');
    if (!request.body || typeof request.body !== 'object' || Array.isArray(request.body)) throw new ApiError(400, 'The request body must be a JSON object.');
    return true;
  }
}
