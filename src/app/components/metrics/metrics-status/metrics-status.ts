import { Component, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideTriangleAlert } from '@ng-icons/lucide';
import { MetricsService } from '../../../services/metrics.service';

/** Loading, error and partial-data notices shared by the metrics views. */
@Component({
  selector: 'app-metrics-status',
  imports: [NgIcon],
  providers: [provideIcons({ lucideTriangleAlert })],
  host: {
    class: 'block space-y-3',
    '[class.hidden]': '!metrics.error() && !!metrics.latest() && !metrics.latest()?.failedPods',
  },
  templateUrl: './metrics-status.html',
  styleUrl: './metrics-status.css',
})
export class MetricsStatus {
  protected readonly metrics = inject(MetricsService);
}
