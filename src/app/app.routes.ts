import { Routes } from '@angular/router';
import { appliedEditsGuard } from './guards/applied-edits.guard';

export const routes: Routes = [
  {
    path: 'corefile',
    loadComponent: () => import('./pages/dashboard/dashboard-page').then((m) => m.DashboardPage),
  },
  {
    path: 'corefile/blocks/:index',
    loadComponent: () => import('./pages/block/block-page').then((m) => m.BlockPage),
    data: { kind: 'serverBlocks' },
    canDeactivate: [appliedEditsGuard],
  },
  {
    path: 'corefile/snippets/:index',
    loadComponent: () => import('./pages/block/block-page').then((m) => m.BlockPage),
    data: { kind: 'snippets' },
    canDeactivate: [appliedEditsGuard],
  },
  {
    path: 'corefile/blocks/:index/plugins/:plugin',
    loadComponent: () => import('./pages/plugin/plugin-page').then((m) => m.PluginPage),
    data: { kind: 'serverBlocks' },
    canDeactivate: [appliedEditsGuard],
  },
  {
    path: 'corefile/snippets/:index/plugins/:plugin',
    loadComponent: () => import('./pages/plugin/plugin-page').then((m) => m.PluginPage),
    data: { kind: 'snippets' },
    canDeactivate: [appliedEditsGuard],
  },
  {
    path: 'metrics',
    loadComponent: () => import('./pages/metrics/metrics-page').then((m) => m.MetricsPage),
  },
  { path: '**', redirectTo: 'corefile' },
];
