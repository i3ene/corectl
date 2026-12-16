import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NgIcon } from '@ng-icons/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { ReloadButton } from './reload-button';

const source = '. {\n  errors\n}\n';
const localSource = '. {\n  log\n}\n';

async function render(initialSource = source) {
  const corefile = TestBed.inject(CorefileService);
  const load = corefile.load();
  TestBed.inject(HttpTestingController)
    .expectOne('/api/corefile')
    .flush({ source: initialSource, resourceVersion: '1' });
  await load;
  corefile.syncConnected.set(true);

  const fixture = TestBed.createComponent(ReloadButton);
  return {
    corefile,
    fixture,
    action: () => {
      fixture.detectChanges();
      const element: HTMLElement = fixture.nativeElement;
      const button = element.querySelector<HTMLButtonElement>('#reload')!;
      return {
        disabled: button.disabled,
        label: button.getAttribute('aria-label'),
        icon: fixture.debugElement.query(By.directive(NgIcon)).injector.get(NgIcon).name(),
      };
    },
  };
}

describe('ReloadButton', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ReloadButton],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'server' },
      ],
    });
  });

  it('disables the action when synced but allows manual reload when live sync is offline', async () => {
    const { corefile, action } = await render();

    expect(action()).toMatchObject({ disabled: true, label: 'Corefile is in sync' });
    corefile.syncConnected.set(false);
    expect(action()).toEqual({
      disabled: false,
      label: 'Reload from Kubernetes',
      icon: 'lucideRefreshCw',
    });
  });

  it.each(['draft', 'pending'] as const)('shows revert for local %s edits', async (kind) => {
    const { corefile, action } = await render();
    const editor = Symbol();

    if (kind === 'draft') corefile.update(localSource);
    else corefile.markPending(editor, true);

    expect(action()).toEqual({
      disabled: false,
      label: 'Revert local changes',
      icon: 'lucideRotateCcw',
    });

    if (kind === 'draft') corefile.update(source);
    else corefile.markPending(editor, false);

    expect(action().disabled).toBe(true);
  });

  it('shows reload for a newer Kubernetes revision even when local edits exist', async () => {
    const { corefile, action } = await render();
    corefile.update(localSource);
    corefile.receiveRemote({ source: '. {\n  cache 30\n}\n', resourceVersion: '2' });

    expect(action()).toEqual({
      disabled: false,
      label: 'The Corefile was changed in Kubernetes: reload or keep your changes',
      icon: 'lucideRefreshCw',
    });

    corefile.keepLocalChanges();
    expect(action().icon).toBe('lucideRotateCcw');
  });

  it('merges separate remote edits into the draft from the reload dialog', async () => {
    const base = '. {\n  errors\n  cache 30\n}\n';
    const { corefile, fixture } = await render(base);
    const local = '. {\n  log\n  cache 30\n}\n';
    const remote = '. {\n  errors\n  cache 60\n}\n';
    corefile.update(local);
    corefile.receiveRemote({ source: remote, resourceVersion: '2' });
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLButtonElement>('#reload')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const merge = document.querySelector<HTMLButtonElement>('#merge-remote')!;
    expect(merge.disabled).toBe(false);
    merge.click();
    await fixture.whenStable();

    expect(corefile.remoteChange()).toBeNull();
    expect(corefile.source()).toBe('. {\n  log\n  cache 60\n}\n');
    expect(corefile.saved()).toBe(remote);
    expect(corefile.dirty()).toBe(true);
    fixture.destroy();
  });

  it('requires per-conflict choices before merging and keeps the selected local lines', async () => {
    const { corefile, fixture } = await render();
    corefile.update('. {\n  cache 60\n}\n');
    corefile.receiveRemote({ source: '. {\n  cache 120\n}\n', resourceVersion: '2' });
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLButtonElement>('#reload')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const merge = document.querySelector<HTMLButtonElement>('#merge-remote')!;
    expect(merge.disabled).toBe(true);
    document.querySelector<HTMLButtonElement>('button[aria-pressed="false"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(merge.disabled).toBe(false);
    merge.click();
    await fixture.whenStable();

    expect(corefile.remoteChange()).toBeNull();
    expect(corefile.source()).toBe('. {\n  cache 60\n}\n');
    expect(corefile.saved()).toBe('. {\n  cache 120\n}\n');
    fixture.destroy();
  });
});
