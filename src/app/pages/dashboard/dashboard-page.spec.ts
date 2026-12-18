import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ViewModeService } from '@corectl/app/services/view-mode.service';
import { DashboardPage } from './dashboard-page';
import { CorefileService } from '@corectl/app/services/corefile.service';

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
  beforeAll(() => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });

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

  it('introduces the dashboard before the traffic and Corefile editor sections', async () => {
    const { element } = await render();
    const section = element.querySelector('section[aria-labelledby="blocks-title"]')!;

    expect(
      Array.from(element.querySelectorAll('h1, h2'), (heading) => heading.textContent?.trim()),
    ).toEqual([
      'CoreDNS dashboard',
      'DNS traffic',
      'Server blocks and snippets',
      'Top-level imports',
    ]);
    expect(section.textContent).toContain('Choose a block or snippet');
    expect(section.querySelector('app-block-list')).not.toBeNull();
    expect(section.querySelector('app-add-block-form')).not.toBeNull();
    expect(section.querySelector('app-metrics-overview')).toBeNull();
  });

  it('turns completed addresses into removable chips and submits the remaining text in order', async () => {
    const { fixture, element, http } = await render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const input = element.querySelector<HTMLInputElement>('#block-addresses')!;

    input.value = 'example.net:53 ';
    input.dispatchEvent(new InputEvent('input', { data: ' ' }));
    await fixture.whenStable();

    expect(input.value).toBe('');
    expect(
      element.querySelector('hlm-combobox-multiple hlm-combobox-chip')?.textContent?.trim(),
    ).toBe('example.net:53');

    input.value = 'unused.example, tls://example.com:853';
    input.dispatchEvent(new InputEvent('input', { inputType: 'insertFromPaste' }));
    await fixture.whenStable();

    expect(input.value).toBe('tls://example.com:853');
    expect(input.hasAttribute('role')).toBe(false);
    expect(input.hasAttribute('aria-haspopup')).toBe(false);
    expect(input.hasAttribute('aria-expanded')).toBe(false);
    expect(document.querySelector('[role="listbox"]')).toBeNull();
    element
      .querySelector<HTMLButtonElement>('[aria-label="Remove address unused.example"]')!
      .click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(input);
    expect(TestBed.inject(CorefileService).source()).toBe(source);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    await fixture.whenStable();
    expect(TestBed.inject(CorefileService).source()).toBe(
      source + '\nexample.net:53 tls://example.com:853 {\n}\n',
    );
    expect(navigate).toHaveBeenCalledWith(['/corefile/blocks', 2]);
    expect(input.value).toBe('');
    expect(element.querySelector('[aria-label="Remove address example.net:53"]')).toBeNull();
    http.expectNone({ method: 'PUT', url: '/api/corefile' });
  });

  it('submits with only chips and keeps them available for removal if validation fails', async () => {
    const { fixture, element } = await render();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const input = element.querySelector<HTMLInputElement>('#block-addresses')!;
    input.value = 'example.org example.net  ';
    input.dispatchEvent(new InputEvent('input', { data: ' ' }));
    await fixture.whenStable();

    expect(input.value).toBe('');
    input.form!.requestSubmit();
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('already exists');
    expect(TestBed.inject(CorefileService).source()).toBe(source);

    element.querySelector<HTMLButtonElement>('[aria-label="Remove address example.org"]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('[aria-label="Remove address example.org"]')).toBeNull();
    input.form!.requestSubmit();
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(TestBed.inject(CorefileService).source()).toBe(source + '\nexample.net {\n}\n');
    expect(input.validity.valueMissing).toBe(true);
  });

  it('uses Spartan keyboard removal without opening suggestions', async () => {
    const { fixture, element } = await render();
    const input = element.querySelector<HTMLInputElement>('#block-addresses')!;
    input.focus();
    input.value = 'example.net example.com ';
    input.dispatchEvent(new InputEvent('input', { data: ' ' }));
    await fixture.whenStable();

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', cancelable: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
    await fixture.whenStable();

    expect(element.querySelector('[aria-label="Remove address example.com"]')).toBeNull();
    expect(
      element.querySelector<HTMLButtonElement>('[aria-label="Remove address example.net"]')
        ?.tabIndex,
    ).toBe(0);
    expect(document.activeElement).toBe(input);
    expect(document.querySelector('[role="listbox"]')).toBeNull();
  });

  it.each(['cards', 'table'] as const)(
    'shows %s skeletons during the initial load, not during background refreshes',
    async (mode) => {
      TestBed.inject(ViewModeService).set('blocks', mode);
      const fixture = TestBed.createComponent(DashboardPage);
      fixture.detectChanges();
      const element: HTMLElement = fixture.nativeElement;
      const placeholder = element.querySelector('app-content-skeleton')!;
      expect(placeholder.getAttribute('aria-busy')).toBe('true');
      expect(placeholder.textContent).toContain('Loading server blocks and snippets');
      expect(!!placeholder.querySelector('table')).toBe(mode === 'table');
      expect(element.querySelector('app-block-list')).toBeNull();

      const http = TestBed.inject(HttpTestingController);
      http.expectOne('/api/corefile').flush({ source, resourceVersion: '1' });
      await fixture.whenStable();
      fixture.detectChanges();
      http.expectOne('/api/metrics').flush({
        sampledAt: '2026-12-14T12:00:00Z',
        pods: [{ name: 'coredns-1', responses: {}, cacheAvailable: false }],
        failedPods: 0,
        history: [],
        error: '',
      });
      await fixture.whenStable();
      fixture.detectChanges();
      expect(element.querySelector('app-content-skeleton')).toBeNull();
      expect(element.querySelector('app-block-list')).not.toBeNull();

      const refresh = TestBed.inject(CorefileService).load(true);
      fixture.detectChanges();
      expect(element.querySelector('app-content-skeleton')).toBeNull();
      expect(element.querySelector('app-block-list')).not.toBeNull();
      http.expectOne('/api/corefile').flush({ source, resourceVersion: '2' });
      await refresh;
      http.verify();
    },
  );

  it('removes the skeleton when the initial Corefile request fails', async () => {
    const fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http
      .expectOne('/api/corefile')
      .flush({ message: 'Unable to load Corefile' }, { status: 500, statusText: 'Server error' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-content-skeleton')).toBeNull();
    expect(TestBed.inject(CorefileService).error()).toContain('Unable to load Corefile');
    http.verify();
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
    expect(element.querySelectorAll('app-block-list section[aria-labelledby]')).toHaveLength(3);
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
