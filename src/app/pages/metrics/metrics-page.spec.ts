import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CoreDnsMetricsResponse } from '@corectl/shared/metrics';
import { CHART_TYPE_STORAGE_KEY } from '@corectl/app/components/metrics/time-series-chart/time-series-chart';
import { MetricsPage } from './metrics-page';

const history = [0, 10].map((seconds) => ({
  sampledAt: new Date(Date.UTC(2026, 11, 14, 12, 0, seconds)).toISOString(),
  failedPods: 0,
  pods: [
    {
      name: 'coredns-abc',
      responses: { NOERROR: seconds * 3 },
      requestTypes: { A: seconds * 2, AAAA: seconds },
      durationSeconds: seconds / 1000,
      durationCount: seconds * 3,
      cacheHits: seconds * 2,
      cacheMisses: seconds,
      cacheEntries: 42,
      cacheAvailable: true,
    },
  ],
}));
const response: CoreDnsMetricsResponse = { ...history[1], history, error: '' };

describe('metrics page', () => {
  afterEach(() => localStorage.removeItem(CHART_TYPE_STORAGE_KEY));

  beforeEach(() => {
    TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Manual,
      imports: [MetricsPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });
  });

  it.each([
    ['no saved preference', null, 'bar'],
    ['a saved line preference', 'line', 'line'],
  ])('selects the expected record-type view with %s', async (_label, saved, selected) => {
    if (saved) {
      localStorage.setItem(CHART_TYPE_STORAGE_KEY, JSON.stringify({ 'request-type-chart': saved }));
    } else {
      localStorage.removeItem(CHART_TYPE_STORAGE_KEY);
    }

    const fixture = TestBed.createComponent(MetricsPage);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/metrics').flush(response);
    await fixture.whenStable();
    fixture.detectChanges();
    const [responses, requests] = await fixture.getDeferBlocks();
    await responses.render(DeferBlockState.Complete);
    await requests.render(DeferBlockState.Complete);
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('#page-response-chart-line')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(
      element.querySelector(`#request-type-chart-${selected}`)?.getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('keeps offscreen metrics as placeholders and renders each card independently', async () => {
    const fixture = TestBed.createComponent(MetricsPage);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('app-content-skeleton').length).toBe(7);
    expect(fixture.nativeElement.querySelector('app-pod-table')).toBeNull();
    TestBed.inject(HttpTestingController).expectOne('/api/metrics').flush(response);
    await fixture.whenStable();
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const grid = element.querySelector('.metrics-chart-grid')!;
    const cards = await fixture.getDeferBlocks();

    expect(grid.querySelectorAll('app-content-skeleton')).toHaveLength(7);
    expect(grid.querySelector('app-time-series-chart, app-cache-donut, app-pod-table')).toBeNull();

    await cards[0].render(DeferBlockState.Complete);

    expect(grid.querySelectorAll('app-time-series-chart')).toHaveLength(1);
    expect(grid.querySelectorAll('app-content-skeleton')).toHaveLength(6);
    expect(grid.querySelector('app-pod-table')).toBeNull();

    const order = () =>
      [...grid.querySelectorAll<HTMLElement>('.stagger-enter')].map((card) =>
        card.style.getPropertyValue('--enter-order'),
      );
    const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 50));
    // Cards rendered together are staggered in document order, not in the order they loaded.
    await cards[2].render(DeferBlockState.Complete);
    await cards[1].render(DeferBlockState.Complete);
    await nextFrame();
    expect(order()).toEqual(['0', '1', '2']);

    // A card scrolled into view later starts its own batch instead of waiting for its grid position.
    await cards[6].render(DeferBlockState.Complete);
    await nextFrame();
    expect(order()).toEqual(['0', '1', '2', '0']);

    for (const card of cards.slice(3, 6)) await card.render(DeferBlockState.Complete);

    expect(element.querySelector('app-content-skeleton')).toBeNull();
    expect(element.querySelector('h1')!.textContent).toContain('DNS metrics');
    expect(
      [...element.querySelectorAll('app-time-series-chart h3')].map((title) => title.textContent),
    ).toEqual([
      'Responses per second by response code',
      'Queries per second by record type',
      'Average response time',
      'Cache hit ratio over time',
      'Cached records',
    ]);
    const row = [...element.querySelectorAll('tbody tr td')].map((cell) =>
      cell.textContent!.trim(),
    );
    expect(row).toEqual(['coredns-abc', '3', '0.33 ms', '67%', '42']);
    expect(element.querySelector('app-breadcrumb')).toBeNull();
  });

  it('replaces loading placeholders with the warning on an initial failure', async () => {
    const fixture = TestBed.createComponent(MetricsPage);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/metrics')
      .flush({ message: 'Metrics offline' }, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-content-skeleton')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('DNS metrics are unavailable');
    TestBed.inject(HttpTestingController).verify();
  });
});
