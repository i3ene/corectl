import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import { insertServerBlock, insertSnippet } from '@corectl/shared/coredns/document';
import { CorefileService } from '@corectl/app/services/corefile.service';

/** Adds a server block or a snippet and opens it. */
@Component({
  selector: 'app-add-block-form',
  imports: [NgIcon, HlmButtonImports, HlmInputImports, HlmTabsImports],
  providers: [provideIcons({ lucidePlus })],
  templateUrl: './add-block-form.html',
  styleUrl: './add-block-form.css',
  host: { class: 'block' },
})
export class AddBlockForm {
  protected readonly corefile = inject(CorefileService);
  private readonly router = inject(Router);
  protected readonly snippetError = signal('');
  protected readonly addError = signal('');

  protected createSnippet(input: HTMLInputElement): void {
    try {
      const { source, index } = insertSnippet(this.corefile.source(), input.value.trim());
      this.corefile.update(source);
      this.snippetError.set('');
      input.value = '';
      void this.router.navigate(['/corefile/snippets', index]);
    } catch (error: unknown) {
      this.snippetError.set(
        error instanceof Error ? error.message : 'Unable to create the snippet.',
      );
    }
  }

  protected addBlock(input: HTMLInputElement): void {
    try {
      const { source, index } = insertServerBlock(
        this.corefile.source(),
        input.value.split(/[\s,]+/),
      );
      this.corefile.update(source);
      this.addError.set('');
      input.value = '';
      void this.router.navigate(['/corefile/blocks', index]);
    } catch (error: unknown) {
      this.addError.set(error instanceof Error ? error.message : 'Unable to add the server block.');
    }
  }
}
