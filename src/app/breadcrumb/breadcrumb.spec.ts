import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Breadcrumb } from './breadcrumb';

describe('Breadcrumb', () => {
  it('links ancestors and marks the last crumb as the current page', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Breadcrumb);
    fixture.componentRef.setInput('items', [
      { label: 'Server blocks and snippets', link: '/corefile' },
      { label: '.:53', link: ['/corefile', 'blocks', 0], mono: true },
      { label: 'forward', mono: true },
    ]);
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;

    const back = host.querySelector('#breadcrumb-back');
    expect(back?.getAttribute('href')).toBe('/corefile/blocks/0');
    expect(back?.getAttribute('aria-label')).toBe('Back to .:53');

    const links = [...host.querySelectorAll('nav a')];
    expect(links.map((link) => [link.textContent?.trim(), link.getAttribute('href')])).toEqual([
      ['Server blocks and snippets', '/corefile'],
      ['.:53', '/corefile/blocks/0'],
    ]);
    const current = host.querySelector('[aria-current="page"]');
    expect(current?.textContent?.trim()).toBe('forward');
    expect(current?.tagName).toBe('SPAN');
    expect(host.querySelectorAll('[data-slot="breadcrumb-separator"]').length).toBe(2);
  });

  it('disables the back button on the top-level page', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Breadcrumb);
    fixture.componentRef.setInput('items', [{ label: 'Server blocks and snippets' }]);
    await fixture.whenStable();
    const back: HTMLButtonElement = fixture.nativeElement.querySelector('#breadcrumb-back');
    expect(back.tagName).toBe('BUTTON');
    expect(back.disabled).toBe(true);
  });
});
