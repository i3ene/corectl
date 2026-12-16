import { lucideFilePen, lucideRefreshCw, lucideSave, lucideTriangleAlert } from '@ng-icons/lucide';
import type { TimelineAnnotationKind } from '@corectl/app/utils/metrics-series';

/** Icon, color and short name per timeline event kind, in order of importance. */
export const TIMELINE_MARKERS: Readonly<
  Record<TimelineAnnotationKind, { icon: string; color: string; name: string }>
> = {
  failure: {
    icon: 'lucideTriangleAlert',
    color: 'var(--chart-marker-failure)',
    name: 'Reload failure',
  },
  external: {
    icon: 'lucideFilePen',
    color: 'var(--chart-marker-external)',
    name: 'External change',
  },
  save: { icon: 'lucideSave', color: 'var(--chart-marker-save)', name: 'Saved' },
  reload: { icon: 'lucideRefreshCw', color: 'var(--chart-marker-reload)', name: 'Reload attempt' },
};

export const TIMELINE_MARKER_PRIORITY = Object.keys(TIMELINE_MARKERS) as TimelineAnnotationKind[];

/** Pass to `provideIcons` in components that render timeline markers. */
export const TIMELINE_MARKER_ICONS = {
  lucideFilePen,
  lucideRefreshCw,
  lucideSave,
  lucideTriangleAlert,
};
