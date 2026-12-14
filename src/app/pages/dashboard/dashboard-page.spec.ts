import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { ViewModeService } from '../../services/view-mode.service';
import { DashboardPage } from './dashboard-page';
import { CorefileService } from '../../services/corefile.service';

const source =
  '. {\n  errors\n}\n\nimport extras/*\n\n(common) {\n  cache 30\n}\n\nexample.org {\n  import "common"\n}\n';

async function render(corefile = source) {
  const fixture = TestBed.createComponent(DashboardPage);
  const http = TestBed.inject(HttpTestingController);
  http
    .expectOne({ method: 'GET', url: '/api/corefile' })
    .flush({ source: corefile, resourceVersion: '1' });
  await fixture.whenStable();
  fixture.detectChanges();
  http.expectOne({ method: 'GET', url: '/api/metrics' }).flush({
    sampledAt: '2026-12-14T12:00:00.000Z',
    history: [],
    error: '',
    failedPods: 0,
    pods: [
      {
        name: 'coredns-1',
        responses: { NOERROR: 100 },
        cacheHits: 7,
        cacheMisses: 3,
        cacheAvailable: true,
      },
    ],
  });
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, element: fixture.nativeElement as HTMLElement, http };
}

describe('DashboardPage list', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });
  });

  it('shows the live CoreDNS overview and cumulative cache hit ratio', async () => {
    const { element } = await render();

    expect(element.querySelector('#metrics-title')?.textContent).toContain('DNS traffic');
    expect(element.textContent).toContain('Cache hit ratio');
    expect(element.textContent).toContain('70%');
    expect(element.textContent).toContain('7');
    expect(element.textContent).toContain('3');
    expect(element.textContent).toContain('Collecting a second sample');
  });

  it('lists both types in DashboardPage order in both layouts with their own route indexes', async () => {
    const { fixture, element } = await render();
    const links = () =>
      Array.from(element.querySelectorAll('a[href^="/corefile/"]'), (link) =>
        link.getAttribute('href'),
      );
    const expected = ['/corefile/blocks/0', '/corefile/snippets/0', '/corefile/blocks/1'];
    expect(element.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(links()).toEqual(expected);

    element.querySelector<HTMLButtonElement>('#blocks-view-cards')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(ViewModeService).blocks()).toBe('cards');
    expect(element.querySelector('table')).toBeNull();
    expect(
      element.querySelectorAll('section[aria-labelledby]:not([aria-labelledby="metrics-title"])'),
    ).toHaveLength(3);
    // Card actions live in the footer, which only renders for expanded cards.
    expect(links()).toEqual([]);
    element.querySelector<HTMLButtonElement>('button[aria-expanded]:not(#metrics-toggle)')!.click();
    await fixture.whenStable();
    expect(links()).toEqual(expected);
  });

  it('moves a snippet across a server block but not below a block that imports it', async () => {
    const { fixture, element } = await render();
    const service = TestBed.inject(CorefileService);
    const move = (direction: string) =>
      element
        .querySelector<HTMLButtonElement>(`[aria-label="Move (common) ${direction}"]`)!
        .click();

    move('down');
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      '"import common" must stay below',
    );
    expect(service.source()).toBe(source);

    move('up');
    await fixture.whenStable();
    expect(service.source()).toBe(
      '(common) {\n  cache 30\n}\n\nimport extras/*\n\n. {\n  errors\n}\n\nexample.org {\n  import "common"\n}\n',
    );
  });

  it('removes the confirmed snippet from the draft using its snippet index', async () => {
    const { fixture, element, http } = await render(source + '\n(extra) {\n  log\n}\n');
    const service = TestBed.inject(CorefileService);
    element.querySelector<HTMLButtonElement>('[aria-label="Remove snippet (extra)"]')!.click();
    await fixture.whenStable();
    const dialog = document.querySelector('[role="alertdialog"]')!;
    expect(dialog.textContent).toContain('Remove snippet?');
    expect(dialog.textContent).toContain('(extra)');
    expect(service.dirty()).toBe(false);

    dialog.querySelector<HTMLButtonElement>('#confirm-remove-block')!.click();
    await fixture.whenStable();
    expect(service.source()).toBe(source);
    expect(service.dirty()).toBe(true);
    http.expectNone({ method: 'PUT', url: '/api/corefile' });
  });
});
