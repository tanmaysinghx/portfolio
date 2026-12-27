import { Body, Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiError } from '../common/api-error.js';
import { RESUME_SOURCES, requireContact, type ResumeSource } from '../common/validate.js';
import { VisitorService, optedOut } from '../common/visitor.service.js';
import { ResumeService } from './resume.service.js';

@Controller('api/resume')
export class ResumeController {
  constructor(private readonly resume: ResumeService, private readonly visitors: VisitorService) {}

  @Post('download')
  async download(@Body() body: Record<string, unknown>, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const source = body['source'] as ResumeSource;
    if (!RESUME_SOURCES.includes(source)) throw new ApiError(400, `source must be one of ${RESUME_SOURCES.join(', ')}.`);
    if (optedOut(request)) {
      response.status(204);
      return;
    }
    await this.resume.recordDownload(source, this.visitors.identify(request, response));
    response.status(202);
    return { accepted: true };
  }

  /** The optional form. Every field may be blank, but not all of them. */
  @Post('contact')
  @HttpCode(201)
  async contact(@Body() body: Record<string, unknown>, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const details = requireContact(body);
    // "website" is a hidden field that only bots fill in. They get the usual answer.
    if (!body['website']) await this.resume.saveContact(details, this.visitors.identify(request, response));
    return { accepted: true };
  }
}
