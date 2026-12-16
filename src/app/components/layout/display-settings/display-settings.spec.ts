import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { version } from '@corectl/package.json';
import { PageMotionService } from '@corectl/app/services/page-motion.service';
import { ThemeService } from '@corectl/app/services/theme.service';
import { DisplaySettings } from './display-settings';

describe('DisplaySettings', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [DisplaySettings],
      providers: [{ provide: PLATFORM_ID, useValue: 'browser' }],
    });
  });

  it('toggles dark mode and animations with separate on and off icons', async () => {
    const fixture = TestBed.createComponent(DisplaySettings);
    const theme = TestBed.inject(ThemeService);
    const motion = TestBed.inject(PageMotionService);
    theme.set('light');
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('#display-settings')!
      .click();
    await fixture.whenStable();
    fixture.detectChanges();

    const menu = () =>
      document.querySelector<HTMLElement>(
        '[data-slot="dropdown-menu-content"], hlm-dropdown-menu',
      )!;
    const item = (id: string) => menu().querySelector<HTMLButtonElement>(`#${id}`)!;
    const icon = (id: string) => item(id).querySelector('ng-icon')!.innerHTML;
    const expectToggle = (id: string, on: boolean) => {
      expect(item(id).getAttribute('aria-checked')).toBe(String(on));
      expect(item(id).textContent).toContain(on ? 'On' : 'Off');
    };

    expect(item('dark-mode').textContent?.trim()).toBe('Light theme');
    const lightIcon = icon('dark-mode');
    item('dark-mode').click();
    fixture.detectChanges();
    expect(theme.theme()).toBe('dark');
    expect(item('dark-mode').textContent?.trim()).toBe('Dark theme');
    expect(icon('dark-mode')).not.toBe(lightIcon);

    expectToggle('page-animations', true);
    const onIcon = icon('page-animations');
    item('page-animations').click();
    fixture.detectChanges();
    expect(motion.enabled()).toBe(false);
    expectToggle('page-animations', false);
    expect(icon('page-animations')).not.toBe(onIcon);
  });

  it('shows the packaged version and opens app information from the menu', async () => {
    const fixture = TestBed.createComponent(DisplaySettings);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLButtonElement>('#display-settings')!.click();
    await fixture.whenStable();

    const about = document.querySelector<HTMLButtonElement>(
      'hlm-dropdown-menu button[aria-haspopup="menu"]',
    )!;
    expect(about.textContent).toContain(`v${version}`);

    about.click();
    await fixture.whenStable();

    const submenu = document.querySelector('[aria-label="About corectl"]')!;
    expect(submenu.textContent).toContain('CoreDNS');
    expect(submenu.querySelector('a')?.href).toBe('https://github.com/i3ene/corectl');
  });
});
