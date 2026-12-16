import { Component, inject } from '@angular/core';
import { directiveHeader } from '@corectl/shared/coredns/document';
import { AddBlockForm } from '@corectl/app/components/corefile/add-block-form/add-block-form';
import { BlockList } from '@corectl/app/components/corefile/block-list/block-list';
import { MetricsOverview } from '@corectl/app/components/metrics/metrics-overview/metrics-overview';
import { CorefileService } from '@corectl/app/services/corefile.service';
import { ViewModeService } from '@corectl/app/services/view-mode.service';
import { ContentSkeleton } from '@corectl/app/components/common/content-skeleton/content-skeleton';

/** Start page: DNS traffic summary and the Corefile's server blocks and snippets. */
@Component({
  selector: 'app-dashboard-page',
  imports: [AddBlockForm, BlockList, MetricsOverview, ContentSkeleton],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.css',
})
export class DashboardPage {
  protected readonly corefile = inject(CorefileService);
  protected readonly views = inject(ViewModeService);
  protected readonly header = directiveHeader;

  constructor() {
    void this.corefile.load();
  }
}
