import { TestBed } from '@angular/core/testing';
import { VIEW_MODE_STORAGE_KEY, ViewModeService } from './view-mode.service';

describe('ViewModeService', () => {
  beforeEach(() => localStorage.clear());

  it('restores valid stored modes per list and persists changes', () => {
    localStorage.setItem(
      VIEW_MODE_STORAGE_KEY,
      JSON.stringify({ blocks: 'grid', plugins: 'table' }),
    );
    const views = TestBed.inject(ViewModeService);
    expect(views.blocks()).toBe('table');
    expect(views.plugins()).toBe('table');

    views.set('blocks', 'cards');
    expect(views.blocks()).toBe('cards');
    expect(JSON.parse(localStorage.getItem(VIEW_MODE_STORAGE_KEY)!)).toEqual({
      blocks: 'cards',
      plugins: 'table',
    });
  });
});
