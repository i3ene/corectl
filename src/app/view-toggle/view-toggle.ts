import { Component, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLayoutList, lucideTable2 } from '@ng-icons/lucide';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { ViewMode } from '../view-mode.service';

/** Switches a list between card and table layout. */
@Component({
  selector: 'app-view-toggle',
  imports: [NgIcon, HlmToggleGroupImports, HlmTooltipImports],
  providers: [provideIcons({ lucideLayoutList, lucideTable2 })],
  template: `
    <!-- Disabled buttons get no pointer events, so the wrapper shows the reason then. -->
    <span class="inline-flex" [hlmTooltip]="disabledReason()" [tooltipDisabled]="!disabledReason()">
      <hlm-toggle-group
        variant="outline"
        size="sm"
        [attr.aria-label]="label()"
        [nullable]="false"
        [disabled]="!!disabledReason()"
        [value]="mode()"
        (valueChange)="changed($event)"
      >
        <button
          hlmToggleGroupItem
          value="cards"
          [id]="id() + '-cards'"
          aria-label="Show as cards"
          hlmTooltip="Show as cards"
        >
          <ng-icon name="lucideLayoutList" />
        </button>
        <button
          hlmToggleGroupItem
          value="table"
          [id]="id() + '-table'"
          aria-label="Show as table"
          hlmTooltip="Show as table"
        >
          <ng-icon name="lucideTable2" />
        </button>
      </hlm-toggle-group>
    </span>
  `,
})
export class ViewToggle {
  readonly id = input.required<string>();
  readonly label = input.required<string>();
  readonly mode = input.required<ViewMode>();
  /** When set, switching is disabled and the reason is shown as tooltip. */
  readonly disabledReason = input('');
  readonly modeChange = output<ViewMode>();

  protected changed(value: unknown): void {
    if (value === 'cards' || value === 'table') this.modeChange.emit(value);
  }
}
