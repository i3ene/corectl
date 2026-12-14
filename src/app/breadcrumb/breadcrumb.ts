import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowLeft } from '@ng-icons/lucide';
import { HlmBreadcrumbImports } from '@spartan-ng/helm/breadcrumb';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';

export interface Crumb {
  label: string;
  /** Router link of an ancestor page; the last crumb is always the current page. */
  link?: RouterLink['routerLink'];
  /** Render the label in monospace, e.g. for server block addresses and plugin names. */
  mono?: boolean;
}

/** Navigation trail from the server block list to the current page. */
@Component({
  selector: 'app-breadcrumb',
  imports: [RouterLink, NgIcon, HlmBreadcrumbImports, HlmButtonImports, HlmTooltipImports],
  providers: [provideIcons({ lucideArrowLeft })],
  host: { class: 'flex items-center gap-2' },
  template: `
    @if (parent(); as up) {
      <a
        hlmBtn
        variant="ghost"
        size="icon-sm"
        id="breadcrumb-back"
        [routerLink]="up.link"
        [attr.aria-label]="backLabel() ?? 'Back to ' + up.label"
        [hlmTooltip]="backLabel() ?? 'Back to ' + up.label"
        position="right"
      >
        <ng-icon name="lucideArrowLeft" />
      </a>
    } @else {
      <!-- Kept (disabled) on the top-level page so the trail does not shift. -->
      <button
        hlmBtn
        variant="ghost"
        size="icon-sm"
        type="button"
        id="breadcrumb-back"
        aria-label="Back (already at the top level)"
        disabled
      >
        <ng-icon name="lucideArrowLeft" />
      </button>
    }
    <nav hlmBreadcrumb class="min-w-0">
      <ol hlmBreadcrumbList>
        @for (crumb of items(); track $index; let last = $last) {
          <li hlmBreadcrumbItem class="min-w-0">
            @if (last || crumb.link === undefined) {
              <span
                hlmBreadcrumbPage
                class="block max-w-64 truncate"
                [class.font-mono]="crumb.mono"
                [hlmTooltip]="crumb.label"
                [tooltipDisabled]="crumb.label.length <= 32"
              >
                {{ crumb.label }}
              </span>
            } @else {
              <a
                hlmBreadcrumbLink
                class="block max-w-64 truncate"
                [class.font-mono]="crumb.mono"
                [link]="crumb.link"
                [hlmTooltip]="crumb.label"
                [tooltipDisabled]="crumb.label.length <= 32"
              >
                {{ crumb.label }}
              </a>
            }
          </li>
          @if (!last) {
            <li hlmBreadcrumbSeparator></li>
          }
        }
      </ol>
    </nav>
  `,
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
