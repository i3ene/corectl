import { provideHttpClient } from '@angular/common/http';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { notify as toast } from '@corectl/app/utils/notify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MetricsService } from '@corectl/app/services/metrics.service';
import { MetricsStatus } from './metrics-status';

const sample = { sampledAt: '2026-12-14T12:00:00Z', pods: [], failedPods: 0 };

describe('metrics status warnings', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), { provide: PLATFORM_ID, useValue: 'browser' }],
    });
    vi.spyOn(toast, 'warning').mockReturnValue('metrics-refresh-warning');
    vi.spyOn(toast, 'dismiss').mockReturnValue('metrics-refresh-warning');
  });

  afterEach(() => vi.restoreAllMocks());

  it('shows an amber stale-data warning, and a single toast until the error changes', async () => {
    const metrics = TestBed.inject(MetricsService);
    metrics.latest.set(sample);
    metrics.error.set('Failed to fetch');
    const fixture = TestBed.createComponent(MetricsStatus);
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    const warning = host.querySelector('[role="status"]')!;
    expect(warning.classList.contains('bg-warning')).toBe(true);
    expect(warning.textContent).toContain('Charts show the last available data');
    expect(warning.textContent).toContain('Details: Failed to fetch');
    expect(warning.querySelector('ng-icon')).not.toBeNull();
    expect(host.classList.contains('block')).toBe(true);
    expect(toast.warning).toHaveBeenCalledWith(
      'DNS metrics could not be refreshed',
      expect.objectContaining({
        id: 'metrics-refresh-warning',
        description: expect.stringContaining('Charts show the last available data'),
        details: 'Failed to fetch',
        closeButton: true,
      }),
    );

    metrics.latest.set({ ...sample, sampledAt: '2026-12-14T12:00:10Z' });
    metrics.error.set('Failed to fetch');
    await fixture.whenStable();
    expect(toast.warning).toHaveBeenCalledTimes(1);

    metrics.error.set('Connection timed out');
    await fixture.whenStable();
    expect(toast.warning).toHaveBeenCalledTimes(2);
    metrics.error.set('');
    await fixture.whenStable();
    expect(toast.dismiss).toHaveBeenCalledWith('metrics-refresh-warning');
    expect(host.querySelector('[role="status"]')).toBeNull();
    expect(host.classList.contains('hidden')).toBe(true);

    metrics.error.set('Failed to fetch');
    await fixture.whenStable();
    expect(toast.warning).toHaveBeenCalledTimes(3);
  });

  it('explains an initial failure without claiming cached data is displayed', async () => {
    const metrics = TestBed.inject(MetricsService);
    metrics.error.set('Failed to fetch');
    const fixture = TestBed.createComponent(MetricsStatus);
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain('DNS metrics are unavailable');
    expect(host.textContent).toContain('We will keep trying automatically');
    expect(host.textContent).not.toContain('last available data');
    expect(toast.warning).toHaveBeenCalledWith('DNS metrics are unavailable', expect.any(Object));
  });
});
