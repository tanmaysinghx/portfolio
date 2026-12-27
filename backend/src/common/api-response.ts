import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { map, type Observable } from 'rxjs';

// Every response has one of two shapes:
//   success  { "data": … }
//   failure  { "error": { "code": "invalid_request", "message": "Name must be 1–60 characters." } }

const CODES: Record<number, string> = {
  400: 'invalid_request',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  429: 'rate_limited',
  500: 'internal_error',
  503: 'unavailable'
};

export interface ErrorBody { error: { code: string; message: string } }

/** `code` is stable and meant for programs. `message` is for people and may change. */
export function errorBody(status: number, message: string): ErrorBody {
  return { error: { code: CODES[status] ?? (status < 500 ? 'invalid_request' : 'internal_error'), message } };
}

/** Wraps whatever a controller returns. Nothing returned means an empty body, as with a 204. */
@Injectable()
export class ApiResponseInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map(data => (data === undefined ? undefined : { data })));
  }
}
