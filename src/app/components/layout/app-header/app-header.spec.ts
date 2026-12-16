import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { expect, it } from 'vitest';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { AppHeader } from './app-header';

async function render(source: string) {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  });
  const fixture = TestBed.createComponent(AppHeader);
  const corefile = TestBed.inject(CorefileService);
  const element: HTMLElement = fixture.nativeElement;
  const http = TestBed.inject(HttpTestingController);
  http.expectOne('/api/corefile').flush({ source, resourceVersion: '1' });
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, element, corefile, http, link: () => element.querySelector('#metrics-link')! };
}

it('disables the Metrics link only when Prometheus is missing from the saved Corefile', async () => {
  const { fixture, corefile, link } = await render('. {\n errors\n}');
  expect(link().getAttribute('aria-disabled')).toBe('true');
  expect(link().getAttribute('tabindex')).toBe('0');
  expect(link().hasAttribute('href')).toBe(false);

  const enabled = '. {\n prometheus :9253\n}';
  corefile.update(enabled);
  fixture.detectChanges();
  expect(link().hasAttribute('href')).toBe(false);

  corefile.update(corefile.saved());
  corefile.receiveRemote({ source: enabled, resourceVersion: '2' });
  fixture.detectChanges();
  expect(link().hasAttribute('aria-disabled')).toBe(false);
  expect(link().getAttribute('href')).toBe('/metrics');
});

it('adds Prometheus to the selected block without saving or adding it twice', async () => {
  const source = '. {\n  errors\n}\nexample.org {\n  log\n}\n';
  const { fixture, element, corefile, http, link } = await render(source);
  const openSetup = async () => {
    element.querySelector<HTMLButtonElement>('#setup-metrics')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await openSetup();
  const add = document.querySelector<HTMLButtonElement>('#add-prometheus-to-draft')!;
  expect(add.disabled).toBe(true);
  const select = document.querySelector<HTMLSelectElement>('#metrics-server-block')!;
  select.value = [...select.options].find(
    (option) => option.textContent?.trim() === 'example.org',
  )!.value;
  select.dispatchEvent(new Event('change'));
  fixture.detectChanges();
  expect(add.disabled).toBe(false);
  add.click();
  await fixture.whenStable();
  fixture.detectChanges();

  expect(corefile.source()).toBe('. {\n  errors\n}\nexample.org {\n  log\n  prometheus :9153\n}\n');
  expect(corefile.saved()).toBe(source);
  expect(corefile.dirty()).toBe(true);
  expect(link().getAttribute('aria-disabled')).toBe('true');
  http.expectNone(() => true);

  await openSetup();
  expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain(
    'Prometheus is in the draft',
  );
  expect(document.querySelector('#add-prometheus-to-draft')).toBeNull();
});
