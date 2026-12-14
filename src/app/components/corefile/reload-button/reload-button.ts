import { Component, computed, effect, inject, untracked, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideDownload,
  lucidePencil,
  lucideRefreshCw,
  lucideRotateCcw,
  lucideX,
} from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmAlertDialog, HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { CorefileService } from '../../../services/corefile.service';

const REMOTE_CHANGE_TOAST = 'remote-change';

/** Reloads the Corefile from Kubernetes after confirmation, and announces remote changes. */
@Component({
  selector: 'app-reload-button',
  imports: [NgIcon, HlmAlertDialogImports, HlmButtonImports, HlmTooltipImports],
  providers: [
    provideIcons({ lucideDownload, lucidePencil, lucideRefreshCw, lucideRotateCcw, lucideX }),
  ],
  templateUrl: './reload-button.html',
  styleUrl: './reload-button.css',
  host: { class: 'inline-flex' },
})
export class ReloadButton {
  protected readonly corefile = inject(CorefileService);
  private readonly reloadDialog = viewChild.required('reloadDialog', { read: HlmAlertDialog });

  constructor() {
    // Announce changes saved elsewhere; the action opens the same confirmation as Reload.
    effect(() => {
      const remote = this.corefile.remoteChange();
      // toast() reads and writes the toaster's signals; tracking them would re-run this effect forever.
      untracked(() => {
        if (!remote) {
          toast.dismiss(REMOTE_CHANGE_TOAST);
          return;
        }
        toast('The Corefile was saved in Kubernetes', {
          id: REMOTE_CHANGE_TOAST,
          description: 'Your local changes are kept until you reload or choose to keep them.',
          duration: Number.POSITIVE_INFINITY,
          closeButton: true,
          action: { label: 'Reload', onClick: () => this.reloadDialog().open() },
        });
      });
    });
  }

  /**
   * Reload is only shown when it can change something: local changes, a change in Kubernetes,
   * a failed load, or a disconnected live stream (state may be stale). A successful save needs no
   * reload: the API confirms the saved Corefile, so the client already has the latest version.
   * While loading or saving it stays visible (disabled) so the header does not jump mid-action.
   */
  protected readonly showReload = computed(() => {
    const corefile = this.corefile;
    return (
      corefile.loading() ||
      corefile.saving() ||
      !corefile.loaded() ||
      !!corefile.error() ||
      !corefile.syncConnected() ||
      this.hasChanges() ||
      !!corefile.remoteChange()
    );
  });

  protected readonly reloadLabel = computed(() =>
    this.corefile.remoteChange()
      ? 'The Corefile was changed in Kubernetes: reload or keep your changes'
      : 'Reload from Kubernetes',
  );

  /** Whether reloading would throw away draft changes or unapplied plugin edits. */
  protected readonly hasChanges = computed(() => this.corefile.dirty() || this.corefile.pending());

  protected discard(): void {
    // Unmount editors so unapplied local drafts are discarded only after confirmation.
    this.corefile.loaded.set(false);
    void this.corefile.load(true);
  }
}
