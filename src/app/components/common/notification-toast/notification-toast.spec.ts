import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { toastState } from '@spartan-ng/brain/sonner';
import { HlmToaster } from '@spartan-ng/helm/sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notify } from '@corectl/app/utils/notify';

describe('notification toasts', () => {
  beforeEach(() => {
    toastState.reset();
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    TestBed.configureTestingModule({
      providers: [{ provide: PLATFORM_ID, useValue: 'browser' }],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    toastState.reset();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function render(show: () => void) {
    const fixture = TestBed.createComponent(HlmToaster);
    await fixture.whenStable();
    fixture.detectChanges();
    show();
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    return { fixture, host };
  }

  it('uses one countdown for the bar and dismissal, pausing on hover', async () => {
    const { fixture, host } = await render(() =>
      notify.warning('Stale data', {
        duration: 1000,
        description: 'Charts show the last available data.',
        details: 'Failed to fetch',
      }),
    );
    const notice = host.querySelector('app-notification-toast')!;
    const bar = host.querySelector<HTMLElement>('.countdown-fill')!;
    expect(bar.style.transform).toBe('scaleX(1)');
    expect(notice.getAttribute('data-severity')).toBe('warning');
    expect([...notice.querySelectorAll('p')].map((line) => line.textContent?.trim())).toEqual([
      'Stale data',
      'Charts show the last available data.',
      'Details: Failed to fetch',
    ]);

    vi.advanceTimersByTime(250);
    fixture.detectChanges();
    expect(bar.style.transform).toBe('scaleX(0.75)');
    notice.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(2000);
    fixture.detectChanges();
    expect(bar.style.transform).toBe('scaleX(0.75)');
    expect(toastState.toasts()).toHaveLength(1);

    notice.dispatchEvent(new MouseEvent('mouseleave'));
    vi.advanceTimersByTime(700);
    expect(toastState.toasts()).toHaveLength(1);
    vi.advanceTimersByTime(50);
    fixture.detectChanges();
    expect(toastState.toasts()).toHaveLength(0);
    expect(host.querySelector('app-notification-toast')).toBeNull();
  });

  it('pauses for keyboard focus on the outer toast and while the tab is hidden', async () => {
    const { fixture, host } = await render(() =>
      notify.error('Request failed', { duration: 1000 }),
    );
    const outer = host.querySelector<HTMLElement>('[data-sonner-toast]')!;
    expect(outer.getAttribute('aria-live')).toBe('assertive');
    outer.focus();
    vi.advanceTimersByTime(2000);
    expect(toastState.toasts()).toHaveLength(1);
    outer.blur();

    const hidden = vi.spyOn(document, 'hidden', 'get');
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(2000);
    expect(toastState.toasts()).toHaveLength(1);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(toastState.toasts()).toHaveLength(0);
  });

  it('keeps persistent notices until their action or close button is used', async () => {
    const action = vi.fn();
    const { host, fixture } = await render(() =>
      notify.info('Remote change', {
        duration: Infinity,
        action: { label: 'Reload', onClick: action },
      }),
    );
    expect(host.querySelector('.countdown')).toBeNull();
    vi.advanceTimersByTime(60_000);
    expect(toastState.toasts()).toHaveLength(1);
    host.querySelector<HTMLButtonElement>('button:not([aria-label])')!.click();
    expect(action).toHaveBeenCalledOnce();
    expect(toastState.toasts()).toHaveLength(0);

    notify.info('Another remote change', { duration: Infinity });
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('[aria-label="Close notification"]')!.click();
    expect(toastState.toasts()).toHaveLength(0);
  });

  it('resets a replaced notice without duplicates or an older timer dismissing it', async () => {
    const { fixture, host } = await render(() =>
      notify.warning('First warning', { id: 'refresh', duration: 1000 }),
    );
    vi.advanceTimersByTime(750);
    notify.warning('Updated warning', { id: 'refresh', duration: 2000 });
    fixture.detectChanges();
    expect(toastState.toasts()).toHaveLength(1);
    expect(host.textContent).toContain('Updated warning');
    expect(host.querySelector<HTMLElement>('.countdown-fill')!.style.transform).toBe('scaleX(1)');
    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(toastState.toasts()).toHaveLength(1);
    expect(host.querySelector<HTMLElement>('.countdown-fill')!.style.transform).toBe('scaleX(0.5)');
    vi.advanceTimersByTime(1000);
    expect(toastState.toasts()).toHaveLength(0);
  });

  it('cancels timers when notices are dismissed early', async () => {
    const { fixture } = await render(() => notify.success('Saved', { id: 'saved' }));
    const dismiss = vi.spyOn(notify, 'dismiss');
    notify.dismiss('saved');
    fixture.detectChanges();
    vi.advanceTimersByTime(10_000);
    expect(dismiss).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});
