import { Body, Controller, Get, Header, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiError } from '../common/api-error.js';
import { requireSitePath } from '../common/validate.js';
import { VisitorService, optedOut } from '../common/visitor.service.js';
import { InsightsService } from './insights.service.js';
import { NetworkService } from './network.service.js';
import { TrackingService } from './tracking.service.js';

/** A single heartbeat can't claim more than this. The site sends one about every 30 s. */
const MAX_HEARTBEAT_S = 120;

/** First-party analytics: what the site records, and the totals it shows. */
@Controller('api')
export class SiteController {
  constructor(
    private readonly tracking: TrackingService,
    private readonly insights: InsightsService,
    private readonly visitors: VisitorService,
    private readonly networks: NetworkService
  ) {}

  @Get('insights')
  // Vercel's edge answers for a minute, then serves the old copy while it fetches a new one.
  @Header('cache-control', 'public, max-age=0, must-revalidate')
  @Header('cdn-cache-control', 'public, s-maxage=60, stale-while-revalidate=86400')
  getInsights() {
    return this.insights.get();
  }

  @Post('track')
  async track(@Body() body: Record<string, unknown>, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    if (optedOut(request)) {
      response.status(204);
      return;
    }
    const path = requireSitePath(body['path']);
    let visitor: string;
    if (body['type'] === 'pageview') {
      visitor = this.visitors.identify(request, response);
      await this.tracking.pageView(path, visitor);
    } else if (body['type'] === 'engagement') {
      const seconds = body['seconds'];
      if (typeof seconds !== 'number' || !Number.isInteger(seconds) || seconds < 1 || seconds > MAX_HEARTBEAT_S) {
        throw new ApiError(400, `seconds must be a whole number from 1 to ${MAX_HEARTBEAT_S}.`);
      }
      visitor = this.visitors.identify(request, response);
      await this.tracking.engagement(path, seconds, visitor);
    } else {
      throw new ApiError(400, 'type must be pageview or engagement.');
    }
    await this.networks.record(request, visitor);
    response.status(202);
    return { accepted: true };
  }
}
