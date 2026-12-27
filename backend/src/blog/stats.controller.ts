import { Body, Controller, Get, HttpCode, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiError } from '../common/api-error.js';
import { SHARE_CHANNELS, requireSlug, type ShareChannel } from '../common/validate.js';
import { VisitorService, optedOut } from '../common/visitor.service.js';
import { StatsService } from './stats.service.js';

/** Views, likes and shares of a post. */
@Controller('api/stats')
export class StatsController {
  constructor(private readonly stats: StatsService, private readonly visitors: VisitorService) {}

  @Get()
  get(@Query('slug') slug: unknown) {
    return this.stats.forPost(requireSlug(slug));
  }

  @Post()
  @HttpCode(200)
  record(@Body() body: Record<string, unknown>, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const slug = requireSlug(body['slug']);
    const { action, channel } = body;
    if (action !== 'view' && action !== 'like' && action !== 'share') {
      throw new ApiError(400, 'action must be view, like or share.');
    }
    if (action === 'share' && !SHARE_CHANNELS.includes(channel as ShareChannel)) {
      throw new ApiError(400, `channel must be one of ${SHARE_CHANNELS.join(', ')}.`);
    }

    // A view is recorded without asking, unlike a like or a share, so it follows Do Not Track.
    if (action === 'view' && optedOut(request)) return this.stats.forPost(slug);

    const visitor = this.visitors.identify(request, response);
    if (action === 'view') return this.stats.recordView(slug, visitor);
    if (action === 'like') return this.stats.recordLike(slug, visitor);
    return this.stats.recordShare(slug, channel as ShareChannel, visitor);
  }
}
