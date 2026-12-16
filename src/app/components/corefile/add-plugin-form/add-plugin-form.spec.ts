import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { AddPluginForm } from './add-plugin-form';

async function render() {
  const service = TestBed.inject(CorefileService);
  service.update('. {\n  errors\n}\n');
  const fixture = TestBed.createComponent(AddPluginForm);
  fixture.componentRef.setInput('block', service.document().serverBlocks[0]);
  const element: HTMLElement = fixture.nativeElement;
  await fixture.whenStable();

  const trigger = element.querySelector<HTMLButtonElement>('#new-plugin')!;
  const add = element.querySelector<HTMLButtonElement>('#add-plugin')!;
  async function open() {
    trigger.click();
    await fixture.whenStable();
  }
  async function select(label: string) {
    await open();
    const option = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]')).find(
      (item) => (item.querySelector('code') ?? item).textContent?.trim() === label,
    );
    expect(option).toBeDefined();
    option!.click();
    await fixture.whenStable();
  }
  return { service, fixture, element, trigger, add, open, select };
}

describe('add plugin form', () => {
  beforeAll(() => {
    HTMLElement.prototype.scrollIntoView ??= () => {};
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AddPluginForm],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('appends a selected plugin only when Add is clicked', async () => {
    const { service, add, select } = await render();
    expect(add.disabled).toBe(true);

    await select('cache');
    expect(service.document().serverBlocks[0].children.map(({ name }) => name)).toEqual(['errors']);

    add.click();
    expect(service.document().serverBlocks[0].children.map(({ name }) => name)).toEqual([
      'errors',
      'cache',
    ]);
  });

  it('lets users enter a custom plugin name and rejects invalid names', async () => {
    const { service, fixture, element, add, select } = await render();
    await select('Custom plugin…');
    const input = element.querySelector<HTMLInputElement>('input')!;
    input.value = 'custom plugin';
    input.dispatchEvent(new Event('input'));
    add.click();
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    expect(service.document().serverBlocks[0].children).toHaveLength(1);

    input.value = 'custom_plugin';
    input.dispatchEvent(new Event('input'));
    add.click();
    expect(service.document().serverBlocks[0].children.at(-1)?.name).toBe('custom_plugin');
  });

  it('shows scroll controls when the plugin list overflows', async () => {
    const { fixture, open } = await render();
    await open();
    const content = document.querySelector<HTMLElement>('hlm-select-content')!;
    // jsdom does not calculate the list's layout.
    Object.defineProperties(content, {
      clientHeight: { value: 288 },
      scrollHeight: { value: 900 },
    });
    const up = content.querySelector('hlm-select-scroll-up')!;
    const down = content.querySelector('hlm-select-scroll-down')!;
    content.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();
    expect(down.hasAttribute('data-hidden')).toBe(false);
    expect(up.hasAttribute('data-hidden')).toBe(true);

    content.scrollTop = 612;
    content.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();
    expect(up.hasAttribute('data-hidden')).toBe(false);
    expect(down.hasAttribute('data-hidden')).toBe(true);
  });

  it('shows what import does in the selected value without changing the directive name', async () => {
    const { trigger, select, add, service } = await render();
    expect(trigger.textContent).toContain('Select a plugin');
    await select('import');
    expect(trigger.querySelector('code')?.textContent).toBe('import');
    expect(trigger.textContent).toContain('Snippet or file');
    expect(trigger.textContent).not.toContain('Select a plugin');

    add.click();
    expect(service.document().serverBlocks[0].children.at(-1)?.name).toBe('import');
  });

  it('groups available plugins and custom plugins with accessible labels', async () => {
    const { open } = await render();
    await open();
    const groups = Array.from(document.querySelectorAll<HTMLElement>('[role="group"]')).filter(
      (group) => group.querySelector('[role="option"]'),
    );
    expect(groups).toHaveLength(2);
    expect(
      groups.map((group) =>
        document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent?.trim(),
      ),
    ).toEqual(['Available plugins', 'Other']);
  });
});
