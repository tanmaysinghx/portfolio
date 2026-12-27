import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { ApiError } from './api-error.js';

const MESSAGES: Record<number, string> = {
  400: 'invalid JSON',
  404: 'not found',
  413: 'request too large'
};

/** Gives every failure the same JSON shape, and never sends internal details to the client. */
@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    if (response.headersSent) return;
    // A route may already have set headers that let its successful answer be cached.
    response.setHeader('cache-control', 'no-store');
    response.removeHeader('cdn-cache-control');
    if (error instanceof ApiError) {
      if (error.retryAfterSeconds) response.setHeader('retry-after', String(error.retryAfterSeconds));
      response.status(error.getStatus()).json(error.getResponse());
      return;
    }
    // Nest's own errors, and the body parser's, which carry a numeric `status`.
    const status = error instanceof HttpException ? error.getStatus() : Number((error as { status?: unknown })?.status);
    if (status >= 400 && status < 500) {
      response.status(status).json({ error: MESSAGES[status] ?? 'invalid request' });
      return;
    }
    this.logger.error(error instanceof Error ? error.stack ?? error.message : String(error));
    response.status(500).json({ error: 'Something went wrong.' });
  }
}
