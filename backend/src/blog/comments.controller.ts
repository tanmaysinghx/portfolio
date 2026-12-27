import { Body, Controller, Get, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { ApiError } from '../common/api-error.js';
import { requireCommentBody, requireCommentName, requireSlug } from '../common/validate.js';
import { VisitorService } from '../common/visitor.service.js';
import { CommentsService } from './comments.service.js';

@Controller('api/comments')
export class CommentsController {
  constructor(private readonly comments: CommentsService, private readonly visitors: VisitorService) {}

  @Get()
  async list(@Query('slug') slug: unknown) {
    return { comments: await this.comments.listPublished(requireSlug(slug)) };
  }

  @Post()
  async create(@Body() input: Record<string, unknown>, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const slug = requireSlug(input['slug']);
    if (typeof input['name'] !== 'string' || typeof input['body'] !== 'string') throw new ApiError(400, 'expected { slug, name, body }');
    const name = requireCommentName(input['name']);
    const body = requireCommentBody(input['body']);

    // Honeypot: people never see this field. Pretend it worked so bots learn nothing.
    if (typeof input['website'] === 'string' && input['website'].trim()) {
      return { comment: { id: randomUUID(), name, body, createdAt: new Date() }, status: 'pending' };
    }
    return this.comments.create(slug, name, body, this.visitors.identify(request, response));
  }
}
