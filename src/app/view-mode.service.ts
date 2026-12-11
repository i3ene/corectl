import { DOCUMENT, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type ViewMode = 'cards' | 'table';
export type ViewList = 'blocks' | 'plugins';

export const VIEW_MODE_STORAGE_KEY = 'corectl-view-modes';

const DEFAULT_MODES: Readonly<Record<ViewList, ViewMode>> = { blocks: 'table', plugins: 'cards' };

/** Remembers per list whether it is shown as cards or as a table. */
@Injectable({ providedIn: 'root' })
export class ViewModeService {
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly modes = signal<Record<ViewList, ViewMode>>(this.readStored());
  readonly blocks = () => this.modes().blocks;
  readonly plugins = () => this.modes().plugins;

  set(list: ViewList, mode: ViewMode): void {
    this.modes.update((modes) => ({ ...modes, [list]: mode }));
    try {
      this.document.defaultView?.localStorage.setItem(
        VIEW_MODE_STORAGE_KEY,
        JSON.stringify(this.modes()),
      );
    } catch {
      // Storage can be unavailable (privacy mode); the choice then lasts for this page only.
    }
  }

  private readStored(): Record<ViewList, ViewMode> {
    const modes = { ...DEFAULT_MODES };
    if (!this.browser) return modes;
    try {
      const stored: unknown = JSON.parse(
        this.document.defaultView?.localStorage.getItem(VIEW_MODE_STORAGE_KEY) ?? '{}',
      );
      for (const list of Object.keys(modes) as ViewList[]) {
        const value = (stored as Partial<Record<ViewList, unknown>> | null)?.[list];
        if (value === 'cards' || value === 'table') modes[list] = value;
      }
    } catch {
      // Ignore unreadable or malformed storage and use the defaults.
    }
    return modes;
  }
}
