import {
  afterNextRender,
  Component,
  computed,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucidePencil, lucidePlus, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import {
  blockAddresses,
  type CorefileDirective,
  directiveHeader,
  replaceBlockAddresses,
} from '@corectl/shared/coredns/document';
import { CorefileService } from '@corectl/app/services/corefile.service';

/** Title of a server block or snippet; server block addresses can be edited in place. */
@Component({
  selector: 'app-block-header',
  imports: [NgIcon, HlmButtonImports, HlmCardImports, HlmInputImports, HlmTooltipImports],
  providers: [provideIcons({ lucideCheck, lucidePencil, lucidePlus, lucideX })],
  templateUrl: './block-header.html',
  styleUrl: './block-header.css',
  host: { class: 'block' },
})
export class BlockHeader {
  readonly block = input.required<CorefileDirective>();
  readonly blockIndex = input.required<number>();
  readonly snippet = input(false);
  protected readonly corefile = inject(CorefileService);
  private readonly injector = inject(Injector);
  protected readonly header = directiveHeader;
  /** Address list being edited, or null while the editor is closed. */
  protected readonly addressDraft = linkedSignal<number, string[] | null>({
    source: this.blockIndex,
    computation: () => null,
  });
  protected readonly addressError = signal('');
  protected readonly editAddressesLabel = computed(() =>
    this.corefile.pending()
      ? 'Apply or reset plugin edits before editing addresses'
      : 'Edit addresses',
  );

  protected editAddresses(): void {
    this.addressDraft.set(blockAddresses(this.block()));
    this.addressError.set('');
    afterNextRender(() => document.getElementById('address-0')?.focus(), {
      injector: this.injector,
    });
  }

  protected setAddress(index: number, value: string): void {
    this.addressDraft.update(
      (draft) => draft?.map((address, i) => (i === index ? value : address)) ?? null,
    );
  }

  protected addAddress(): void {
    const index = this.addressDraft()?.length ?? 0;
    this.addressDraft.update((draft) => [...(draft ?? []), '']);
    afterNextRender(() => document.getElementById(`address-${index}`)?.focus(), {
      injector: this.injector,
    });
  }

  protected removeAddress(index: number): void {
    this.addressDraft.update((draft) => draft?.filter((_, i) => i !== index) ?? null);
  }

  protected cancelAddresses(): void {
    this.addressDraft.set(null);
    this.addressError.set('');
    afterNextRender(() => document.getElementById('edit-addresses')?.focus(), {
      injector: this.injector,
    });
  }

  protected applyAddresses(): void {
    const draft = this.addressDraft();
    if (!draft) return;
    try {
      this.corefile.update(replaceBlockAddresses(this.corefile.source(), this.blockIndex(), draft));
      this.cancelAddresses();
    } catch (error: unknown) {
      this.addressError.set(
        error instanceof Error ? error.message : 'Unable to apply the addresses.',
      );
    }
  }
}
