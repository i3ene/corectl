import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { isPlatformBrowser } from '@angular/common';
import { computed, DestroyRef, inject, PLATFORM_ID, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CorefileResponse, parseCorefile } from '@corectl/shared/coredns/document';
import { mergeCorefileChanges } from '@corectl/shared/coredns/merge';

/** A Corefile revision pushed by the server when the ConfigMap changes in Kubernetes. */
export interface CorefileSnapshot {
  source: string;
  resourceVersion: string;
}

@Service()
export class CorefileService {
  private readonly http = inject(HttpClient);
  private readonly savedSource = signal('');
  private resourceVersion = '';
  private readonly pendingEditors = signal(new Set<symbol>());
  readonly source = signal('');
  /** Corefile as last loaded from or saved to Kubernetes. */
  readonly saved = this.savedSource.asReadonly();
  readonly loaded = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly document = computed(() => parseCorefile(this.source()));
  readonly dirty = computed(() => this.source() !== this.savedSource());
  readonly pending = computed(() => this.pendingEditors().size > 0);
  /** Newer Corefile from Kubernetes that was not applied because local changes exist. */
  readonly remoteChange = signal<CorefileSnapshot | null>(null);
  /** Whether the live update stream from the server is connected. */
  readonly syncConnected = signal(false);
  /** Successful Corefile saves in this client session, for metrics timeline annotations. */
  readonly saveEvents = signal<number[]>([]);
  private deferredRemote: CorefileSnapshot | null = null;

  constructor() {
    if (isPlatformBrowser(inject(PLATFORM_ID)) && typeof EventSource !== 'undefined') {
      const events = new EventSource('/api/corefile/events');
      events.onopen = () => this.syncConnected.set(true);
      events.onerror = () => this.syncConnected.set(false);
      events.addEventListener('corefile', (event) => {
        try {
          this.receiveRemote(JSON.parse((event as MessageEvent<string>).data));
        } catch (error: unknown) {
          console.error('Ignoring invalid Corefile update', error);
        }
      });
      inject(DestroyRef).onDestroy(() => events.close());
    }
  }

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

  /** Writes the draft to Kubernetes; resolves `true` once the API confirmed the save. */
  async save(): Promise<boolean> {
    if (!this.loaded() || !this.dirty() || this.pending() || this.saving() || this.loading())
      return false;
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
      this.remoteChange.set(null);
      this.saveEvents.update((events) => [...events, Date.now()]);
      return true;
    } catch (error: unknown) {
      if (error instanceof HttpErrorResponse && error.status === 409) {
        await this.loadRemoteAfterConflict(error);
      } else {
        this.error.set(this.errorMessage(error, 'Unable to save the Corefile.'));
      }
      return false;
    } finally {
      this.saving.set(false);
      const deferred = this.deferredRemote;
      this.deferredRemote = null;
      if (deferred) this.receiveRemote(deferred);
    }
  }

  /**
   * Handles a revision announced by the server. Clean clients adopt it directly;
   * clients with local changes get `remoteChange` set so the user can decide.
   */
  receiveRemote(snapshot: CorefileSnapshot): void {
    if (typeof snapshot?.source !== 'string' || !snapshot.resourceVersion) return;
    if (!this.loaded() || this.loading()) return;
    if (this.saving()) {
      this.deferredRemote = snapshot;
      return;
    }
    if (snapshot.resourceVersion === this.resourceVersion) {
      this.remoteChange.set(null);
      return;
    }
    if (!this.dirty() && !this.pending()) {
      parseCorefile(snapshot.source);
      this.accept(snapshot);
      this.error.set('');
      this.message.set('The Corefile was updated in Kubernetes and has been reloaded.');
      return;
    }
    this.remoteChange.set(snapshot);
  }

  /**
   * Keeps local changes and rebases them on the remote revision, so the next
   * save overwrites the change made in Kubernetes instead of failing with a conflict.
   */
  keepLocalChanges(): void {
    const remote = this.remoteChange();
    if (!remote) return;
    this.resourceVersion = remote.resourceVersion;
    this.savedSource.set(remote.source);
    this.remoteChange.set(null);
    this.error.set('');
  }

  /** Rebases both drafts on the remote revision, resolving only overlapping edits by choice. */
  mergeRemoteChanges(choices: readonly ('local' | 'remote')[] = []): boolean {
    const remote = this.remoteChange();
    if (!remote || this.pending() || this.saving() || this.loading()) return false;
    const merge = mergeCorefileChanges(this.savedSource(), this.source(), remote.source, choices);
    if (merge.merged === undefined) return false;
    try {
      parseCorefile(merge.merged);
    } catch (error: unknown) {
      this.error.set(
        `The selected changes do not form a valid Corefile: ${this.errorMessage(error, 'Invalid syntax.')}`,
      );
      return false;
    }

    this.resourceVersion = remote.resourceVersion;
    this.savedSource.set(remote.source);
    this.source.set(merge.merged);
    this.remoteChange.set(null);
    this.error.set('');
    this.message.set(
      'Non-conflicting remote changes were merged into your draft. Review and save.',
    );
    return true;
  }

  private async loadRemoteAfterConflict(error: HttpErrorResponse): Promise<void> {
    try {
      const remote = await firstValueFrom(this.http.get<CorefileResponse>('/api/corefile'));
      if (!remote.resourceVersion) throw new Error('The API did not return a resourceVersion.');
      parseCorefile(remote.source);
      this.remoteChange.set({ source: remote.source, resourceVersion: remote.resourceVersion });
      this.error.set(
        'The Corefile changed in Kubernetes. Review the remote changes before saving.',
      );
    } catch (refreshError: unknown) {
      this.error.set(
        `${this.errorMessage(error, 'Unable to save the Corefile.')} The newer Corefile could not be loaded: ${this.errorMessage(refreshError, 'Unable to reload it.')}`,
      );
    }
  }

  private accept(response: CorefileResponse): void {
    if (!response.resourceVersion)
      throw new Error('The API did not return a ConfigMap resourceVersion.');
    this.resourceVersion = response.resourceVersion;
    this.source.set(response.source);
    this.savedSource.set(response.source);
    this.remoteChange.set(null);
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
