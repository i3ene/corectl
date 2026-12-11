import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { ViewModeService } from '../view-mode.service';
import { Corefile } from './corefile';
import { CorefileService } from './corefile.service';

const source =
  '. {\n  errors\n}\n\nimport extras/*\n\n(common) {\n  cache 30\n}\n\nexample.org {\n  import "common"\n}\n';

async function render(corefile = source) {
  const fixture = TestBed.createComponent(Corefile);
  const http = TestBed.inject(HttpTestingController);
  http
    .expectOne({ method: 'GET', url: '/api/corefile' })
    .flush({ source: corefile, resourceVersion: '1' });
  await fixture.whenStable();
  return { fixture, element: fixture.nativeElement as HTMLElement, http };
}

describe('Corefile list', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [Corefile],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
  });

  it('lists both types in Corefile order in both layouts with their own route indexes', async () => {
    const { fixture, element } = await render();
    const links = () =>
      Array.from(element.querySelectorAll('a'), (link) => link.getAttribute('href'));
    const expected = ['/corefile/blocks/0', '/corefile/snippets/0', '/corefile/blocks/1'];
    expect(element.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(links()).toEqual(expected);

    element.querySelector<HTMLButtonElement>('#blocks-view-cards')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(ViewModeService).blocks()).toBe('cards');
    expect(element.querySelector('table')).toBeNull();
    expect(element.querySelectorAll('section[aria-labelledby]')).toHaveLength(3);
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
