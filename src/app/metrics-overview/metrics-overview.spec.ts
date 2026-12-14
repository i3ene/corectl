import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { CHART_TYPE_STORAGE_KEY, MetricsOverview } from './metrics-overview';
import type { CoreDnsMetricsResponse } from '../../shared/metrics';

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
const response: CoreDnsMetricsResponse = { ...history[2], history, error: '' };

describe('metrics history on page load', () => {
  beforeEach(() => {
    localStorage.removeItem(CHART_TYPE_STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [MetricsOverview],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });
  });

  it('renders cached rates immediately on both a first visit and a fresh component', async () => {
    for (let visit = 0; visit < 2; visit++) {
      const fixture = TestBed.createComponent(MetricsOverview);
      TestBed.inject(HttpTestingController).expectOne('/api/metrics').flush(response);
      await fixture.whenStable();
      fixture.detectChanges();

      const element: HTMLElement = fixture.nativeElement;
      expect(element.querySelector('svg[aria-label*="responses per second"] path')).not.toBeNull();
      expect(element.textContent).toContain('4/s');
      expect(element.textContent).not.toContain('Collecting a second sample');
      fixture.destroy();
    }
  });

  it('labels cached charts as stale when background collection fails', async () => {
    const fixture = TestBed.createComponent(MetricsOverview);
    TestBed.inject(HttpTestingController)
      .expectOne('/api/metrics')
      .flush({
        ...response,
        error: 'Unable to read CoreDNS metrics.',
      });
    await fixture.whenStable();
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('showing the last successful sample');
    expect(element.querySelector('svg[aria-label*="responses per second"] path')).not.toBeNull();
  });

  it('switches the responses chart to remembered stacked bars', async () => {
    const fixture = TestBed.createComponent(MetricsOverview);
    TestBed.inject(HttpTestingController).expectOne('/api/metrics').flush(response);
    await fixture.whenStable();
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;

    element.querySelector<HTMLButtonElement>('#response-chart-bar')!.click();
    fixture.detectChanges();

    const chart = element.querySelector('svg[aria-label*="stacked bar chart"]')!;
    expect(chart.querySelector('path')).toBeNull();
    expect(
      [...chart.querySelectorAll('rect[opacity]')].map((bar) => Number(bar.getAttribute('height'))),
    ).toEqual([100, 200]);
    expect(localStorage.getItem(CHART_TYPE_STORAGE_KEY)).toBe('bar');
    fixture.destroy();

    const reopened = TestBed.createComponent(MetricsOverview);
    TestBed.inject(HttpTestingController).expectOne('/api/metrics').flush(response);
    await reopened.whenStable();
    reopened.detectChanges();
    expect(
      reopened.nativeElement.querySelectorAll('svg[aria-label*="stacked bar chart"] rect[opacity]')
        .length,
    ).toBe(2);
  });

  it('labels the time axis and shows a data tooltip on hover and keyboard focus', async () => {
    const fixture = TestBed.createComponent(MetricsOverview);
    TestBed.inject(HttpTestingController).expectOne('/api/metrics').flush(response);
    await fixture.whenStable();
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const chart = element.querySelector<SVGElement>('svg[aria-label*="responses per second"]')!;
    // All samples fall into the same minute, so the axis shows that minute once.
    expect(chart.querySelectorAll('text[text-anchor]').length).toBe(1);
    expect(element.querySelector('[role="tooltip"]')).toBeNull();

    chart.querySelectorAll('rect[fill="transparent"]')[0].dispatchEvent(new Event('pointerenter'));
    fixture.detectChanges();
    const tooltip = element.querySelector('[role="tooltip"]')!;
    expect(tooltip.textContent).toMatch(/\d{1,2}:\d{2}:\d{2}/);
    expect(tooltip.textContent).toContain('2/s');
    expect(chart.getAttribute('aria-describedby')).toBe(tooltip.id);

    chart.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    fixture.detectChanges();
    expect(element.querySelector('[role="tooltip"]')!.textContent).toContain('4/s');
    chart.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(element.querySelector('[role="tooltip"]')).toBeNull();
  });
});
