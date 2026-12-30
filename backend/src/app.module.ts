import { DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AdminController } from './admin/admin.controller.js';
import { AdminSessionService } from './admin/admin-session.service.js';
import { MaintenanceService } from './admin/maintenance.service.js';
import { ModerationController } from './admin/moderation.controller.js';
import { PostsController } from './admin/posts.controller.js';
import { VisitorsService } from './admin/visitors.service.js';
import { CommentsController } from './blog/comments.controller.js';
import { CommentsService } from './blog/comments.service.js';
import { PostsService } from './blog/posts.service.js';
import { StatsController } from './blog/stats.controller.js';
import { StatsService } from './blog/stats.service.js';
import { ApiErrorFilter } from './common/api-error.filter.js';
import { ApiResponseInterceptor } from './common/api-response.js';
import { VisitorService } from './common/visitor.service.js';
import { WriteGuard } from './common/write.guard.js';
import { CONFIG, type Config } from './config.js';
import { DatabaseService } from './database/database.service.js';
import { HealthController } from './health/health.controller.js';
import { ResumeController } from './resume/resume.controller.js';
import { ResumeService } from './resume/resume.service.js';
import { InsightsService } from './site/insights.service.js';
import { NetworkService } from './site/network.service.js';
import { SiteController } from './site/site.controller.js';
import { TrackingService } from './site/tracking.service.js';

@Module({})
export class AppModule {
  static with(config: Config): DynamicModule {
    return {
      module: AppModule,
      controllers: [HealthController, StatsController, CommentsController, SiteController, ResumeController, AdminController, PostsController, ModerationController],
      providers: [
        { provide: CONFIG, useValue: config },
        { provide: APP_FILTER, useClass: ApiErrorFilter },
        { provide: APP_GUARD, useClass: WriteGuard },
        { provide: APP_INTERCEPTOR, useClass: ApiResponseInterceptor },
        DatabaseService, VisitorService, StatsService, CommentsService, PostsService, TrackingService, NetworkService, InsightsService, ResumeService,
        AdminSessionService, VisitorsService, MaintenanceService
      ]
    };
  }
}
