import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PageMotionService } from './page-motion.service';

describe('PageMotionService', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('restores a saved opt-out and persists changes to it', () => {
    localStorage.setItem('corectl-page-motion', 'off');
    const motion = TestBed.inject(PageMotionService);
    expect(motion.allowsTransition()).toBe(false);

    motion.toggle();

    expect(motion.allowsTransition()).toBe(true);
    expect(localStorage.getItem('corectl-page-motion')).toBe('on');
  });

  it('skips transitions under reduced motion without changing the saved preference', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const motion = TestBed.inject(PageMotionService);

    expect(motion.enabled()).toBe(true);
    expect(motion.allowsTransition()).toBe(false);
    expect(localStorage.getItem('corectl-page-motion')).toBeNull();
  });
});
