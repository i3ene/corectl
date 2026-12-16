import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideDownload,
  lucideCheck,
  lucidePencil,
  lucideRefreshCw,
  lucideRotateCcw,
  lucideX,
} from '@ng-icons/lucide';
import { notify as toast } from '@corectl/app/utils/notify';
import { HlmAlertDialog, HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { mergeCorefileChanges } from '@corectl/shared/coredns/merge';

const REMOTE_CHANGE_TOAST = 'remote-change';

/** Reloads the Corefile from Kubernetes after confirmation, and announces remote changes. */
@Component({
  selector: 'app-reload-button',
  imports: [NgIcon, HlmAlertDialogImports, HlmButtonImports, HlmTooltipImports],
  providers: [
    provideIcons({
      lucideCheck,
      lucideDownload,
      lucidePencil,
      lucideRefreshCw,
      lucideRotateCcw,
      lucideX,
    }),
  ],
  templateUrl: './reload-button.html',
  styleUrl: './reload-button.css',
  host: { class: 'inline-flex' },
})
export class ReloadButton {
  protected readonly corefile = inject(CorefileService);
  private readonly reloadDialog = viewChild.required('reloadDialog', { read: HlmAlertDialog });
  protected readonly mergeChoices = signal<('local' | 'remote' | null)[]>([]);
  protected readonly mergeReview = computed(() => {
    const remote = this.corefile.remoteChange();
    return remote
      ? mergeCorefileChanges(this.corefile.saved(), this.corefile.source(), remote.source)
      : null;
  });
  protected readonly mergeDisabled = computed(
    () =>
      this.corefile.pending() ||
      this.corefile.loading() ||
      this.corefile.saving() ||
      this.mergeReview()?.conflicts.some((_, index) => !this.mergeChoices()[index]) === true,
  );

  constructor() {
    effect(() => {
      this.corefile.remoteChange();
      this.corefile.source();
      this.mergeChoices.set([]);
    });
    // Announce changes saved elsewhere; the action opens the same confirmation as Reload.
    effect(() => {
      const remote = this.corefile.remoteChange();
      // toast() reads and writes the toaster's signals; tracking them would re-run this effect forever.
      untracked(() => {
        if (!remote) {
          toast.dismiss(REMOTE_CHANGE_TOAST);
          return;
        }
        toast.info('The Corefile was saved in Kubernetes', {
          id: REMOTE_CHANGE_TOAST,
          description: 'Your local changes are kept until you reload or choose to keep them.',
          duration: Number.POSITIVE_INFINITY,
          closeButton: true,
          action: { label: 'Reload', onClick: () => this.reloadDialog().open() },
        });
      });
    });
  }

  /** Whether reloading would throw away draft changes or unapplied plugin edits. */
  protected readonly hasChanges = computed(() => this.corefile.dirty() || this.corefile.pending());

  protected readonly reloadMode = computed(() => {
    if (this.corefile.remoteChange()) return 'reload';
    if (this.hasChanges()) return 'revert';
    if (!this.corefile.loaded() || !this.corefile.syncConnected()) return 'reload';
    return 'synced';
  });

  protected readonly reloadDisabled = computed(
    () => this.corefile.loading() || this.corefile.saving() || this.reloadMode() === 'synced',
  );

  protected readonly reloadLabel = computed(() => {
    if (this.corefile.loading()) return 'Loading the Corefile';
    if (this.corefile.remoteChange() && this.hasChanges())
      return 'The Corefile was changed in Kubernetes: reload or keep your changes';
    switch (this.reloadMode()) {
      case 'synced':
        return 'Corefile is in sync';
      case 'revert':
        return 'Revert local changes';
      case 'reload':
        return 'Reload from Kubernetes';
    }
  });

  protected discard(): void {
    // Unmount editors so unapplied local drafts are discarded only after confirmation.
    this.corefile.loaded.set(false);
    void this.corefile.load(true);
  }

  protected chooseMerge(index: number, version: 'local' | 'remote'): void {
    this.mergeChoices.update((choices) => {
      const next = [...choices];
      next[index] = version;
      return next;
    });
  }

  protected mergeAndClose(close: () => void): void {
    const choices = this.mergeChoices();
    if (this.mergeDisabled()) return;
    const selected = choices.filter((choice): choice is 'local' | 'remote' => choice !== null);
    if (selected.length !== (this.mergeReview()?.conflicts.length ?? 0)) return;
    if (this.corefile.mergeRemoteChanges(selected)) close();
  }
}
