import { HttpException } from '@nestjs/common';

/** An error the site can show to a reader: `{ "error": "<message>" }`, plus optional extra fields. */
export class ApiError extends HttpException {
  constructor(status: number, message: string, readonly retryAfterSeconds?: number, extra: Record<string, unknown> = {}) {
    super({ error: message, ...extra }, status);
  }
}

/** The database is unreachable, or migrations have not run yet. */
export class StorageUnavailableError extends ApiError {
  constructor() {
    super(503, 'Temporarily unavailable. Please try again shortly.', 5, { configured: false });
  }
}
