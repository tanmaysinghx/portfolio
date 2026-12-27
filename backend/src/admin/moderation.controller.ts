import { Body, Controller, Delete, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { CommentsService, type CommentStatus } from '../blog/comments.service.js';
import { ApiError } from '../common/api-error.js';
import { requireSlug } from '../common/validate.js';
import { AdminTokenGuard } from './admin-token.guard.js';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Comment moderation, for curl and scripts. */
@Controller('api/v1/admin/comments')
@UseGuards(AdminTokenGuard)
export class ModerationController {
  constructor(private readonly comments: CommentsService) {}

  @Get()
  list(@Query() query: Record<string, unknown>) {
    const limit = query['limit'] === undefined ? 50 : Number(query['limit']);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new ApiError(400, 'limit must be from 1 to 100.');
    return this.comments.listForReview(
      requireStatus(query['status'] ?? 'pending'),
      query['slug'] ? requireSlug(query['slug']) : '',
      limit,
      query['after'] ? requireId(query['after']) : ''
    );
  }

  @Patch(':id')
  async update(@Param('id') rawId: string, @Body() body: Record<string, unknown>) {
    const id = requireId(rawId);
    const status = requireStatus(body['status']);
    if (!(await this.comments.setStatus(id, status))) throw new ApiError(404, 'Comment not found.');
    return { id, status };
  }

  @Delete(':id')
  async remove(@Param('id') rawId: string) {
    const id = requireId(rawId);
    if (!(await this.comments.remove(id))) throw new ApiError(404, 'Comment not found.');
    return { id, deleted: true };
  }
}

function requireId(value: unknown): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new ApiError(400, 'Invalid comment id.');
  return value.toLowerCase();
}

function requireStatus(value: unknown): CommentStatus {
  if (value !== 'pending' && value !== 'published' && value !== 'rejected') throw new ApiError(400, 'status must be pending, published or rejected.');
  return value;
}
