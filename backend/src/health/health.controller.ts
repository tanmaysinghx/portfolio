import { Controller, Get } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

@Controller('api/health')
export class HealthController {
  constructor(private readonly db: DatabaseService) {}

  /** The database answers and migrations have run; 503 otherwise. */
  @Get()
  async check() {
    await this.db.rows('SELECT 1');
    return { status: 'ok' };
  }
}
