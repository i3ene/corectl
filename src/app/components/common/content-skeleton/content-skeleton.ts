import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmSkeletonImports } from '@spartan-ng/helm/skeleton';
import { HlmTableImports } from '@spartan-ng/helm/table';

/** Non-interactive placeholders matching the content being fetched. */
@Component({
  selector: 'app-content-skeleton',
  imports: [HlmCardImports, HlmSkeletonImports, HlmTableImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './content-skeleton.html',
  styleUrl: './content-skeleton.css',
  host: { class: 'block', role: 'status', 'aria-busy': 'true' },
})
export class ContentSkeleton {
  readonly layout = input<'cards' | 'table' | 'editor' | 'chart'>('cards');
  readonly label = input('Loading content');
  readonly heading = input(false);
  protected readonly rows = [0, 1, 2];
}
