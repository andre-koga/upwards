import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface TodaySectionProps {
  label: ReactNode;
  /** Quiet figure beside the label: "3 of 6 done", a day total. */
  meta?: ReactNode;
  /** Trailing header content: quiet actions. */
  aside?: ReactNode;
  /** 0–1. Draws a thin progress line under the header. */
  progress?: number;
  className?: string;
  children: ReactNode;
}

/**
 * One block of Today (memos, the day's habits, the timeline). No card and no
 * rules: a label with its figure, then rows on the page. Blocks are told apart
 * by the space the page leaves between them.
 */
export function TodaySection({
  label,
  meta,
  aside,
  progress,
  className,
  children,
}: TodaySectionProps) {
  return (
    <section className={cn("min-w-0", className)}>
      <div>
        <header className="flex items-center gap-2.5">
          <h2 className="font-display text-[25px] font-medium leading-[1.1] tracking-[-0.02em]">
            {label}
          </h2>
          {meta && progress == null ? (
            <span className="ml-auto font-bold tabular-nums text-primary">
              {meta}
            </span>
          ) : null}
          {aside ? (
            <div className="ml-auto flex items-center self-center">{aside}</div>
          ) : null}
        </header>
        {typeof progress === "number" ? (
          <div className="mb-2.5 mt-1">
            <div className="flex min-h-[30px] items-center justify-between text-[13px] font-semibold text-muted-foreground">
              {meta}
              <strong className="text-sm text-primary">
                {Math.round(progress * 100)}%
              </strong>
            </div>
            <div
              className="mt-[5px] h-[7px] overflow-hidden rounded-full bg-sage"
              role="progressbar"
              aria-valuenow={Math.round(progress * 100)}
              aria-label={typeof label === "string" ? label : undefined}
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] ease-out [transition-duration:360ms] motion-reduce:transition-none"
                style={{ width: `${Math.round(Math.min(1, progress) * 100)}%` }}
              />
            </div>
          </div>
        ) : null}
      </div>
      <div>{children}</div>
    </section>
  );
}

/** A row inside a `TodaySection`, set apart from its neighbours by padding. */
export function TodayRow({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("border-b border-line-strong/30 py-2", className)}>
      {children}
    </div>
  );
}
