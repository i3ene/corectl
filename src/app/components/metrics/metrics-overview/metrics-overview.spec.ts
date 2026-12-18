import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { METRICS_EXPANDED_STORAGE_KEY, MetricsOverview } from './metrics-overview';
import type { CoreDnsMetricsResponse } from '@corectl/shared/metrics';

const history = [100, 120, 160].map((counter, index) => ({
  sampledAt: new Date(Date.UTC(2026, 11, 14, 12, 0, index * 10)).toISOString(),
  failedPods: 0,
  pods: [
    {
      name: 'coredns-1',
      responses: { NOERROR: counter },
      cacheHits: 7,
      cacheMisses: 3,
      cacheAvailable: true,
    },
  ],
}));
const response: CoreDnsMetricsResponse = {
  ...history[2],
  history,
  error: '',
  events: [],
  configuration: {
    samplingIntervalMs: 10_000,
    chartHistoryMs: 900_000,
    eventRetentionMs: 86_400_000,
    eventRetentionCount: null,
  },
};

describe('metrics overview', () => {
  beforeEach(() => {
    localStorage.removeItem(METRICS_EXPANDED_STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [MetricsOverview],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });
  });

  async function render(body: CoreDnsMetricsResponse = response) {
    const fixture = TestBed.createComponent(MetricsOverview);
    TestBed.inject(HttpTestingController).expectOne('/api/metrics').flush(body);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('renders cached rates immediately on both a first visit and a fresh component', async () => {
    for (let visit = 0; visit < 2; visit++) {
      const fixture = await render();
      const element: HTMLElement = fixture.nativeElement;
      expect(element.querySelector('svg[aria-label*="responses per second"] path')).not.toBeNull();
      expect(element.textContent).toContain('4/s');
      expect(element.textContent).not.toContain('Collecting a second sample');
      fixture.destroy();
    }
  });

  it('labels cached charts as stale when background collection fails', async () => {
    const fixture = await render({ ...response, error: 'Unable to read CoreDNS metrics.' });
    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('Charts show the last available data');
    expect(element.querySelector('svg[aria-label*="responses per second"] path')).not.toBeNull();
  });

  it('collapses to a one-line summary and remembers the choice', async () => {
    const fixture = await render();
    const element: HTMLElement = fixture.nativeElement;
    const toggle = element.querySelector<HTMLButtonElement>('#metrics-toggle')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(element.querySelector('#metrics-content')!.getAttribute('data-state')).toBe('closed');
    expect(element.textContent!.replace(/\s+/g, ' ')).toContain('4 responses/s · 70% cache hits');
    expect(localStorage.getItem(METRICS_EXPANDED_STORAGE_KEY)).toBe('false');
    fixture.destroy();

    const reopened = await render();
    expect(
      reopened.nativeElement.querySelector('#metrics-toggle').getAttribute('aria-expanded'),
    ).toBe('false');
    expect(reopened.nativeElement.querySelector('#open-metrics').getAttribute('href')).toBe(
      '/metrics',
    );
  });
});
