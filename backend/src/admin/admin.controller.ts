import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiError } from '../common/api-error.js';
import { readCookie, setCookie } from '../common/cookies.js';
import { InsightsService } from '../site/insights.service.js';
import { AdminSessionService, SESSION_SECONDS } from './admin-session.service.js';

const COOKIE = 'portfolio_admin';

/** Sign-in and data for the private /admin dashboard. */
@Controller('api/admin')
export class AdminController {
  constructor(private readonly sessions: AdminSessionService, private readonly insights: InsightsService) {}

  @Get()
  get(@Req() request: Request) {
    if (!this.sessions.verify(readCookie(request, COOKIE))) throw new ApiError(401, 'Sign in to continue.');
    return this.insights.get();
  }

  @Post()
  @HttpCode(200)
  async post(@Body() body: Record<string, unknown>, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const logout = body['action'] === 'logout';
    const token = logout ? '' : await this.sessions.login(body['email'], body['password']);
    setCookie(request, response, `${COOKIE}=${token}; SameSite=Strict; Path=/api/admin; Max-Age=${logout ? 0 : SESSION_SECONDS}`);
    return { ok: true };
  }
}
