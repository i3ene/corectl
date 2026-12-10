import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CorefileResponse, parseCorefile } from '../../shared/coredns/document';

@Service()
export class CorefileService {
  private readonly http = inject(HttpClient);
  private readonly savedSource = signal('');
  private resourceVersion = '';
  private readonly pendingEditors = signal(new Set<symbol>());
  readonly source = signal('');
  readonly loaded = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly document = computed(() => parseCorefile(this.source()));
  readonly dirty = computed(() => this.source() !== this.savedSource());
  readonly pending = computed(() => this.pendingEditors().size > 0);

  async load(force = false): Promise<void> {
    if (this.loading() || (this.loaded() && !force)) return;
    this.loading.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const response = await firstValueFrom(this.http.get<CorefileResponse>('/api/corefile'));
      parseCorefile(response.source);
      this.accept(response);
    } catch (error: unknown) {
      this.error.set(this.errorMessage(error, 'Unable to load the Corefile.'));
    } finally {
      this.loading.set(false);
    }
  }

  update(source: string): void {
    parseCorefile(source);
    this.source.set(source);
    this.message.set('');
  }

  markPending(editor: symbol, pending: boolean): void {
    this.pendingEditors.update((current) => {
      const next = new Set(current);
      if (pending) next.add(editor);
      else next.delete(editor);
      return next;
    });
  }

  async save(): Promise<void> {
    if (!this.loaded() || !this.dirty() || this.pending() || this.saving() || this.loading())
      return;
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    const source = this.source();
    try {
      const response = await firstValueFrom(
        this.http.put<CorefileResponse>('/api/corefile', {
          source,
          resourceVersion: this.resourceVersion,
        }),
      );
      if (!response.resourceVersion || response.source !== source) {
        throw new Error(
          'The API did not confirm the saved Corefile and resourceVersion. Reload to verify its state.',
        );
      }
      this.resourceVersion = response.resourceVersion;
      this.savedSource.set(source);
      this.message.set(
        'Saved to Kubernetes. CoreDNS must reload the configuration to activate it.',
      );
    } catch (error: unknown) {
      this.error.set(this.errorMessage(error, 'Unable to save the Corefile.'));
    } finally {
      this.saving.set(false);
    }
  }

  private accept(response: CorefileResponse): void {
    if (!response.resourceVersion)
      throw new Error('The API did not return a ConfigMap resourceVersion.');
    this.resourceVersion = response.resourceVersion;
    this.source.set(response.source);
    this.savedSource.set(response.source);
    this.loaded.set(true);
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const body: unknown = error.error;
      if (
        body &&
        typeof body === 'object' &&
        'message' in body &&
        typeof body.message === 'string'
      ) {
        return body.message;
      }
      return `${fallback} HTTP ${error.status || 'connection error'}.`;
    }
    return error instanceof Error ? error.message : fallback;
  }
}
