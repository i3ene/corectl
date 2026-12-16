import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { PluginEditor } from './plugin-editor';

function button(element: HTMLElement, text: string): HTMLButtonElement {
  return Array.from(element.querySelectorAll('button')).find((candidate) =>
    candidate.textContent?.includes(text),
  )!;
}

async function render(source: string) {
  const service = TestBed.inject(CorefileService);
  service.update(source);
  const fixture = TestBed.createComponent(PluginEditor);
  fixture.componentRef.setInput('node', service.document().serverBlocks[0].children[0]);
  fixture.componentRef.setInput('index', 0);
  fixture.componentRef.setInput('expanded', true);
  await fixture.whenStable();
  return { service, fixture, element: fixture.nativeElement as HTMLElement };
}

describe('plugin editor', () => {
  beforeAll(() => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PluginEditor],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('edits typed fields and preserves unmodelled nested options', async () => {
    const { service, fixture, element } = await render(
      '. {\n forward . 1.1.1.1 {\n policy random\n future {\n flag\n }\n }\n}\n',
    );
    expect(element.querySelector('#plugin-0-policy')!.textContent).toContain('random');
    const upstream = element.querySelector<HTMLInputElement>('#plugin-0-to-0')!;
    expect(upstream.value).toBe('1.1.1.1');
    upstream.value = '9.9.9.9';
    upstream.dispatchEvent(new Event('input'));
    element.querySelector<HTMLButtonElement>('#plugin-0-to-add')!.click();
    await fixture.whenStable();
    const added = element.querySelector<HTMLInputElement>('#plugin-0-to-1')!;
    added.value = '8.8.8.8';
    added.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(service.pending()).toBe(true);
    expect(element.textContent).toContain('forward . 9.9.9.9 8.8.8.8');

    button(element, 'Apply to draft').click();
    fixture.componentRef.setInput('node', service.document().serverBlocks[0].children[0]);
    await fixture.whenStable();
    expect(service.source()).toContain('forward . 9.9.9.9 8.8.8.8 {');
    expect(service.source()).toContain('policy random');
    expect(service.source()).toMatch(/future \{\s+flag\s+\}/);
    expect(service.pending()).toBe(false);
    fixture.destroy();
  });

  it('does not report changes when switching modes without editing', async () => {
    const { service, fixture, element } = await render(
      '. {\n  kubernetes cluster.local in-addr.arpa {\n    ttl 30\n    pods insecure\n    fallthrough in-addr.arpa\n  }\n  hosts {\n    10.0.0.1 a.example\n    fallthrough\n  }\n}\n',
    );
    button(element, 'Raw').click();
    await fixture.whenStable();
    expect(element.querySelector<HTMLInputElement>('#plugin-args-0')!.value).toBe(
      'cluster.local in-addr.arpa',
    );
    expect(element.textContent).not.toContain('Unapplied changes');
    expect(service.pending()).toBe(false);
    button(element, 'Form').click();
    await fixture.whenStable();
    expect(element.textContent).not.toContain('Unapplied changes');
    expect(service.pending()).toBe(false);
    fixture.destroy();
  });

  it('opens declarations the form cannot reproduce in the raw editor', async () => {
    const source = '. {\n forward . 1.1.1.1 {\n # primary\n policy random\n }\n}';
    const { service, fixture, element } = await render(source);
    expect(element.querySelector('#plugin-0-to-0')).toBeNull();
    const args = element.querySelector<HTMLInputElement>('#plugin-args-0')!;
    args.value = '. "unclosed';
    args.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(service.pending()).toBe(true);
    button(element, 'Apply to draft').click();
    await fixture.whenStable();
    expect(element.textContent).toContain('Unterminated quoted value');
    expect(service.source()).toBe(source);
    fixture.destroy();
    expect(service.pending()).toBe(false);
  });

  it('previews raw edits with the same nested indentation as the applied declaration', async () => {
    const { service, fixture, element } = await render(
      '. {\n    forward . 1.1.1.1 {\n       policy random\n    }\n}\n',
    );
    button(element, 'Raw').click();
    await fixture.whenStable();
    const body = element.querySelector<HTMLTextAreaElement>('#plugin-body-0')!;
    const edited = 'policy sequential\n future {\nflag # }\n   }\nhealth_check 5s';
    body.value = edited;
    body.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const declaration =
      'forward . 1.1.1.1 {\n   policy sequential\n   future {\n      flag # }\n   }\n   health_check 5s\n}';
    expect(element.querySelector('pre')?.textContent).toBe(declaration);
    expect(body.value).toBe(edited);

    button(element, 'Apply to draft').click();
    await fixture.whenStable();
    expect(service.source()).toBe(`. {\n    ${declaration.replaceAll('\n', '\n    ')}\n}\n`);
  });

  it('suggests local snippets for imports without restricting arbitrary paths', async () => {
    const { service, fixture, element } = await render(
      '(common) {\n cache 30\n}\n(other) {\n errors\n}\n. {\n import /etc/coredns/*.override\n}\n',
    );
    const pattern = element.querySelector<HTMLInputElement>('#plugin-0-pattern')!;
    expect(pattern.value).toBe('/etc/coredns/*.override');
    pattern.value = 'com';
    pattern.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(options.map((option) => option.textContent?.trim())).toEqual(['common']);
    options[0].scrollIntoView = () => {};
    for (const [key, keyCode] of [
      ['ArrowDown', 40],
      ['Enter', 13],
    ] as const) {
      pattern.dispatchEvent(new KeyboardEvent('keydown', { key, keyCode, bubbles: true }));
    }
    await fixture.whenStable();
    expect(pattern.value).toBe('common');

    button(element, 'Raw').click();
    await fixture.whenStable();
    const rawPattern = element.querySelector<HTMLInputElement>('#plugin-args-0')!;
    expect(rawPattern.value).toBe('common');
    rawPattern.click();
    await fixture.whenStable();
    expect(
      [...document.querySelectorAll('[role="option"]')].map((option) => option.textContent?.trim()),
    ).toEqual(['common', 'other']);
    rawPattern.value = '/etc/coredns/custom.conf';
    rawPattern.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    button(element, 'Apply to draft').click();
    await fixture.whenStable();
    expect(service.source()).toContain('import /etc/coredns/custom.conf');
    fixture.destroy();
  });
});
