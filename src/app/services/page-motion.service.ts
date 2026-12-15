import { isPlatformBrowser } from '@angular/common';
import { DOCUMENT, inject, PLATFORM_ID, Service, signal } from '@angular/core';

const STORAGE_KEY = 'corectl-page-motion';

@Service()
export class PageMotionService {
  private readonly window = isPlatformBrowser(inject(PLATFORM_ID))
    ? inject(DOCUMENT).defaultView
    : null;
  private readonly preference = signal(this.readStored());
  readonly enabled = this.preference.asReadonly();

  allowsTransition(): boolean {
    return this.enabled() && !this.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  toggle(): void {
    const enabled = !this.enabled();
    this.preference.set(enabled);
    try {
      this.window?.localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
    } catch (error) {
      console.warn('Unable to remember the page animation preference.', error);
    }
  }

  private readStored(): boolean {
    try {
      return this.window?.localStorage.getItem(STORAGE_KEY) !== 'off';
    } catch (error) {
      console.warn('Unable to read the page animation preference.', error);
      return true;
    }
  }
}
