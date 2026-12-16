import { Component, computed, inject, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideTriangleAlert } from '@ng-icons/lucide';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { MetricsService } from '@corectl/app/services/metrics.service';
import { METRICS_SETUP_PENDING_MESSAGE } from '@corectl/shared/metrics';

/** Error and partial-data notices shared by the metrics views. */
@Component({
  selector: 'app-metrics-status',
  imports: [NgIcon, HlmSpinnerImports],
  providers: [provideIcons({ lucideTriangleAlert })],
  host: {
    class: 'block space-y-3',
    '[class.hidden]': '!metrics.setupPending() && !metrics.error() && !visibleFailedPods()',
  },
  templateUrl: './metrics-status.html',
  styleUrl: './metrics-status.css',
})
export class MetricsStatus {
  protected readonly metrics = inject(MetricsService);
  protected readonly setupMessage = METRICS_SETUP_PENDING_MESSAGE;
  readonly failedPods = input<number | undefined>();
  protected readonly visibleFailedPods = computed(
    () => this.failedPods() ?? this.metrics.latest()?.failedPods ?? 0,
  );
}
