import { CanDeactivateFn, Routes } from '@angular/router';
import { inject } from '@angular/core';
import { CorefileService } from './corefile/corefile.service';

const appliedEdits: CanDeactivateFn<unknown> = () => !inject(CorefileService).pending();

export const routes: Routes = [
  { path: 'corefile', loadComponent: () => import('./corefile/corefile').then((m) => m.Corefile) },
  {
    path: 'corefile/blocks/:index',
    loadComponent: () => import('./server-block/server-block').then((m) => m.ServerBlock),
    data: { kind: 'serverBlocks' },
    canDeactivate: [appliedEdits],
  },
  {
    path: 'corefile/snippets/:index',
    loadComponent: () => import('./server-block/server-block').then((m) => m.ServerBlock),
    data: { kind: 'snippets' },
    canDeactivate: [appliedEdits],
  },
  { path: '**', redirectTo: 'corefile' },
];
