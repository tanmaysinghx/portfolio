// Runs the API as an ordinary server for local development. Vercel uses vercel.ts instead.
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

// Real environment variables win over backend/.env.
if (existsSync('.env')) process.loadEnvFile('.env');

const port = Number(process.env['PORT'] || 8787);
const app = await createApp(loadConfig());
app.enableShutdownHooks();
await app.listen(port, '127.0.0.1');
new Logger('Server').log(`listening on http://127.0.0.1:${port}`);
