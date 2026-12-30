import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { PostsService } from '../blog/posts.service.js';
import { ApiError } from '../common/api-error.js';
import { requireSlug } from '../common/validate.js';
import { AdminSessionGuard } from './admin-session.guard.js';

/** Publishing from the /admin dashboard. */
@Controller('api/admin')
@UseGuards(AdminSessionGuard)
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Get('posts')
  async list() {
    return { posts: await this.posts.list() };
  }

  @Post('posts/:slug')
  @HttpCode(200)
  async change(@Param('slug') rawSlug: string, @Body() body: Record<string, unknown>) {
    const slug = requireSlug(rawSlug);
    const action = body['action'];
    if (action !== 'publish' && action !== 'unpublish') throw new ApiError(400, 'action must be publish or unpublish.');
    const post = await (action === 'publish' ? this.posts.publish(slug, body['keepDate'] === true) : this.posts.unpublish(slug));
    if (!post) throw new ApiError(404, 'Post not found.');
    return { post, deploy: await this.posts.deploy() };
  }

  /** Rebuilds the site, for when a deploy failed after a change was saved. */
  @Post('deploy')
  @HttpCode(200)
  async deploy() {
    return { deploy: await this.posts.deploy() };
  }
}
