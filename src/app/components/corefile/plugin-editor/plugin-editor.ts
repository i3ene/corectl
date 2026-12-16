import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
} from '@angular/core';
import { CdkDragHandle } from '@angular/cdk/drag-drop';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowDown,
  lucideArrowUp,
  lucideBraces,
  lucideCheck,
  lucideChevronRight,
  lucideExternalLink,
  lucideGripVertical,
  lucideTrash2,
  lucideTriangleAlert,
  lucideUndo2,
  lucideX,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmCollapsibleImports } from '@spartan-ng/helm/collapsible';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { externalPlugins, pluginDefinition } from '@corectl/plugins';
import { PluginEditorValue } from '@corectl/plugins/plugin-definition';
import { parseTyped, serializeTyped, TypedState } from '@corectl/plugins/typed';
import {
  CorefileDirective,
  formatPluginDeclaration,
  parseDirectives,
  removeDirective,
  replaceDirective,
} from '@corectl/shared/coredns/document';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { splitDeclaration } from '@corectl/app/utils/plugin-declaration';
import { FormValue, SchemaForm } from '@corectl/app/components/corefile/schema-form/schema-form';
import { ImportSuggestions } from '@corectl/app/components/corefile/import-suggestions/import-suggestions';

type Mode = 'form' | 'raw';

@Component({
  selector: 'app-plugin-editor',
  imports: [
    NgComponentOutlet,
    NgTemplateOutlet,
    CdkDragHandle,
    NgIcon,
    HlmBadgeImports,
    HlmButtonImports,
    HlmTooltipImports,
    HlmCardImports,
    HlmCollapsibleImports,
    HlmInputImports,
    HlmLabelImports,
    HlmTabsImports,
    HlmTextareaImports,
    SchemaForm,
    ImportSuggestions,
  ],
  providers: [
    provideIcons({
      lucideArrowDown,
      lucideArrowUp,
      lucideBraces,
      lucideCheck,
      lucideChevronRight,
      lucideExternalLink,
      lucideGripVertical,
      lucideTrash2,
      lucideTriangleAlert,
      lucideUndo2,
      lucideX,
    }),
  ],
  templateUrl: './plugin-editor.html',
  styleUrl: './plugin-editor.css',
  host: { class: 'block' },
})
export class PluginEditor {
  readonly node = input.required<CorefileDirective>();
  readonly index = input.required<number>();
  readonly first = input(false);
  readonly last = input(false);
  /** Shown alone on its own page: always expanded, without reorder controls. */
  readonly single = input(false);
  readonly moved = output<-1 | 1>();
  readonly removed = output<void>();
  readonly expanded = model(false);
  protected readonly corefile = inject(CorefileService);
  protected readonly definition = computed(() => pluginDefinition(this.node().name));
  protected readonly external = computed(() => externalPlugins.includes(this.definition()));
  protected readonly registered = computed(() => this.definition().docs !== undefined);
  private readonly editorId = Symbol('plugin-editor');
  private readonly original = computed(() => this.node().declaration);
  /** Arguments shown next to the name while the card is collapsed. */
  protected readonly summary = computed(() => splitDeclaration(this.original()).arguments);
  protected readonly snippetNames = computed(() =>
    this.corefile.document().snippets.map((snippet) => snippet.name.slice(1, -1)),
  );
  protected readonly snippetSuggestions = computed(() => {
    const suggestions: Record<string, string[]> = {};
    if (this.node().name === 'import') suggestions['pattern'] = this.snippetNames();
    return suggestions;
  });

  private readonly typed = computed<TypedState | undefined>(() => {
    const definition = this.definition();
    if (!definition.plugin || !definition.schema || definition.editor) return undefined;
    try {
      return parseTyped(definition, this.original());
    } catch {
      return undefined;
    }
  });
  protected readonly hasForm = computed(() => this.typed() !== undefined);
  protected readonly mode = linkedSignal<Mode>(() => (this.typed()?.lossless ? 'form' : 'raw'));
  protected readonly formConfig = linkedSignal(() => this.typed()?.config as FormValue);
  protected readonly formReason = linkedSignal(() => this.typed()?.reason ?? '');
  protected readonly raw = linkedSignal(() => splitDeclaration(this.original()));

  protected readonly changed = computed(() => {
    if (this.mode() === 'form') {
      return JSON.stringify(this.formConfig()) !== JSON.stringify(this.typed()?.config);
    }
    return JSON.stringify(this.raw()) !== JSON.stringify(splitDeclaration(this.original()));
  });
  protected readonly error = signal('');
  /** Moving re-renders cards by position, which would discard unapplied edits. */
  protected readonly moveDisabled = computed(
    () => this.corefile.pending() || this.corefile.saving() || this.corefile.loading(),
  );

  /** Declaration produced by the active editor; throws when the raw input is invalid. */
  private declaration(): string {
    if (this.mode() === 'form') return serializeTyped(this.definition(), this.formConfig());
    const value = this.raw();
    return (
      `${this.node().name}${value.arguments ? ' ' + value.arguments : ''}` +
      (value.body === null ? '' : ` {\n${value.body}\n}`)
    );
  }

  protected readonly preview = computed(() => {
    try {
      return this.changed()
        ? formatPluginDeclaration(this.corefile.source(), this.declaration())
        : this.original();
    } catch {
      return '';
    }
  });

  protected readonly updateRaw = (value: PluginEditorValue): void => {
    this.raw.set(value);
    this.error.set('');
  };
  protected readonly customInputs = computed(() => ({
    value: this.raw(),
    update: this.updateRaw,
  }));

  constructor() {
    effect(() => this.corefile.markPending(this.editorId, this.changed()));
    inject(DestroyRef).onDestroy(() => this.corefile.markPending(this.editorId, false));
  }

  protected switchMode(next: string): void {
    if ((next !== 'form' && next !== 'raw') || next === this.mode()) return;
    try {
      // Without edits, keep the original text; re-serializing may reorder or reformat options.
      if (!this.changed()) {
        this.reset();
        this.mode.set(next);
        return;
      }
      const declaration = this.declaration();
      if (next === 'raw') {
        this.raw.set(splitDeclaration(declaration));
      } else {
        const state = parseTyped(this.definition(), declaration);
        this.formConfig.set(state.config as FormValue);
        this.formReason.set(state.reason ?? '');
      }
      this.error.set('');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Invalid declaration.';
      this.error.set(`${message} The form shows the last valid values.`);
    }
    this.mode.set(next);
  }

  protected formChanged(value: FormValue): void {
    this.formConfig.set(value);
    this.error.set('');
  }

  protected argumentsChanged(value: string): void {
    this.updateRaw({ ...this.raw(), arguments: value });
  }

  protected bodyChanged(value: string | null): void {
    this.updateRaw({ ...this.raw(), body: value });
  }

  protected apply(): void {
    try {
      const declaration = this.declaration();
      const parsed = parseDirectives(declaration);
      if (parsed.length !== 1 || parsed[0].name !== this.node().name) {
        throw new Error('Arguments must belong to this plugin declaration.');
      }
      this.corefile.update(replaceDirective(this.corefile.source(), this.node(), declaration));
      this.error.set('');
    } catch (error: unknown) {
      this.error.set(error instanceof Error ? error.message : 'Invalid plugin declaration.');
    }
  }

  protected reset(): void {
    const typed = this.typed();
    this.formConfig.set(typed?.config as FormValue);
    this.formReason.set(typed?.reason ?? '');
    this.raw.set(splitDeclaration(this.original()));
    this.error.set('');
  }

  protected remove(): void {
    const node = this.node();
    this.corefile.update(removeDirective(this.corefile.source(), node));
    this.removed.emit();
  }
}
