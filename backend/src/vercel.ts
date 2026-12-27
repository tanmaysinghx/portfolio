import 'reflect-metadata';
import type { Express, Request, Response } from 'express';
import { createApp } from './app.js';
import { errorBody } from './common/api-response.js';
import { loadConfig } from './config.js';

// One app per function instance, reused between requests.
let app: Promise<Express> | undefined;

async function start(): Promise<Express> {
  const nest = await createApp(loadConfig());
  await nest.init();
  return nest.getHttpAdapter().getInstance() as Express;
}

/** The Vercel function: see api/index.mjs in the repo root. */
export default async function handler(request: Request, response: Response): Promise<void> {
  try {
    app ??= start();
    (await app)(request, response);
  } catch (error) {
    // Usually a missing environment variable. The log names it; visitors just see "unavailable".
    app = undefined;
    console.error('The API could not start:', error);
    response.statusCode = 503;
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify(errorBody(503, 'The API is not configured.')));
  }
}
