import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { NgIcon } from '@ng-icons/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  METRICS_INTERVAL_HEADER,
  METRICS_SETUP_PENDING_HEADER,
  type CoreDnsMetricsResponse,
} from '@corectl/shared/metrics';
import { CHART_TYPE_STORAGE_KEY } from '@corectl/app/components/metrics/time-series-chart/time-series-chart';
import { MetricsService } from '@corectl/app/services/metrics.service';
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
      reloadStatus: 'unavailable' as const,
    },
  ],
}));
const response: CoreDnsMetricsResponse = {
  ...history[1],
  history,
  error: '',
  events: [],
  configuration: {
    samplingIntervalMs: 10_000,
    chartHistoryMs: 900_000,
    eventRetentionMs: 86_400_000,
    eventRetentionCount: 1000,
  },
};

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

  it('shows pending Prometheus setup and retries at the backend interval until metrics arrive', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const fixture = TestBed.createComponent(MetricsPage);
    try {
      fixture.detectChanges();
      const http = TestBed.inject(HttpTestingController);
      http.expectOne('/api/metrics').flush(
        {
          message: 'No metrics yet',
          configuration: {
            samplingIntervalMs: 25_000,
            chartHistoryMs: 900_000,
            eventRetentionMs: null,
            eventRetentionCount: 500,
          },
        },
        {
          status: 503,
          statusText: 'Service Unavailable',
          headers: {
            [METRICS_INTERVAL_HEADER]: '25000',
            [METRICS_SETUP_PENDING_HEADER]: 'true',
          },
        },
      );
      await Promise.resolve();
      fixture.detectChanges();
      const element: HTMLElement = fixture.nativeElement;
      const status = () => element.querySelector('app-metrics-status')?.textContent;
      expect(status()).toContain('Pending Prometheus setup');
      expect(status()).not.toContain('DNS metrics are unavailable');
      expect(TestBed.inject(MetricsService).configuration()).toEqual({
        samplingIntervalMs: 25_000,
        chartHistoryMs: 900_000,
        eventRetentionMs: null,
        eventRetentionCount: 500,
      });
      expect(element.querySelector('app-content-skeleton')).toBeNull();
      await vi.advanceTimersByTimeAsync(24_999);
      http.expectNone('/api/metrics');

      await vi.advanceTimersByTimeAsync(1);
      http.expectOne('/api/metrics').flush(response, {
        headers: { [METRICS_INTERVAL_HEADER]: '25000' },
      });
      await Promise.resolve();
      fixture.detectChanges();
      expect(status()).not.toContain('Pending Prometheus setup');
      fixture.destroy();
      await vi.advanceTimersByTimeAsync(25_000);
      http.expectNone('/api/metrics');
    } finally {
      vi.useRealTimers();
    }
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
    const element: HTMLElement = fixture.nativeElement;
    const header = element.querySelector('h1')!.parentElement!.parentElement!;
    const skeletons = element.querySelectorAll('app-content-skeleton');
    expect(skeletons).toHaveLength(8);
    expect(skeletons[0].parentElement?.parentElement).toBe(header.parentElement);
    expect(element.querySelector('app-pod-table')).toBeNull();
    TestBed.inject(HttpTestingController).expectOne('/api/metrics').flush(response);
    await fixture.whenStable();
    fixture.detectChanges();
    const grid = element.querySelector('.metrics-chart-grid')!;
    const cards = await fixture.getDeferBlocks();

    expect(grid.parentElement).toBe(header.parentElement);
    expect(element.querySelector('app-metrics-status')?.parentElement).toBe(header.parentElement);
    expect(grid.querySelectorAll('app-content-skeleton')).toHaveLength(8);
    expect(grid.querySelector('app-time-series-chart, app-cache-donut, app-pod-table')).toBeNull();

    await cards[0].render(DeferBlockState.Complete);

    expect(grid.querySelectorAll('app-time-series-chart')).toHaveLength(1);
    expect(grid.querySelectorAll('app-content-skeleton')).toHaveLength(7);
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

    for (const card of [...cards.slice(3, 6), cards[7]])
      await card.render(DeferBlockState.Complete);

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
    expect(row).toEqual(['coredns-abc', '3', '0.33 ms', '67%', '42', 'No metrics', 'Not exposed']);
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

  it('shows effective runtime configuration together in a collapsed section', async () => {
    const fixture = TestBed.createComponent(MetricsPage);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/metrics')
      .flush({
        ...response,
        configuration: {
          ...response.configuration,
          eventRetentionMs: null,
        },
      });
    await fixture.whenStable();
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const accordion = element.querySelector('hlm-accordion#runtime-configuration')!;
    const trigger = accordion.querySelector<HTMLButtonElement>('button')!;
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    trigger.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const panel = accordion.querySelector('hlm-accordion-content')!;
    const settings = panel.textContent ?? '';
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.querySelectorAll('dt ng-icon[aria-hidden="true"]')).toHaveLength(4);
    expect(settings).toContain('Metrics sampling interval');
    expect(settings).toContain('10 seconds');
    expect(settings).toContain('Chart history window');
    expect(settings).toContain('15 minutes');
    expect(settings).toContain('Maximum event age');
    expect(settings).toContain('Unlimited');
    expect(settings).toContain('Maximum event count');
    expect(settings).toContain('1000 events');

    trigger.click();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('deletes all events only on confirmation and clears the paused view after success', async () => {
    const fixture = TestBed.createComponent(MetricsPage);
    const http = TestBed.inject(HttpTestingController);
    const metrics = TestBed.inject(MetricsService);
    const body: CoreDnsMetricsResponse = {
      ...response,
      events: [{ timestamp: response.sampledAt, kind: 'external' }],
    };
    fixture.detectChanges();
    http.expectOne('/api/metrics').flush(body);
    await fixture.whenStable();
    fixture.detectChanges();
    for (const card of await fixture.getDeferBlocks()) {
      await card.render(DeferBlockState.Complete);
    }

    const element: HTMLElement = fixture.nativeElement;
    const open = () => element.querySelector<HTMLButtonElement>('#delete-all-events')!.click();
    element.querySelector<HTMLButtonElement>('#metrics-playback')!.click();
    open();
    await fixture.whenStable();
    const dialog = () => document.querySelector('[role="alertdialog"]')!;
    expect(dialog().textContent).toContain('Delete all events?');
    http.expectNone('/api/metrics/events');
    dialog().querySelector<HTMLButtonElement>('[data-slot="alert-dialog-cancel"]')!.click();
    await fixture.whenStable();
    http.expectNone('/api/metrics/events');

    const confirm = async () => {
      open();
      await fixture.whenStable();
      dialog().querySelector<HTMLButtonElement>('#confirm-delete-all-events')!.click();
      return http.expectOne({ method: 'DELETE', url: '/api/metrics/events' });
    };
    (await confirm()).flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(metrics.events()).toEqual(body.events);
    expect(element.querySelector('app-events-card')?.textContent).toContain(
      'External Corefile change detected',
    );

    const request = await confirm();
    expect(metrics.events()).toEqual(body.events);
    request.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    expect(metrics.events()).toEqual([]);
    expect(metrics.history()).toEqual(history);
    expect(element.querySelector('app-events-card')?.textContent).toContain('No events observed');
    http.verify();
  });

  it('freezes displayed history and latest metrics while live collection continues', async () => {
    const fixture = TestBed.createComponent(MetricsPage);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/metrics').flush(response);
    const initialLatest = {
      ...history[1],
      sampledAt: new Date(Date.UTC(2026, 11, 14, 12, 0, 20)).toISOString(),
    };
    const metrics = TestBed.inject(MetricsService);
    metrics.history.set([...history, initialLatest]);
    metrics.latest.set(initialLatest);
    await fixture.whenStable();
    fixture.detectChanges();

    for (const card of await fixture.getDeferBlocks()) {
      await card.render(DeferBlockState.Complete);
    }

    const element: HTMLElement = fixture.nativeElement;
    const control = fixture.debugElement.query(By.css('#metrics-playback'));
    const button: HTMLButtonElement = control.nativeElement;
    const icon = () => control.query(By.directive(NgIcon)).injector.get(NgIcon).name();
    const responsePath = () =>
      element
        .querySelector('#page-response-chart-title')
        ?.closest('app-time-series-chart')
        ?.querySelector('svg[role="img"] path')
        ?.getAttribute('d');
    const initialPath = responsePath();
    expect(element.querySelector('app-cache-donut svg')?.getAttribute('aria-label')).toBe(
      'Cache hit ratio: 67 percent',
    );
    expect(element.querySelector('tbody tr td:nth-child(5)')?.textContent?.trim()).toBe('42');
    expect(icon()).toBe('lucidePause');

    button.click();
    fixture.detectChanges();
    expect(button.textContent?.trim()).toBe('');
    expect(button.getAttribute('aria-label')).toBe('Resume updates');
    expect(icon()).toBe('lucidePlay');

    const next = {
      ...initialLatest,
      sampledAt: new Date(Date.UTC(2026, 11, 14, 12, 0, 30)).toISOString(),
      failedPods: 1,
      pods: initialLatest.pods.map((pod) => ({
        ...pod,
        responses: { NOERROR: 100 },
        requestTypes: { A: 100 },
        cacheHits: 1000,
        cacheMisses: 0,
        cacheEntries: 999,
      })),
    };
    metrics.history.set([...history, initialLatest, next]);
    metrics.latest.set(next);
    metrics.events.set([{ timestamp: next.sampledAt, kind: 'external' }]);
    fixture.detectChanges();

    const eventsText = () => element.querySelector('app-events-card')?.textContent ?? '';
    expect(eventsText()).not.toContain('External Corefile change detected');
    expect(responsePath()).toBe(initialPath);
    expect(element.querySelector('app-cache-donut svg')?.getAttribute('aria-label')).toBe(
      'Cache hit ratio: 67 percent',
    );
    expect(element.querySelector('tbody tr td:nth-child(5)')?.textContent?.trim()).toBe('42');
    expect(element.querySelector('app-metrics-status')?.textContent).not.toContain(
      'Metrics could not be read',
    );

    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-label')).toBe('Pause updates');
    expect(icon()).toBe('lucidePause');
    expect(eventsText()).toContain('External Corefile change detected');
    expect(responsePath()).not.toBe(initialPath);
    expect(element.querySelector('app-cache-donut svg')?.getAttribute('aria-label')).toBe(
      'Cache hit ratio: 100 percent',
    );
    expect(element.querySelector('tbody tr td:nth-child(5)')?.textContent?.trim()).toBe('999');
    expect(element.querySelector('app-metrics-status')?.textContent).toContain(
      'Metrics could not be read from 1 pod',
    );
  });
});
