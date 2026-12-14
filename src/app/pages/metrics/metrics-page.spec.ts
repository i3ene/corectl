import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CoreDnsMetricsResponse } from '../../../shared/metrics';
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
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MetricsPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });
  });

  it('shows every chart and the per-pod figures of the last interval', async () => {
    const fixture = TestBed.createComponent(MetricsPage);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('app-content-skeleton').length).toBe(7);
    expect(fixture.nativeElement.querySelector('app-pod-table')).toBeNull();
    TestBed.inject(HttpTestingController).expectOne('/api/metrics').flush(response);
    await fixture.whenStable();
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;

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
