import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';

/** Donut of the cumulative cache hit ratio since the CoreDNS pods started. */
@Component({
  selector: 'app-cache-donut',
  imports: [DecimalPipe],
  host: { class: 'block rounded-xl border bg-card p-4' },
  template: `
    <h3 class="font-medium">Cache hit ratio</h3>
    @if (available()) {
      <div class="mt-4 flex items-center gap-4">
        <svg
          viewBox="0 0 100 100"
          role="img"
          [attr.aria-label]="'Cache hit ratio: ' + percent() + ' percent'"
          class="size-28 shrink-0"
        >
          <circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke="currentColor"
            stroke-width="9"
            class="text-muted"
          />
          <circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke="#0d9488"
            stroke-width="9"
            stroke-linecap="round"
            [attr.stroke-dasharray]="CIRCUMFERENCE"
            [attr.stroke-dashoffset]="CIRCUMFERENCE * (1 - percent() / 100)"
            transform="rotate(-90 50 50)"
          />
          <text
            x="50"
            y="48"
            text-anchor="middle"
            class="fill-foreground"
            font-size="17"
            font-weight="600"
          >
            {{ percent() }}%
          </text>
          <text x="50" y="63" text-anchor="middle" class="fill-muted-foreground" font-size="8">
            cache hits
          </text>
        </svg>
        <dl class="space-y-2 text-sm">
          <div>
            <dt class="text-muted-foreground">Hits since pod start</dt>
            <dd class="font-medium">{{ hits() | number }}</dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Misses since pod start</dt>
            <dd class="font-medium">{{ misses() | number }}</dd>
          </div>
          @if (entries() !== null) {
            <div>
              <dt class="text-muted-foreground">Cached records now</dt>
              <dd class="font-medium">{{ entries() | number }}</dd>
            </div>
          }
        </dl>
      </div>
    } @else {
      <p role="status" class="mt-4 text-sm text-muted-foreground">
        Cache metrics are not exposed by the current CoreDNS pods.
      </p>
    }
  `,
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
