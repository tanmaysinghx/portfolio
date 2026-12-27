import { Component, ElementRef, effect, input, viewChild } from '@angular/core';
import type { Chart } from 'chart.js';

/** Fixed, colour-blind-safe pair that reads on every seasonal theme. */
const COLORS = ['#a44224', '#2f6fb5'];

export interface ChartSeries { label: string; values: number[] }

@Component({
  selector: 'app-admin-chart',
  template: '<div class="plot"><canvas #canvas role="img" [attr.aria-label]="label()"></canvas></div>',
  styles: ['.plot { position: relative; height: 260px; }']
})
export class AdminChartComponent {
  labels = input.required<string[]>();
  series = input.required<ChartSeries[]>();
  label = input.required<string>();
  canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  constructor() {
    effect(onCleanup => {
      const canvas = this.canvas().nativeElement;
      const labels = this.labels(), series = this.series();
      let cancelled = false;
      let chart: Chart | undefined;
      onCleanup(() => { cancelled = true; chart?.destroy(); });
      void import('chart.js/auto').then(({ default: Chart }) => {
        if (cancelled) return;
        const css = getComputedStyle(canvas);
        const text = css.getPropertyValue('--muted').trim(), grid = css.getPropertyValue('--hair').trim(), surface = css.getPropertyValue('--bg').trim();
        chart = new Chart(canvas, {
          type: 'line',
          data: {
            labels,
            datasets: series.map(({ label, values }, i) => ({
              label, data: values, borderColor: COLORS[i], backgroundColor: COLORS[i], borderWidth: 2, borderJoinStyle: 'round' as const,
              pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: surface, pointHoverBackgroundColor: COLORS[i]
            }))
          },
          options: {
            responsive: true, maintainAspectRatio: false, animation: false,
            interaction: { mode: 'index', intersect: false },
            plugins: { legend: { align: 'start', labels: { color: text, usePointStyle: true, pointStyle: 'line', boxWidth: 24 } } },
            scales: {
              y: { beginAtZero: true, suggestedMax: 5, border: { display: false }, grid: { color: grid }, ticks: { precision: 0, maxTicksLimit: 6, color: text } },
              x: { grid: { display: false }, border: { color: grid }, ticks: { color: text, maxRotation: 0, autoSkipPadding: 24 } }
            }
          }
        });
      });
    });
  }
}
