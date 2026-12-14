import { Component, computed, effect, inject, untracked, viewChild } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideChartArea,
  lucideDownload,
  lucideLoaderCircle,
  lucideMoon,
  lucidePencil,
  lucideRefreshCw,
  lucideRotateCcw,
  lucideSave,
  lucideSun,
  lucideX,
} from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmAlertDialog, HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmToasterImports } from '@spartan-ng/helm/sonner';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { diffHunks, diffLines } from '../shared/coredns/diff';
import { CorefileService } from './corefile/corefile.service';
import { ThemeService } from './theme.service';

const REMOTE_CHANGE_TOAST = 'remote-change';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    NgIcon,
    HlmAlertDialogImports,
    HlmButtonImports,
    HlmToasterImports,
    HlmTooltipImports,
  ],
  providers: [
    provideIcons({
      lucideChartArea,
      lucideDownload,
      lucideLoaderCircle,
      lucideMoon,
      lucidePencil,
      lucideRefreshCw,
      lucideRotateCcw,
      lucideSave,
      lucideSun,
      lucideX,
    }),
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
})
export class App {
  protected readonly corefile = inject(CorefileService);
  protected readonly theme = inject(ThemeService);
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

  protected readonly saveDisabled = computed(
    () =>
      !this.corefile.loaded() ||
      !this.corefile.dirty() ||
      this.corefile.pending() ||
      this.corefile.saving() ||
      this.corefile.loading() ||
      this.corefile.remoteChange() !== null,
  );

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

  /** Whether reloading would throw away draft changes or unapplied plugin edits. */
  protected readonly hasChanges = computed(() => this.corefile.dirty() || this.corefile.pending());

  /** Changes since the last load or save, shown before saving; only computed while open. */
  protected readonly saveDiff = computed(() => {
    const lines = diffLines(this.corefile.saved(), this.corefile.source());
    return {
      hunks: diffHunks(lines),
      added: lines.filter((line) => line.type === 'add').length,
      removed: lines.filter((line) => line.type === 'remove').length,
    };
  });

  protected beforeUnload(event: BeforeUnloadEvent): void {
    if (this.corefile.dirty() || this.corefile.pending()) event.preventDefault();
  }

  protected async save(): Promise<void> {
    if (!(await this.corefile.save())) return;
    toast.success('Saved to Kubernetes', {
      description: 'CoreDNS applies the new Corefile on its next reload.',
      closeButton: true,
    });
  }

  protected discard(): void {
    // Unmount editors so unapplied local drafts are discarded only after confirmation.
    this.corefile.loaded.set(false);
    void this.corefile.load(true);
  }
}
