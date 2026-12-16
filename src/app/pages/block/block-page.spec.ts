import { provideHttpClient } from '@angular/common/http';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '@corectl/app/app.routes';
import { CorefileService } from '@corectl/app/services/corefile.service';

const source =
  '(common) {\n cache 30\n}\n' +
  '(wrapper) {\n import "common"\n}\n' +
  '.:53 {\n import common\n}\n' +
  '.:54 {\n import /etc/coredns/*.override\n}\n';

describe('snippet usage links', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter(routes),
        { provide: PLATFORM_ID, useValue: 'server' },
      ],
    });
    const corefile = TestBed.inject(CorefileService);
    corefile.source.set(source);
    corefile.loaded.set(true);
  });

  it('links server blocks and snippets that import the selected snippet', async () => {
    const harness = await RouterTestingHarness.create('/corefile/snippets/0');
    const section = harness.routeNativeElement!.querySelector(
      'section[aria-labelledby="snippet-used-by"]',
    )!;
    expect(section.textContent).toContain('Used by');
    expect(
      [...section.querySelectorAll<HTMLAnchorElement>('a')].map((link) => [
        link.textContent?.trim(),
        link.getAttribute('href'),
      ]),
    ).toEqual([
      ['.:53', '/corefile/blocks/0'],
      ['(wrapper)', '/corefile/snippets/1'],
    ]);
  });
});
