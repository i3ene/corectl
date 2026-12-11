import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowLeft } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { directiveHeader } from '../../shared/coredns/document';
import { CorefileService } from '../corefile/corefile.service';
import { PluginEditor } from '../plugin-editor/plugin-editor';

function routeIndex(value: string | null): number | undefined {
  return value !== null && /^(0|[1-9]\d*)$/.test(value) ? Number(value) : undefined;
}

/** A single plugin of a server block or snippet on its own page. */
@Component({
  selector: 'app-plugin-page',
  imports: [RouterLink, NgIcon, HlmButtonImports, HlmTooltipImports, PluginEditor],
  providers: [provideIcons({ lucideArrowLeft })],
  template: `
    <div class="space-y-6">
      <a
        hlmBtn
        variant="ghost"
        size="icon"
        [routerLink]="parentLink()"
        [attr.aria-label]="backLabel()"
        [hlmTooltip]="backLabel()"
        position="right"
      >
        <ng-icon name="lucideArrowLeft" />
      </a>
      @if (corefile.loading()) {
        <p role="status">Loading Corefile...</p>
      }
      @if (corefile.loaded()) {
        @if (plugin(); as node) {
          <div>
            <p class="mb-2 text-sm text-muted-foreground">
              {{ isSnippet ? 'Snippet' : 'Server block' }}
              <span class="font-mono">{{ header(corefile.source(), block()!) }}</span>
              &middot; plugin {{ pluginIndex()! + 1 }} of {{ block()!.children.length }}
            </p>
            <h1 class="font-mono text-3xl font-semibold">{{ node.name }}</h1>
          </div>
          <app-plugin-editor
            [node]="node"
            [index]="pluginIndex()!"
            [single]="true"
            [expanded]="true"
            (removed)="removed()"
          />
        } @else {
          <h1 class="text-2xl font-semibold">Plugin not found</h1>
          <p role="alert">This plugin does not exist in the loaded Corefile.</p>
        }
      }
    </div>
  `,
})
export class PluginPage {
  protected readonly corefile = inject(CorefileService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  protected readonly isSnippet = this.route.snapshot.data['kind'] === 'snippets';
  protected readonly header = directiveHeader;
  private readonly blockIndex = computed(() => routeIndex(this.params().get('index')));
  protected readonly pluginIndex = computed(() => routeIndex(this.params().get('plugin')));
  protected readonly block = computed(() => {
    const index = this.blockIndex();
    const document = this.corefile.document();
    return index === undefined
      ? undefined
      : document[this.isSnippet ? 'snippets' : 'serverBlocks'][index];
  });
  protected readonly plugin = computed(() => {
    const index = this.pluginIndex();
    return index === undefined ? undefined : this.block()?.children[index];
  });
  protected readonly parentLink = computed(() => [
    '/corefile',
    this.isSnippet ? 'snippets' : 'blocks',
    this.blockIndex() ?? '',
  ]);
  protected readonly backLabel = computed(() =>
    this.isSnippet ? 'Back to snippet' : 'Back to server block',
  );

  constructor() {
    void this.corefile.load();
  }

  protected removed(): void {
    void this.router.navigate(this.parentLink());
  }
}
