import { Component, inject } from '@angular/core';
import { MetricsService } from '../../../services/metrics.service';

/** Loading, error and partial-data notices shared by the metrics views. */
@Component({
  selector: 'app-metrics-status',
  host: { class: 'contents' },
  templateUrl: './metrics-status.html',
  styleUrl: './metrics-status.css',
})
export class MetricsStatus {
  protected readonly metrics = inject(MetricsService);
}
