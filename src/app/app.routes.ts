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
  {
    path: 'corefile/blocks/:index/plugins/:plugin',
    loadComponent: () => import('./plugin-page/plugin-page').then((m) => m.PluginPage),
    data: { kind: 'serverBlocks' },
    canDeactivate: [appliedEdits],
  },
  {
    path: 'corefile/snippets/:index/plugins/:plugin',
    loadComponent: () => import('./plugin-page/plugin-page').then((m) => m.PluginPage),
    data: { kind: 'snippets' },
    canDeactivate: [appliedEdits],
  },
  {
    path: 'metrics',
    loadComponent: () => import('./metrics/metrics-page').then((m) => m.MetricsPage),
  },
  { path: '**', redirectTo: 'corefile' },
];
