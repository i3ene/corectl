import { Component, inject } from '@angular/core';
import { directiveHeader } from '../../../shared/coredns/document';
import { Breadcrumb, Crumb } from '../../components/common/breadcrumb/breadcrumb';
import { AddBlockForm } from '../../components/corefile/add-block-form/add-block-form';
import { BlockList } from '../../components/corefile/block-list/block-list';
import { MetricsOverview } from '../../components/metrics/metrics-overview/metrics-overview';
import { CorefileService } from '../../services/corefile.service';

/** Start page: DNS traffic summary and the Corefile's server blocks and snippets. */
@Component({
  selector: 'app-dashboard-page',
  imports: [Breadcrumb, AddBlockForm, BlockList, MetricsOverview],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.css',
})
export class DashboardPage {
  protected readonly corefile = inject(CorefileService);
  protected readonly crumbs: readonly Crumb[] = [{ label: 'Server blocks and snippets' }];
  protected readonly header = directiveHeader;

  constructor() {
    void this.corefile.load();
  }
}
