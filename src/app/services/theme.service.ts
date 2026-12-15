import { computed, DOCUMENT, effect, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type Theme = 'light' | 'dark';

/** Also read by the inline script in index.html that applies the theme before Angular starts. */
export const THEME_STORAGE_KEY = 'corectl-theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly media = this.browser
    ? this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)')
    : undefined;
  private readonly systemDark = signal(this.media?.matches ?? false);
  /** Explicit choice of the user; `null` follows the operating system preference. */
  private readonly chosen = signal<Theme | null>(this.readStored());
  readonly theme = computed<Theme>(() => this.chosen() ?? (this.systemDark() ? 'dark' : 'light'));

  constructor() {
    this.media?.addEventListener('change', (event) => this.systemDark.set(event.matches));
    effect(() => {
      if (this.browser) {
        this.document.documentElement.classList.toggle('dark', this.theme() === 'dark');
      }
    });
  }

  toggle(): void {
    this.set(this.theme() === 'dark' ? 'light' : 'dark');
  }

  set(next: Theme): void {
    this.chosen.set(next);
    try {
      this.document.defaultView?.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Storage can be unavailable (privacy mode); the choice then lasts for this page only.
    }
  }

  private readStored(): Theme | null {
    if (!this.browser) return null;
    try {
      const value = this.document.defaultView?.localStorage.getItem(THEME_STORAGE_KEY);
      return value === 'light' || value === 'dark' ? value : null;
    } catch {
      return null;
    }
  }
}
