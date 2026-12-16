import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { SaveButton } from './save-button';

describe('SaveButton', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SaveButton],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
  });

  it('shows advisory preflight warnings with links to the affected plugin', async () => {
    const service = TestBed.inject(CorefileService);
    const load = service.load();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/corefile')
      .flush({ source: '. {\n  errors\n}\n', resourceVersion: '1' });
    await load;
    service.update('. {\n  errors\n  import absent\n}\n');

    const fixture = TestBed.createComponent(SaveButton);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const saveButton = element.querySelector<HTMLButtonElement>('#save')!;
    expect(service.dirty()).toBe(true);
    expect(saveButton.disabled).toBe(false);
    saveButton.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(document.body.textContent).toContain('Save to Kubernetes?');
    const warning = document.querySelector<HTMLElement>('[aria-label="Preflight warnings"]')!;
    const link = warning.querySelector<HTMLAnchorElement>('a')!;
    expect(warning.textContent).toContain('Review 1 preflight warning');
    expect(link.textContent).toContain('No local snippet named (absent)');
    expect(link.getAttribute('href')).toBe('/corefile/blocks/0/plugins/1');
    expect(document.querySelector('#confirm-save')).not.toBeNull();
    fixture.destroy();
  });
});
