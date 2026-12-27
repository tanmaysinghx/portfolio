import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiError } from '../common/api-error.js';
import { setCookie } from '../common/cookies.js';
import { requireId, requireSlug } from '../common/validate.js';
import { ResumeService } from '../resume/resume.service.js';
import { InsightsService } from '../site/insights.service.js';
import { AdminSessionService, SESSION_SECONDS } from './admin-session.service.js';
import { ADMIN_COOKIE, AdminSessionGuard } from './admin-session.guard.js';
import { CLEANUP_TARGETS, MaintenanceService, type CleanupTarget } from './maintenance.service.js';
import { VisitorsService } from './visitors.service.js';

const MAX_AGE_DAYS = 3650;

/** Sign-in and data for the private /admin dashboard. */
@Controller('api/admin')
export class AdminController {
  constructor(
    private readonly sessions: AdminSessionService,
    private readonly insights: InsightsService,
    private readonly visitors: VisitorsService,
    private readonly resume: ResumeService,
    private readonly maintenance: MaintenanceService
  ) {}

  @Post()
  @HttpCode(200)
  async post(@Body() body: Record<string, unknown>, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const logout = body['action'] === 'logout';
    const token = logout ? '' : await this.sessions.login(body['email'], body['password']);
    setCookie(request, response, `${ADMIN_COOKIE}=${token}; SameSite=Strict; Path=/api/admin; Max-Age=${logout ? 0 : SESSION_SECONDS}`);
    return { ok: true };
  }

  @Get()
  @UseGuards(AdminSessionGuard)
  async overview() {
    const [insights, daily] = await Promise.all([this.insights.get(), this.visitors.daily()]);
    return { ...insights, daily };
  }

  /** Newest first. `slug` keeps only people who opened that post. */
  @Get('visitors')
  @UseGuards(AdminSessionGuard)
  listVisitors(@Query() query: Record<string, unknown>) {
    const page = query['page'] === undefined ? 1 : Number(query['page']);
    if (!Number.isInteger(page) || page < 1 || page > 10_000) throw new ApiError(400, 'page must be a whole number from 1.');
    return this.visitors.list(page, query['slug'] ? requireSlug(query['slug']) : '');
  }

  @Get('resume')
  @UseGuards(AdminSessionGuard)
  resumeReport() {
    return this.resume.report();
  }

  @Delete('resume/contacts/:id')
  @UseGuards(AdminSessionGuard)
  async removeContact(@Param('id') rawId: string) {
    const id = requireId(rawId, 'contact');
    if (!(await this.resume.removeContact(id))) throw new ApiError(404, 'Contact not found.');
    return { id, deleted: true };
  }

  @Get('database')
  @UseGuards(AdminSessionGuard)
  database() {
    return this.maintenance.report();
  }

  /** Counts the matching rows. Deletes them only with `confirm: true`. */
  @Post('cleanup')
  @HttpCode(200)
  @UseGuards(AdminSessionGuard)
  async cleanup(@Body() body: Record<string, unknown>) {
    const target = body['target'] as CleanupTarget;
    const olderThanDays = body['olderThanDays'];
    if (!CLEANUP_TARGETS.includes(target)) throw new ApiError(400, `target must be one of ${CLEANUP_TARGETS.join(', ')}.`);
    if (typeof olderThanDays !== 'number' || !Number.isInteger(olderThanDays) || olderThanDays < 0 || olderThanDays > MAX_AGE_DAYS) {
      throw new ApiError(400, `olderThanDays must be a whole number from 0 to ${MAX_AGE_DAYS}.`);
    }
    const deleted = body['confirm'] === true;
    const rows = await (deleted ? this.maintenance.remove(target, olderThanDays) : this.maintenance.count(target, olderThanDays));
    return { target, olderThanDays, rows, deleted };
  }
}
