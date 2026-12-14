import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import type { SeriesPoint } from '../../../utils/metrics-series';
import { CHART_TYPE_STORAGE_KEY, TimeSeriesChart } from './time-series-chart';

const data: SeriesPoint[] = [
  { timestamp: Date.UTC(2026, 11, 14, 12, 0, 0), values: null },
  { timestamp: Date.UTC(2026, 11, 14, 12, 0, 10), values: { NOERROR: 2 } },
  { timestamp: Date.UTC(2026, 11, 14, 12, 0, 20), values: { NOERROR: 4 } },
];

describe('time series chart', () => {
  beforeEach(() => {
    localStorage.removeItem(CHART_TYPE_STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [TimeSeriesChart],
      providers: [{ provide: PLATFORM_ID, useValue: 'browser' }],
    });
  });

  function render(stackable = true) {
    const fixture = TestBed.createComponent(TimeSeriesChart);
    fixture.componentRef.setInput('chartId', 'test-chart');
    fixture.componentRef.setInput('title', 'Responses');
    fixture.componentRef.setInput('description', 'Responses per second');
    fixture.componentRef.setInput('unit', '/s');
    fixture.componentRef.setInput('data', data);
    fixture.componentRef.setInput('stackable', stackable);
    fixture.detectChanges();
    return fixture;
  }

  it('switches to remembered stacked bars scaled to a readable maximum', () => {
    const fixture = render();
    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLButtonElement>('#test-chart-bar')!.click();
    fixture.detectChanges();

    const chart = element.querySelector('svg[aria-label*="stacked bar chart"]')!;
    expect(chart.querySelector('path')).toBeNull();
    // Totals 2 and 4 on an axis rounded up to 5, 200 units high.
    expect(
      [...chart.querySelectorAll('rect[opacity]')].map((bar) => Number(bar.getAttribute('height'))),
    ).toEqual([80, 160]);
    expect(JSON.parse(localStorage.getItem(CHART_TYPE_STORAGE_KEY)!)).toEqual({
      'test-chart': 'bar',
    });
    fixture.destroy();

    const reopened = render();
    expect(reopened.nativeElement.querySelectorAll('svg[role="img"] rect[opacity]').length).toBe(2);
  });

  it('offers no chart type switch for series that do not add up', () => {
    const element: HTMLElement = render(false).nativeElement;
    expect(element.querySelector('#test-chart-bar')).toBeNull();
    expect(element.querySelector('svg[aria-label*="line chart"] path')).not.toBeNull();
  });

  it('shows a spinner and shimmering status until enough samples arrive', () => {
    const fixture = render();
    fixture.componentRef.setInput('data', data.slice(0, 2));
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const status = element.querySelector('[role="status"]')!;
    expect(status.textContent).toContain('Collecting a second sample to calculate rates…');
    expect(status.querySelector('ng-icon[name="lucideLoaderCircle"]')).not.toBeNull();
    expect(status.querySelector('.collecting-shimmer')).not.toBeNull();

    fixture.componentRef.setInput('data', data);
    fixture.detectChanges();
    expect(element.querySelector('[role="status"]')).toBeNull();
    expect(element.querySelector('svg[role="img"]')).not.toBeNull();
  });

  it('keeps custom empty messages static', () => {
    const fixture = render();
    fixture.componentRef.setInput('data', []);
    fixture.componentRef.setInput('emptyText', 'No cache lookups in the collected samples.');
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const status = element.querySelector('[role="status"]')!;
    expect(status.textContent).toContain('No cache lookups in the collected samples.');
    expect(status.querySelector('ng-icon')).toBeNull();
    expect(status.querySelector('.collecting-shimmer')).toBeNull();
  });

  it('labels the time axis and shows a data tooltip on hover and keyboard focus', () => {
    const fixture = render();
    const element: HTMLElement = fixture.nativeElement;
    const chart = element.querySelector<SVGElement>('svg[role="img"]')!;
    // All samples fall into the same minute, so the axis shows that minute once.
    expect(element.querySelectorAll('[data-x-tick]').length).toBe(1);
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
