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

async function render() {
  const corefile = TestBed.inject(CorefileService);
  const load = corefile.load();
  TestBed.inject(HttpTestingController)
    .expectOne('/api/corefile')
    .flush({ source, resourceVersion: '1' });
  await load;
  corefile.syncConnected.set(true);

  const fixture = TestBed.createComponent(ReloadButton);
  return {
    corefile,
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
});
