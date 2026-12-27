import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';

import { ApiError } from './api-error.js';

/** Accepts only JSON writes, and only from our own pages. Browsers always send Origin on a cross-site POST. */
@Injectable()
export class WriteGuard implements CanActivate {

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'DELETE'].includes(request.method)) return true; // DELETE has no body and needs a bearer token
    const origin = request.headers.origin;
    if (origin && URL.parse(origin)?.host !== request.headers.host) throw new ApiError(403, 'origin not allowed');
    if (!request.is('application/json')) throw new ApiError(415, 'JSON required');
    if (!request.body || typeof request.body !== 'object' || Array.isArray(request.body)) throw new ApiError(400, 'invalid JSON');
    return true;
  }
}
