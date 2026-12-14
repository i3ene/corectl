import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';

/** Donut of the cumulative cache hit ratio since the CoreDNS pods started. */
@Component({
  selector: 'app-cache-donut',
  imports: [DecimalPipe],
  host: { class: 'block rounded-xl border bg-card p-4' },
  templateUrl: './cache-donut.html',
  styleUrl: './cache-donut.css',
})
export class CacheDonut {
  readonly hits = input.required<number>();
  readonly misses = input.required<number>();
  readonly available = input.required<boolean>();
  /** Current number of cached records, when known. */
  readonly entries = input<number | null>(null);
  protected readonly CIRCUMFERENCE = 2 * Math.PI * 44;
  protected readonly percent = computed(() => {
    const total = this.hits() + this.misses();
    return total ? Math.round((this.hits() / total) * 100) : 0;
  });
}
