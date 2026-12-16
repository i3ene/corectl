import { toast } from '@spartan-ng/brain/sonner';
import {
  NotificationToast,
  type Notification,
} from '@corectl/app/components/common/notification-toast/notification-toast';

type NotificationOptions = Partial<Omit<Notification, 'title' | 'severity'>>;
let nextId = 0;

function show(
  severity: Notification['severity'],
  title: string,
  options: NotificationOptions = {},
) {
  const duration = options.duration ?? 4000;
  if (duration !== Number.POSITIVE_INFINITY && (!Number.isFinite(duration) || duration <= 0)) {
    throw new RangeError('Notification duration must be positive or Infinity.');
  }
  const id = options.id ?? `corectl-notification-${nextId++}`;
  // Avoid Sonner's update timer: the custom content owns the countdown.
  toast.dismiss(id);
  return toast.custom(NotificationToast, {
    id,
    // Sonner's blur(0) wrapper creates a backdrop root that hides the page from the toast's blur.
    class: 'filter-none!',
    duration: Number.POSITIVE_INFINITY,
    important: severity === 'error',
    componentProps: {
      notification: { ...options, id, title, severity, duration } satisfies Notification,
    },
  });
}

export const notify = {
  success: (title: string, options?: NotificationOptions) => show('success', title, options),
  info: (title: string, options?: NotificationOptions) => show('info', title, options),
  warning: (title: string, options?: NotificationOptions) => show('warning', title, options),
  error: (title: string, options?: NotificationOptions) => show('error', title, options),
  dismiss: toast.dismiss,
};
