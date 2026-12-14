import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowLeft, lucideCheck, lucideChevronDown } from '@ng-icons/lucide';
import { HlmBreadcrumbImports } from '@spartan-ng/helm/breadcrumb';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';

export interface Crumb {
  label: string;
  /** Muted prefix naming what the label is, e.g. "Server block" or "Plugin". */
  kind?: string;
  /** Router link of an ancestor page; the last crumb is always the current page. */
  link?: RouterLink['routerLink'];
  /** Render the label in monospace, e.g. for server block addresses and plugin names. */
  mono?: boolean;
  /** Grouped destinations available from this crumb. */
  groups?: readonly CrumbGroup[];
  menuLabel?: string;
}

export interface CrumbGroup {
  label: string;
  items: readonly {
    label: string;
    link: RouterLink['routerLink'];
    selected?: boolean;
  }[];
}

/** Navigation trail from the Corefile overview to the current page. */
@Component({
  selector: 'app-breadcrumb',
  imports: [
    RouterLink,
    NgIcon,
    HlmBreadcrumbImports,
    HlmButtonImports,
    HlmDropdownMenuImports,
    HlmTooltipImports,
  ],
  providers: [provideIcons({ lucideArrowLeft, lucideCheck, lucideChevronDown })],
  host: { class: 'flex items-center gap-2' },
  templateUrl: './breadcrumb.html',
  styleUrl: './breadcrumb.css',
})
export class Breadcrumb {
  readonly items = input.required<readonly Crumb[]>();
  /** Accessible label of the back button; defaults to "Back to <parent crumb>". */
  readonly backLabel = input<string>();
  /** Closest linked ancestor, the target of the back button. */
  protected readonly parent = computed(() => {
    const items = this.items();
    for (let i = items.length - 2; i >= 0; i--) {
      if (items[i].link !== undefined) return items[i];
    }
    return undefined;
  });
}
