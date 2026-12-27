import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../common/api-error.js';
import { readCookie } from '../common/cookies.js';
import { AdminSessionService } from './admin-session.service.js';

export const ADMIN_COOKIE = 'portfolio_admin';

/** Lets only a signed-in dashboard session through. */
@Injectable()
export class AdminSessionGuard implements CanActivate {
  constructor(private readonly sessions: AdminSessionService) {}

  canActivate(context: ExecutionContext): boolean {
    if (!this.sessions.verify(readCookie(context.switchToHttp().getRequest<Request>(), ADMIN_COOKIE))) throw new ApiError(401, 'Sign in to continue.');
    return true;
  }
}
