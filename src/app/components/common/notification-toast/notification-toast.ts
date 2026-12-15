import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowRight,
  lucideCircleCheck,
  lucideInfo,
  lucideOctagonX,
  lucideTriangleAlert,
  lucideX,
} from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';

export interface Notification {
  id: string | number;
  title: string;
  description?: string;
  details?: string;
  severity: 'success' | 'info' | 'warning' | 'error';
  duration: number;
  closeButton?: boolean;
  action?: { label: string; onClick: (event: MouseEvent) => void };
}

/** One clock drives both the remaining-time bar and automatic dismissal. */
@Component({
  selector: 'app-notification-toast',
  imports: [NgIcon, HlmButtonImports, HlmTooltipImports],
  providers: [
    provideIcons({
      lucideArrowRight,
      lucideCircleCheck,
      lucideInfo,
      lucideOctagonX,
      lucideTriangleAlert,
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notification-toast.html',
  styleUrl: './notification-toast.css',
  host: {
    class:
      'relative block w-full min-w-0 overflow-hidden rounded-lg border p-4 pr-11 text-sm shadow-md supports-[backdrop-filter]:backdrop-blur-lg',
    '[class]': 'severityClass()',
    '[attr.data-severity]': 'notification().severity',
    '(mouseenter)': 'setHovered(true)',
    '(mouseleave)': 'setHovered(false)',
    '(document:focusin)': 'onFocusChange($event.target)',
    '(document:focusout)': 'onFocusChange($event.relatedTarget)',
    '(document:visibilitychange)': 'onVisibilityChange()',
  },
})
export class NotificationToast {
  readonly notification = input.required<Notification>();
  private readonly document = inject(DOCUMENT);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly remaining = signal(0);
  private lastTick = 0;
  private hovered = false;
  private focused = false;
  private hidden = this.document.hidden;
  private dismissed = false;
  protected readonly severityClass = computed(
    () =>
      ({
        warning:
          'border-warning-border bg-warning text-warning-foreground supports-[backdrop-filter]:bg-warning/80 dark:supports-[backdrop-filter]:bg-warning/50',
        error:
          'border-error-border bg-error text-error-foreground supports-[backdrop-filter]:bg-error/80 dark:supports-[backdrop-filter]:bg-error/50',
        success:
          'border-success-border bg-success text-success-foreground supports-[backdrop-filter]:bg-success/80 dark:supports-[backdrop-filter]:bg-success/50',
        info: 'border-info-border bg-info text-info-foreground supports-[backdrop-filter]:bg-info/80 dark:supports-[backdrop-filter]:bg-info/50',
      })[this.notification().severity],
  );
  protected readonly detailsClass = computed(
    () =>
      ({
        warning: 'text-warning-muted-foreground',
        error: 'text-error-muted-foreground',
        success: 'text-success-muted-foreground',
        info: 'text-info-muted-foreground',
      })[this.notification().severity],
  );
  protected readonly timed = computed(() => Number.isFinite(this.notification().duration));
  protected readonly percent = computed(() =>
    this.timed() ? (this.remaining() / this.notification().duration) * 100 : 100,
  );
  protected readonly icon = computed(
    () =>
      ({
        success: 'lucideCircleCheck',
        info: 'lucideInfo',
        warning: 'lucideTriangleAlert',
        error: 'lucideOctagonX',
      })[this.notification().severity],
  );

  constructor() {
    effect((onCleanup) => {
      const { duration } = this.notification();
      this.remaining.set(duration);
      this.lastTick = Date.now();
      this.dismissed = false;
      if (!this.browser || !Number.isFinite(duration)) return;
      const timer = setInterval(() => this.tick(), 50);
      onCleanup(() => clearInterval(timer));
    });
  }

  private tick(): void {
    const now = Date.now();
    const elapsed = now - this.lastTick;
    this.lastTick = now;
    if (this.dismissed || this.hovered || this.focused || this.hidden || !this.timed()) return;
    const remaining = Math.max(0, this.remaining() - elapsed);
    this.remaining.set(remaining);
    if (remaining === 0) this.dismiss();
  }

  protected setHovered(value: boolean): void {
    this.tick();
    this.hovered = value;
  }

  protected onFocusChange(target: EventTarget | null): void {
    this.tick();
    // Sonner's outer toast is itself a keyboard tab stop.
    const toastElement =
      this.element.nativeElement.closest('[data-sonner-toast]') ?? this.element.nativeElement;
    this.focused = target instanceof Node && toastElement.contains(target);
  }

  protected onVisibilityChange(): void {
    this.tick();
    this.hidden = this.document.hidden;
  }

  protected dismiss(): void {
    this.dismissed = true;
    toast.dismiss(this.notification().id);
  }

  protected runAction(event: MouseEvent): void {
    this.notification().action?.onClick(event);
    if (!event.defaultPrevented) this.dismiss();
  }
}
