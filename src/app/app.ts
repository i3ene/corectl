import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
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
import { HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { diffHunks, diffLines } from '../shared/coredns/diff';
import { CorefileService } from './corefile/corefile.service';
import { ThemeService } from './theme.service';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    NgIcon,
    HlmAlertDialogImports,
    HlmButtonImports,
    HlmTooltipImports,
  ],
  providers: [
    provideIcons({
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

  protected readonly saveDisabled = computed(
    () =>
      !this.corefile.loaded() ||
      !this.corefile.dirty() ||
      this.corefile.pending() ||
      this.corefile.saving() ||
      this.corefile.loading(),
  );

  protected readonly saveLabel = computed(() => {
    if (this.corefile.saving()) return 'Saving to Kubernetes...';
    if (this.corefile.loading() || !this.corefile.loaded()) return 'Save to Kubernetes';
    if (this.corefile.pending()) return 'Apply or reset plugin edits before saving';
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

  protected discard(): void {
    // Unmount editors so unapplied local drafts are discarded only after confirmation.
    this.corefile.loaded.set(false);
    void this.corefile.load(true);
  }
}
