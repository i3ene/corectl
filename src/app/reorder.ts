import { afterNextRender, Injector } from '@angular/core';

/**
 * Rows are tracked by position, so after a move the focused button would belong to the other
 * item. Refocus the moved item's button, or its other button when it reached an end.
 */
export function focusMoved(injector: Injector, prefix: string, index: number, up: boolean): void {
  afterNextRender(
    () => {
      const ids = up ? ['up', 'down'] : ['down', 'up'];
      for (const id of ids) {
        const button = document.getElementById(`${prefix}-${index}-move-${id}`);
        if (button instanceof HTMLButtonElement && !button.disabled) {
          button.focus();
          return;
        }
      }
    },
    { injector },
  );
}
