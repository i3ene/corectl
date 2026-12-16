import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLoaderCircle, lucideSave, lucideTriangleAlert, lucideX } from '@ng-icons/lucide';
import { notify as toast } from '@corectl/app/utils/notify';
import { HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { diffHunks, diffLines } from '@corectl/shared/coredns/diff';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { preflightCorefile } from '@corectl/shared/coredns/preflight';

/** Saves the draft to Kubernetes after showing the changes. */
@Component({
  selector: 'app-save-button',
  imports: [NgIcon, RouterLink, HlmAlertDialogImports, HlmButtonImports, HlmTooltipImports],
  providers: [provideIcons({ lucideLoaderCircle, lucideSave, lucideTriangleAlert, lucideX })],
  templateUrl: './save-button.html',
  styleUrl: './save-button.css',
  host: { class: 'inline-flex' },
})
export class SaveButton {
  protected readonly corefile = inject(CorefileService);
  protected readonly preflightIssues = computed(() => preflightCorefile(this.corefile.source()));

  protected readonly saveDisabled = computed(
    () =>
      !this.corefile.loaded() ||
      !this.corefile.dirty() ||
      this.corefile.pending() ||
      this.corefile.saving() ||
      this.corefile.loading() ||
      this.corefile.remoteChange() !== null,
  );

  protected readonly saveLabel = computed(() => {
    if (this.corefile.saving()) return 'Saving to Kubernetes...';
    if (this.corefile.loading() || !this.corefile.loaded()) return 'Save to Kubernetes';
    if (this.corefile.pending()) return 'Apply or reset plugin edits before saving';
    if (this.corefile.remoteChange()) {
      return 'The Corefile was changed in Kubernetes; use Reload to load it or keep your changes';
    }
    if (!this.corefile.dirty()) return 'Save to Kubernetes (no unsaved changes)';
    return 'Save to Kubernetes';
  });

  /** Changes since the last load or save, shown before saving; only computed while open. */
  protected readonly saveDiff = computed(() => {
    const lines = diffLines(this.corefile.saved(), this.corefile.source());
    return {
      hunks: diffHunks(lines),
      added: lines.filter((line) => line.type === 'add').length,
      removed: lines.filter((line) => line.type === 'remove').length,
    };
  });

  protected async save(): Promise<void> {
    if (!(await this.corefile.save())) return;
    toast.success('Saved to Kubernetes', {
      description: 'CoreDNS applies the new Corefile on its next reload.',
      closeButton: true,
    });
  }
}
