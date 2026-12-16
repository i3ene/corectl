import { Routes } from '@angular/router';
import { appliedEditsGuard } from '@corectl/app/guards/applied-edits.guard';

export const routes: Routes = [
  {
    path: 'corefile',
    loadComponent: () =>
      import('@corectl/app/pages/dashboard/dashboard-page').then((m) => m.DashboardPage),
  },
  {
    path: 'corefile/blocks/:index',
    loadComponent: () => import('@corectl/app/pages/block/block-page').then((m) => m.BlockPage),
    data: { kind: 'serverBlocks' },
    canDeactivate: [appliedEditsGuard],
  },
  {
    path: 'corefile/snippets/:index',
    loadComponent: () => import('@corectl/app/pages/block/block-page').then((m) => m.BlockPage),
    data: { kind: 'snippets' },
    canDeactivate: [appliedEditsGuard],
  },
  {
    path: 'corefile/blocks/:index/plugins/:plugin',
    loadComponent: () => import('@corectl/app/pages/plugin/plugin-page').then((m) => m.PluginPage),
    data: { kind: 'serverBlocks' },
    canDeactivate: [appliedEditsGuard],
  },
  {
    path: 'corefile/snippets/:index/plugins/:plugin',
    loadComponent: () => import('@corectl/app/pages/plugin/plugin-page').then((m) => m.PluginPage),
    data: { kind: 'snippets' },
    canDeactivate: [appliedEditsGuard],
  },
  {
    path: 'metrics',
    loadComponent: () =>
      import('@corectl/app/pages/metrics/metrics-page').then((m) => m.MetricsPage),
  },
  { path: '**', redirectTo: 'corefile' },
];
