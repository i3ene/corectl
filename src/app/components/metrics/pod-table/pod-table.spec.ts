import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { ConfigurationStatus } from '@corectl/app/utils/metrics-series';
import { PodTable } from './pod-table';

describe('pod table', () => {
  function badge(state: ConfigurationStatus['state'], label: string): HTMLElement {
    const fixture = TestBed.createComponent(PodTable);
    fixture.componentRef.setInput('pods', []);
    fixture.componentRef.setInput('configuration', { state, label, changedAt: null, counts: {} });
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('[hlmBadge]')!;
  }

  it('shows a spinner in the badge only while the Corefile is being applied', () => {
    const applying = badge('applying', 'Applying');
    expect(applying.querySelector('hlm-spinner')).not.toBeNull();
    expect(applying.getAttribute('aria-busy')).toBe('true');
    expect(applying.textContent?.trim()).toBe('Applying');

    expect(badge('applied', 'Applied').querySelector('hlm-spinner')).toBeNull();
  });
});
