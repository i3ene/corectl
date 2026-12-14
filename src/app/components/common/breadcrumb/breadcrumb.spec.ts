import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Breadcrumb } from './breadcrumb';

describe('Breadcrumb', () => {
  it('links ancestors and marks the last crumb as the current page', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Breadcrumb);
    fixture.componentRef.setInput('items', [
      { label: 'Corefile', link: '/corefile' },
      { kind: 'Server block', label: '.:53', link: ['/corefile', 'blocks', 0], mono: true },
      { kind: 'Plugin', label: 'forward', mono: true },
    ]);
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;

    const back = host.querySelector('#breadcrumb-back');
    expect(back?.getAttribute('href')).toBe('/corefile/blocks/0');
    expect(back?.getAttribute('aria-label')).toBe('Back to .:53');

    const links = [...host.querySelectorAll('nav a')];
    expect(
      links.map((link) => [
        link.textContent?.replace(/\s+/g, ' ').trim(),
        link.getAttribute('href'),
      ]),
    ).toEqual([
      ['Corefile', '/corefile'],
      ['Server block .:53', '/corefile/blocks/0'],
    ]);
    const current = host.querySelector('[aria-current="page"]');
    expect(current?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Plugin forward');
    expect(current?.querySelector('span')?.textContent).toBe('Plugin');
    expect(current?.tagName).toBe('SPAN');
    expect(host.querySelectorAll('[data-slot="breadcrumb-separator"]').length).toBe(2);
  });

  it('disables the back button on the top-level page', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Breadcrumb);
    fixture.componentRef.setInput('items', [{ label: 'Corefile' }]);
    await fixture.whenStable();
    const back: HTMLButtonElement = fixture.nativeElement.querySelector('#breadcrumb-back');
    expect(back.tagName).toBe('BUTTON');
    expect(back.disabled).toBe(true);
  });

  it('opens grouped destinations and navigates without replacing the ancestor link', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'corefile/snippets/:index', component: Breadcrumb }])],
    });
    const fixture = TestBed.createComponent(Breadcrumb);
    fixture.componentRef.setInput('items', [
      { label: 'Corefile', link: '/corefile' },
      {
        kind: 'Server block',
        label: '.:53',
        link: ['/corefile', 'blocks', 0],
        menuLabel: 'Switch server block or snippet',
        groups: [
          {
            label: 'Server blocks',
            items: [{ label: '.:53', link: ['/corefile', 'blocks', 0], selected: true }],
          },
          { label: 'Snippets', items: [{ label: '(common)', link: ['/corefile', 'snippets', 0] }] },
        ],
      },
      { label: 'errors' },
    ]);
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('a[href="/corefile/blocks/0"]')).not.toBeNull();
    host
      .querySelector<HTMLButtonElement>('button[aria-label="Switch server block or snippet"]')!
      .click();
    await fixture.whenStable();
    const menu = document.querySelector('[role="menu"]')!;
    expect(menu.querySelector('[role="group"][aria-label="Server blocks"]')).not.toBeNull();
    expect(menu.querySelector('[role="group"][aria-label="Snippets"]')).not.toBeNull();
    expect(menu.querySelector('[aria-current="true"]')?.textContent).toContain('.:53');
    menu.querySelector<HTMLAnchorElement>('a[href="/corefile/snippets/0"]')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/corefile/snippets/0');
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });
});
