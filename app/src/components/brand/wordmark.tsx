import { cn } from "@/lib/utils";

/**
 * The Upwards brand mark: the New leaf emblem paired with the Newsreader
 * wordmark in primary green (forest green in light mode, sage in dark mode).
 */
export function Wordmark({
  className,
  iconClassName,
  textClassName,
}: {
  className?: string;
  iconClassName?: string;
  textClassName?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <img
        src="/icon.svg"
        alt=""
        width={32}
        height={32}
        className={cn("size-8 shrink-0 rounded-[0.55rem]", iconClassName)}
        aria-hidden
      />
      <span
        className={cn(
          "font-display text-[1.35rem] font-medium leading-none tracking-[-0.045em] text-primary",
          textClassName
        )}
      >
        Upwards
      </span>
    </div>
  );
}
