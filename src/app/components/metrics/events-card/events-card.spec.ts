import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { NgIcon } from '@ng-icons/core';
import { beforeEach, describe, expect, it } from 'vitest';
import type { TimelineAnnotation } from '@corectl/app/utils/metrics-series';
import { EventsCard } from './events-card';

describe('events card', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  function render(events: TimelineAnnotation[]) {
    const fixture = TestBed.createComponent(EventsCard);
    fixture.componentRef.setInput('events', events);
    fixture.detectChanges();
    return fixture;
  }

  it('lists events newest first with their marker icon and highlights them on focus', () => {
    const save = { timestamp: Date.UTC(2026, 11, 14, 12), kind: 'save', label: 'Saved' } as const;
    const failure = {
      timestamp: save.timestamp + 10_000,
      kind: 'failure',
      label: 'CoreDNS reload failure observed (coredns-1)',
    } as const;
    const fixture = render([save, failure]);
    const highlighted: (number | null)[] = [];
    fixture.componentInstance.highlight.subscribe((timestamp) => highlighted.push(timestamp));

    const items = fixture.debugElement.queryAll(By.css('hlm-trace-line'));
    expect(items.map((item) => item.nativeElement.textContent)).toEqual([
      expect.stringContaining(save.label),
      expect.stringContaining(failure.label),
    ]);
    expect(
      items.map((item) => item.query(By.directive(NgIcon)).injector.get(NgIcon).name()),
    ).toEqual(['lucideSave', 'lucideTriangleAlert']);

    items[1].triggerEventHandler('focus');
    items[1].triggerEventHandler('blur');
    expect(highlighted).toEqual([failure.timestamp, null]);

    const toggle = fixture.nativeElement.querySelector('#events-order') as HTMLButtonElement;
    const listChildren = () =>
      [...fixture.nativeElement.querySelector('[role=list]').children].map((child: Element) =>
        child.hasAttribute('hlmMarker') ? 'separator' : child.localName,
      );
    expect(listChildren()).toEqual(['separator', 'hlm-trace']);
    expect(toggle.textContent?.trim()).toBe('');
    expect(toggle.getAttribute('aria-label')).toBe('Show newest first');
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-label')).toBe('Show oldest first');
    expect(listChildren()).toEqual(['hlm-trace', 'separator']);
    expect(
      fixture.debugElement
        .queryAll(By.css('hlm-trace-line'))
        .map((item) => item.nativeElement.textContent),
    ).toEqual([expect.stringContaining(failure.label), expect.stringContaining(save.label)]);
  });

  it('paginates newest first, groups by day and filters by time range and type', () => {
    const now = Date.now();
    const events: TimelineAnnotation[] = Array.from({ length: 12 }, (_, index) => ({
      timestamp: now - index * 60_000,
      kind: index === 0 ? 'failure' : 'reload',
      label: `Reload ${index}`,
    }));
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    events.push({ timestamp: yesterday.getTime(), kind: 'save', label: 'Saved yesterday' });
    const fixture = render(events);
    const card = fixture.componentInstance as unknown as {
      setRange(range: string): void;
      setDays(days: [Date, Date] | null): void;
      setKinds(kinds: string[]): void;
    };
    const element: HTMLElement = fixture.nativeElement;
    const labels = () =>
      [...element.querySelectorAll('hlm-trace-line')].map((line) =>
        line.textContent?.replace(/\s+/g, ' ').trim(),
      );
    const separators = () =>
      [...element.querySelectorAll('[hlmMarker]')].map((marker) => marker.textContent?.trim());

    expect(labels()).toHaveLength(10);
    expect(labels().at(-1)).toContain('Reload 0');
    expect(
      [...element.querySelectorAll('hlm-trace-line')].at(-1)?.getAttribute('data-status'),
    ).toBe('error');

    const pageTwo = [...element.querySelectorAll('a[hlmPaginationLink]')].find(
      (link) => link.textContent?.trim() === '2',
    ) as HTMLElement;
    pageTwo.click();
    fixture.detectChanges();
    expect(labels()).toEqual([
      expect.stringContaining('Saved yesterday'),
      expect.stringContaining('Reload 11'),
      expect.stringContaining('Reload 10'),
    ]);
    expect(separators()).toEqual(
      yesterday.toDateString() === new Date(now - 11 * 60_000).toDateString()
        ? ['Yesterday']
        : ['Yesterday', 'Today'],
    );

    card.setKinds(['save', 'failure']);
    fixture.detectChanges();
    expect(labels()).toEqual([
      expect.stringContaining('Saved yesterday'),
      expect.stringContaining('Reload 0'),
    ]);

    card.setKinds([]);
    card.setRange('custom');
    card.setDays([yesterday, yesterday]);
    fixture.detectChanges();
    expect(element.querySelector('hlm-date-range-picker')).not.toBeNull();
    expect(labels()).toEqual([expect.stringContaining('Saved yesterday')]);

    const pad = (value: number) => String(value).padStart(2, '0');
    const savedAt = `${pad(yesterday.getHours())}:${pad(yesterday.getMinutes())}:${pad(yesterday.getSeconds())}`;
    const setTimeInput = (id: string, value: string) => {
      const input = element.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = value;
      input.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    setTimeInput('events-from-time', savedAt);
    setTimeInput('events-to-time', savedAt);
    expect(labels()).toEqual([expect.stringContaining('Saved yesterday')]);
    setTimeInput('events-from-time', '23:59:59');
    setTimeInput('events-to-time', '00:00:00');
    expect(labels()).toEqual([]);

    card.setRange('15m');
    fixture.detectChanges();
    expect(labels()).toHaveLength(10);
    expect(labels()[0]).toContain('Reload 9');
  });
  it('explains when no events were observed and mentions the retention', () => {
    const fixture = TestBed.createComponent(EventsCard);
    fixture.componentRef.setInput('events', []);
    fixture.componentRef.setInput('retentionMs', 86_400_000);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No events observed yet.');
    expect(fixture.nativeElement.textContent).toContain('Retained for up to 24 hours.');
  });
});
