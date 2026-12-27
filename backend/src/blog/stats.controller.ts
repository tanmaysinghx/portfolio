import { Body, Controller, Get, HttpCode, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiError } from '../common/api-error.js';
import { SHARE_CHANNELS, requireSlug, type ShareChannel } from '../common/validate.js';
import { VisitorService } from '../common/visitor.service.js';
import { StatsService } from './stats.service.js';

/** Views, likes and shares of a post. */
@Controller('api/stats')
export class StatsController {
  constructor(private readonly stats: StatsService, private readonly visitors: VisitorService) {}

  @Get()
  async get(@Query('slug') slug: unknown) {
    return { ...(await this.stats.forPost(requireSlug(slug))), configured: true };
  }

  @Post()
  @HttpCode(200)
  async record(@Body() body: Record<string, unknown>, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const slug = requireSlug(body['slug']);
    const { action, channel } = body;
    if (action !== 'view' && action !== 'like' && action !== 'share') {
      throw new ApiError(400, 'expected { slug, action: "view" | "like" | "share" }');
    }
    if (action === 'share' && !SHARE_CHANNELS.includes(channel as ShareChannel)) throw new ApiError(400, 'invalid share channel');

    const visitor = this.visitors.identify(request, response);
    const stats =
      action === 'view' ? await this.stats.recordView(slug, visitor)
      : action === 'like' ? await this.stats.recordLike(slug, visitor)
      : await this.stats.recordShare(slug, channel as ShareChannel, visitor);
    return { ...stats, configured: true };
  }
}
