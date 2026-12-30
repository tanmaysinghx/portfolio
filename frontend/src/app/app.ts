import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';
import { GameDockComponent } from './core/components/game-dock/game-dock.component';
import { HeaderComponent } from './core/components/header/header.component';
import { DailyQuoteComponent } from './core/components/daily-quote/daily-quote.component';
import { FooterComponent } from './core/components/footer/footer.component';
import { SearchModalComponent } from './core/components/search-modal/search-modal.component';
import { ResumeFormComponent } from './core/components/resume-form/resume-form.component';
import { SeasonalFallComponent } from './core/components/seasonal-fall/seasonal-fall.component';
import { SnowPilesComponent } from './core/components/snow-piles/snow-piles.component';
import { seasonalTheme } from './core/seasonal-theme';

import { AnalyticsService } from './core/services/analytics.service';
import { ResumeService } from './core/services/resume.service';
import { PageLayoutService } from './core/services/page-layout.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    HeaderComponent,
    DailyQuoteComponent,
    FooterComponent,
    SearchModalComponent,
    ResumeFormComponent,
    SeasonalFallComponent,
    SnowPilesComponent,
    GameDockComponent
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {

  readonly layout = inject(PageLayoutService);
  readonly resume = inject(ResumeService);
  readonly theme = seasonalTheme();

  constructor() {
    inject(AnalyticsService).start();
    this.resume.start();
  }
}
