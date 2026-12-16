import { PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NgIcon } from '@ng-icons/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PageMotionService } from '@corectl/app/services/page-motion.service';
import type { SeriesPoint } from '@corectl/app/utils/metrics-series';
import { CHART_TYPE_STORAGE_KEY, TimeSeriesChart } from './time-series-chart';

const data: SeriesPoint[] = [
  { timestamp: Date.UTC(2026, 11, 14, 12, 0, 0), values: null },
  { timestamp: Date.UTC(2026, 11, 14, 12, 0, 10), values: { NOERROR: 2 } },
  { timestamp: Date.UTC(2026, 11, 14, 12, 0, 20), values: { NOERROR: 4 } },
];

describe('time series chart', () => {
  const motion = signal(false);

  beforeEach(() => {
    motion.set(false);
    localStorage.removeItem(CHART_TYPE_STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [TimeSeriesChart],
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: PageMotionService, useValue: { enabled: motion.asReadonly() } },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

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
      [...chart.querySelectorAll('.chart-bars rect')].map((bar) =>
        Number(bar.getAttribute('height')),
      ),
    ).toEqual([80, 160]);
    const delays = [...chart.querySelectorAll<SVGGElement>('.chart-bar-enter')].map(barDelay);
    expect(delays[0]).toBe(0);
    expect(delays[1]).toBeGreaterThan(delays[0]);
    expect(JSON.parse(localStorage.getItem(CHART_TYPE_STORAGE_KEY)!)).toEqual({
      'test-chart': 'bar',
    });
    fixture.destroy();

    const reopened = render();
    expect(reopened.nativeElement.querySelectorAll('.chart-bars rect').length).toBe(2);
  });

  it('offers no chart type switch for series that do not add up', () => {
    const element: HTMLElement = render(false).nativeElement;
    expect(element.querySelector('#test-chart-bar')).toBeNull();
    expect(element.querySelector('svg[aria-label*="line chart"] path')).not.toBeNull();
  });

  it('draws only the appended line segment and does not replay it on a same-timestamp refresh', () => {
    const fixture = render();
    const element: HTMLElement = fixture.nativeElement;
    const plot = element.querySelector('.chart-lines')!;
    const history = plot.querySelector('path')!;
    const nextSample = { timestamp: Date.UTC(2026, 11, 14, 12, 0, 30), values: { NOERROR: 1 } };
    expect(plot.querySelector('.chart-line-tail')).toBeNull();

    fixture.componentRef.setInput('data', [...data, nextSample]);
    fixture.detectChanges();

    const tail = plot.querySelector('.chart-line-tail')!;
    expect(element.querySelector('.chart-lines')).toBe(plot);
    expect(plot.querySelector('path')).toBe(history);
    expect(history.getAttribute('d')).toMatch(/L400\.0 /);
    expect(tail.querySelector('path')?.getAttribute('d')).toMatch(/^M400\.0 .+ L800\.0 /);

    fixture.componentRef.setInput('data', [...data, { ...nextSample, values: { NOERROR: 3 } }]);
    fixture.detectChanges();
    expect(plot.querySelector('.chart-line-tail')).toBe(tail);
  });

  function barDelay(stack: SVGGElement): number {
    return parseFloat(stack.style.getPropertyValue('--chart-bar-delay'));
  }

  it('staggers incoming stacks together and leaves retained stacks still', () => {
    const fixture = render();
    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLButtonElement>('#test-chart-bar')!.click();
    fixture.detectChanges();
    const plot = element.querySelector('.chart-bars')!;
    const retainedBar = plot.lastElementChild;
    fixture.componentRef.setInput('data', [
      data[2],
      { timestamp: Date.UTC(2026, 11, 14, 12, 0, 30), values: { NOERROR: 1, NXDOMAIN: 2 } },
      { timestamp: Date.UTC(2026, 11, 14, 12, 0, 40), values: { NOERROR: 3 } },
    ]);
    fixture.detectChanges();

    expect(plot.firstElementChild).toBe(retainedBar);
    const incoming = [...plot.querySelectorAll<SVGGElement>('.chart-bar-enter')];
    expect(incoming).toEqual([...plot.children].slice(1));
    expect(incoming[0].querySelectorAll('rect')).toHaveLength(2);
    expect(barDelay(incoming[0])).toBe(0);
    expect(barDelay(incoming[1])).toBeGreaterThan(barDelay(incoming[0]));
  });

  it.each(['line', 'bar'])('slides existing %s data into the rescaled plot', (type) => {
    motion.set(true);
    let update: FrameRequestCallback | undefined;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      update = callback;
      return 1;
    });
    const fixture = render();
    const element: HTMLElement = fixture.nativeElement;
    if (type === 'bar') {
      element.querySelector<HTMLButtonElement>('#test-chart-bar')!.click();
      fixture.detectChanges();
    }

    const x = () =>
      type === 'bar'
        ? Number(element.querySelector('.chart-bars > g:nth-child(2) rect')?.getAttribute('x'))
        : Number(
            element
              .querySelector('.chart-lines path')
              ?.getAttribute('d')
              ?.match(/L([\d.]+)/)?.[1],
          );
    const before = x();

    fixture.componentRef.setInput('data', [
      ...data,
      { timestamp: Date.UTC(2026, 11, 14, 12, 0, 30), values: { NOERROR: 7 } },
    ]);
    fixture.detectChanges();
    expect(x()).toBe(before);

    const now = window.performance.now();
    update!(now + 90);
    fixture.detectChanges();
    const during = x();
    update!(now + 300);
    fixture.detectChanges();

    expect(during).toBeLessThan(before);
    expect(during).toBeGreaterThan(x());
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
    expect(element.querySelector('.chart-line-tail')).toBeNull();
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

  it('synchronizes the selected timestamp across charts', () => {
    const source = render();
    const target = render(false);
    source.componentInstance.cursorTimestampChange.subscribe((timestamp) =>
      target.componentRef.setInput('cursorTimestamp', timestamp),
    );

    const sourceElement: HTMLElement = source.nativeElement;
    sourceElement
      .querySelectorAll<SVGRectElement>('rect[fill="transparent"]')[0]
      .dispatchEvent(new Event('pointerenter'));
    source.detectChanges();
    target.detectChanges();

    expect(source.nativeElement.querySelector('[role="tooltip"]')?.textContent).toContain('2/s');
    expect(target.nativeElement.querySelector('[role="tooltip"]')?.textContent).toContain('2/s');
  });

  it('marks annotations by kind and shares one marker per sample with the most important kind', () => {
    const fixture = render();
    fixture.componentRef.setInput('annotations', [
      { timestamp: data[1].timestamp, kind: 'save', label: 'Corefile saved to Kubernetes' },
      {
        timestamp: data[2].timestamp - 1,
        kind: 'reload',
        label: 'CoreDNS reload attempt observed',
      },
      { timestamp: data[2].timestamp, kind: 'failure', label: 'CoreDNS reload failure observed' },
    ]);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const icons = (selector: string) =>
      fixture.debugElement
        .queryAll(By.css(selector))
        .map((icon) => icon.injector.get(NgIcon).name());
    expect(icons('[data-marker] ng-icon')).toEqual(['lucideSave', 'lucideTriangleAlert']);
    const markers = element.querySelectorAll<HTMLElement>('[data-marker]');
    expect(markers[1].style.color).toBe('var(--chart-marker-failure)');
    expect(element.querySelectorAll('svg line[stroke-dasharray="2 4"]')).toHaveLength(2);
  });
});
