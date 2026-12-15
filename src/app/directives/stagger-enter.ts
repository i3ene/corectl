import { Directive, ElementRef, inject } from '@angular/core';

let batch: HTMLElement[] = [];

function assignOrder(): void {
  const created = batch;
  batch = [];
  created
    .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    .forEach((element, index) => element.style.setProperty('--enter-order', String(index)));
}

/**
 * Plays the entrance animation when the element is created. Elements created in the
 * same frame (e.g. deferred cards entering the viewport together) are staggered in
 * document order; a card that appears on its own later starts without delay.
 */
@Directive({
  selector: '[appStaggerEnter]',
  host: { class: 'stagger-enter' },
})
export class StaggerEnter {
  constructor() {
    if (typeof requestAnimationFrame !== 'function') return;
    if (!batch.length) requestAnimationFrame(assignOrder);
    batch.push(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);
  }
}
