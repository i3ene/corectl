import { Component, inject } from '@angular/core';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { CorefileService } from '@corectl/app/services/corefile.service';

/** Shows whether changes made in Kubernetes arrive live. */
@Component({
  selector: 'app-sync-status',
  imports: [HlmTooltipImports],
  templateUrl: './sync-status.html',
  styleUrl: './sync-status.css',
  host: { class: 'inline-flex' },
})
export class SyncStatus {
  protected readonly corefile = inject(CorefileService);
}
