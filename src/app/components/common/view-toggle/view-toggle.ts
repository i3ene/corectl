import { Component, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLayoutList, lucideTable2 } from '@ng-icons/lucide';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { ViewMode } from '@corectl/app/services/view-mode.service';

/** Switches a list between card and table layout. */
@Component({
  selector: 'app-view-toggle',
  imports: [NgIcon, HlmToggleGroupImports, HlmTooltipImports],
  providers: [provideIcons({ lucideLayoutList, lucideTable2 })],
  templateUrl: './view-toggle.html',
  styleUrl: './view-toggle.css',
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
