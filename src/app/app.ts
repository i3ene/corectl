import { Component, computed, inject, signal } from '@angular/core';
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
} from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { CorefileService } from './corefile/corefile.service';
import { ThemeService } from './theme.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, NgIcon, HlmButtonImports, HlmTooltipImports],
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
    }),
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
})
export class App {
  protected readonly corefile = inject(CorefileService);
  protected readonly theme = inject(ThemeService);
  protected readonly confirmReload = signal(false);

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

  protected beforeUnload(event: BeforeUnloadEvent): void {
    if (this.corefile.dirty() || this.corefile.pending()) event.preventDefault();
  }

  protected reload(): void {
    if (this.corefile.dirty() || this.corefile.pending()) this.confirmReload.set(true);
    else void this.corefile.load(true);
  }

  protected discard(): void {
    this.confirmReload.set(false);
    // Unmount editors so unapplied local drafts are discarded only after confirmation.
    this.corefile.loaded.set(false);
    void this.corefile.load(true);
  }
}
