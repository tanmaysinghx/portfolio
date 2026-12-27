import { HttpException } from '@nestjs/common';
import { errorBody } from './api-response.js';

/** An error whose message can be shown to a reader. */
export class ApiError extends HttpException {
  constructor(status: number, message: string, readonly retryAfterSeconds?: number) {
    super(errorBody(status, message), status);
  }
}

export class StorageUnavailableError extends ApiError {
  constructor() {
    super(503, 'Temporarily unavailable. Please try again shortly.', 5);
  }
}
