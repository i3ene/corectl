import { provideHttpClient } from '@angular/common/http';
import { ApplicationRef, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '@corectl/app/app.routes';
import { CorefileService } from '@corectl/app/services/corefile.service';

const source = '.:53 {\n errors\n log\n log example.org\n}\n(common) {\n cache 30\n}\n';

describe('plugin breadcrumb navigation', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter(routes),
        { provide: PLATFORM_ID, useValue: 'server' },
      ],
    });
    const corefile = TestBed.inject(CorefileService);
    corefile.source.set(source);
    corefile.loaded.set(true);
  });

  async function openMenu(harness: RouterTestingHarness, name: string) {
    harness
      .routeNativeElement!.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!
      .click();
    await TestBed.inject(ApplicationRef).whenStable();
    return document.querySelector('[role="menu"]')!;
  }

  it.each(['/corefile/blocks/0', '/corefile/blocks/0/plugins/1'])(
    'shows a skeleton instead of missing-content messages while loading %s',
    async (url) => {
      const corefile = TestBed.inject(CorefileService);
      corefile.loaded.set(false);
      corefile.loading.set(true);
      const harness = await RouterTestingHarness.create(url);
      const element = harness.routeNativeElement!;
      expect(element.querySelector('app-content-skeleton')).not.toBeNull();
      expect(element.querySelector('[role="alert"]')).toBeNull();
      expect(element.querySelector('app-plugin-editor')).toBeNull();

      corefile.loaded.set(true);
      corefile.loading.set(false);
      harness.detectChanges();
      expect(element.querySelector('app-content-skeleton')).toBeNull();
      expect(element.querySelector('h1')).not.toBeNull();
    },
  );

  it('switches plugin occurrences and blocks with menus derived from the live draft', async () => {
    const harness = await RouterTestingHarness.create('/corefile/blocks/0/plugins/1');
    let menu = await openMenu(harness, 'Switch plugin');
    expect([...menu.querySelectorAll('a')].map((item) => item.textContent?.trim())).toEqual([
      '1. errors',
      '2. log',
      '3. log',
    ]);
    menu.querySelector<HTMLAnchorElement>('a[href="/corefile/blocks/0/plugins/2"]')!.click();
    await TestBed.inject(ApplicationRef).whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/corefile/blocks/0/plugins/2');
    expect(harness.routeNativeElement!.textContent).toContain('plugin 3 of 3');

    TestBed.inject(CorefileService).update(
      source.replace(' log example.org', ' log example.org\n ready'),
    );
    harness.detectChanges();
    menu = await openMenu(harness, 'Switch plugin');
    expect(menu.textContent).toContain('4. ready');
    menu.querySelector<HTMLAnchorElement>('a[href="/corefile/blocks/0/plugins/2"]')!.click();
    await TestBed.inject(ApplicationRef).whenStable();

    menu = await openMenu(harness, 'Switch server block or snippet');
    menu.querySelector<HTMLAnchorElement>('a[href="/corefile/snippets/0"]')!.click();
    await TestBed.inject(ApplicationRef).whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/corefile/snippets/0');
    expect(harness.routeNativeElement!.querySelector('h1')?.textContent?.trim()).toBe('(common)');
  });

  it('preserves the unapplied-edits guard when switching plugins', async () => {
    const harness = await RouterTestingHarness.create('/corefile/blocks/0/plugins/1');
    const corefile = TestBed.inject(CorefileService);
    const editor = Symbol();
    corefile.markPending(editor, true);
    const menu = await openMenu(harness, 'Switch plugin');
    menu.querySelector<HTMLAnchorElement>('a[href="/corefile/blocks/0/plugins/0"]')!.click();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(TestBed.inject(Router).url).toBe('/corefile/blocks/0/plugins/1');
    corefile.markPending(editor, false);
  });

  it('shows unapplied-edit guidance after the fields on the standalone editor', async () => {
    const corefile = TestBed.inject(CorefileService);
    corefile.update('. {\n custom_plugin original\n}\n');
    const harness = await RouterTestingHarness.create('/corefile/blocks/0/plugins/0');
    const editor = harness.routeNativeElement!.querySelector('app-plugin-editor')!;
    const field = editor.querySelector('input')!;
    const notice = editor.querySelector('[role="status"]')!;
    expect(notice.textContent?.trim()).toBe('');

    field.value = 'edited';
    field.dispatchEvent(new Event('input'));
    harness.detectChanges();

    expect(corefile.pending()).toBe(true);
    expect(notice.textContent).toContain('Apply or reset plugin edits');
    expect(field.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    [...editor.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Reset edits'))!
      .click();
    harness.detectChanges();
    expect(notice.textContent?.trim()).toBe('');
    expect(corefile.pending()).toBe(false);
  });
});
