import { BookOpen, Check, Moon } from "lucide-react";
import { cn } from "@/lib/utils";

export type StampKind = "journal" | "tasks" | "goals" | "memos" | "rest";
export type GoalTier = "month" | "year" | "long";

/** Rectangular handmade ink stamp matching the approved Today screenshot. */
export function CompletionStamp({
  kind,
  label,
  className,
}: {
  kind: StampKind;
  label: string;
  className?: string;
}) {
  const Icon =
    kind === "journal" ? BookOpen : kind === "rest" ? Moon : Check;
  const tone =
    kind === "journal"
      ? "text-terracotta-text"
      : kind === "rest"
        ? "text-gold-text"
        : "text-primary";
  const tilt = kind === "rest" ? "rotate-[3deg]" : "-rotate-[2deg]";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-[7px] border-[3px] border-double border-current px-2 py-0.5 text-[11px] font-bold uppercase leading-tight tracking-[0.09em]",
        tone,
        tilt,
        "animate-press-seal",
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0 stroke-[2.4]" aria-hidden />
      <span>{label}</span>
      <span aria-hidden>✦</span>
    </span>
  );
}

/** Deterministic circular passport-style ink impression for Journal rows. */
export function PassportStamp({
  kind,
  label,
  style,
  className,
}: {
  kind: "journal" | "tasks" | "rest";
  label: string;
  style?: React.CSSProperties;
  className?: string;
}) {
  const Icon =
    kind === "journal" ? BookOpen : kind === "rest" ? Moon : Check;
  const tone =
    kind === "journal"
      ? "text-terracotta-text"
      : kind === "rest"
        ? "text-gold-text"
        : "text-primary";
  return (
    <span
      role="img"
      aria-label={label}
      style={style}
      className={cn(
        "pointer-events-none relative grid aspect-square w-7 shrink-0 place-items-center rounded-full opacity-85",
        tone,
        className
      )}
    >
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 50 50"
        fill="none"
        stroke="currentColor"
        aria-hidden
      >
        <circle
          cx="25"
          cy="25"
          r="23.5"
          strokeWidth="1.8"
          strokeDasharray="42 1 16 0.6 66 1 20 0.4"
        />
        <circle cx="25" cy="25" r="20.5" strokeWidth="0.9" />
        <path
          d="M10 17a17 17 0 0 1 30 0M10 33a17 17 0 0 0 30 0"
          strokeDasharray="1 3"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          fill="currentColor"
          stroke="none"
          d="m8 21 1.1 2.9L12 25l-2.9 1.1L8 29l-1.1-2.9L4 25l2.9-1.1ZM42 21l1.1 2.9L46 25l-2.9 1.1L42 29l-1.1-2.9L38 25l2.9-1.1Z"
        />
      </svg>
      <Icon
        className={cn(
          "relative h-[46%] w-[46%]",
          kind === "tasks" ? "stroke-[3.2]" : "stroke-[2.3]"
        )}
        aria-hidden
      />
    </span>
  );
}

/** Sleeping sun perched on a cloud for Break days. */
export function SleepingSun({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 142 104" className={className} aria-hidden>
      <g
        fill="none"
        stroke="#dfa44d"
        strokeWidth="4"
        strokeLinecap="round"
      >
        <path d="M62 6v7M38 12l4 7M20 30l7 4M14 53h7M86 12l-4 7M103 30l-7 4M110 53h-7" />
        <circle cx="62" cy="53" r="32" fill="#f7ca6c" stroke="none" />
        <path
          stroke="#76502f"
          strokeWidth="2.5"
          d="M45 48q4 6 9 0m15 0q4 6 9 0M59 56q3 3 6 0"
        />
        <path stroke="#eb9560" strokeWidth="5" d="M42 56h5m29 0h5" />
      </g>
      <path
        fill="#a7c3bf"
        d="M30 91a14 14 0 0 1 0-28q7-20 28-4 19 18 32 2 22-16 30 7a12 12 0 0 1-1 23Z"
      />
      <path
        fill="#d9e7df"
        d="M19 91a12 12 0 0 1 0-24q13-17 30 0 13 15 37 2 22-11 25 6 15 1 11 16Z"
      />
      <path
        fill="none"
        stroke="#82a69c"
        strokeWidth="3"
        strokeLinecap="round"
        d="M33 98h34m7 0h8"
      />
      <path
        className="animate-doze"
        stroke="currentColor"
        fill="none"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M112 29h7l-7 8h7m1-27h11l-11 12h11"
      />
    </svg>
  );
}

/** Playful scalloped prize rosette with satin ribbons for goal milestones. */
export function MilestoneCrest({
  tier,
  className,
}: {
  tier: GoalTier;
  className?: string;
}) {
  const [ribbon, seal, inner, mark] = {
    month: [
      "#c96d4b",
      "hsl(var(--primary))",
      "#fff5dc",
      `<path fill="hsl(var(--primary))" d="M32 33q-1-10 10-11 1 11-10 11M32 35q-9 1-10-9 10-1 10 9"/><path fill="none" stroke="hsl(var(--primary))" stroke-width="2.2" stroke-linecap="round" d="M32 37v-6"/>`,
    ],
    year: [
      "#d99d3b",
      "hsl(var(--sky))",
      "#fff7e4",
      `<path fill="hsl(var(--gold))" d="m32 18 2.9 6.6 7.1.8-5.3 4.8 1.5 7-6.2-3.6-6.2 3.6 1.5-7-5.3-4.8 7.1-.8Z"/>`,
    ],
    long: [
      "#c65f40",
      "hsl(var(--gold))",
      "#fff8e6",
      `<path fill="hsl(var(--terracotta-text))" d="M32 16l3.4 9.2L44.6 28.6l-9.2 3.4L32 41.2l-3.4-9.2L19.4 28.6l9.2-3.4Z"/>`,
    ],
  }[tier];

  return (
    <svg
      className={cn("h-12 w-12 shrink-0", className)}
      viewBox="0 0 64 64"
      aria-hidden
    >
      <path
        fill={ribbon}
        d="M21 38l-6 21 9-5 5 6 4-19zM43 38l6 21-9-5-5 6-4-19z"
      />
      <path
        fill={seal}
        d="M32 7l4.8 3.6 6-.3 2.5 5.4 5.4 2.5-.3 6L54 29l-3.6 4.8.3 6-5.4 2.5-2.5 5.4-6-.3L32 51l-4.8-3.6-6 .3-2.5-5.4-5.4-2.5.3-6L10 29l3.6-4.8-.3-6 5.4-2.5 2.5-5.4 6 .3Z"
      />
      <circle cx="32" cy="29" r="14.5" fill={inner} />
      <circle
        cx="32"
        cy="29"
        r="12"
        fill="none"
        stroke={seal}
        strokeWidth="1.4"
        strokeDasharray="2 2.4"
        opacity=".65"
      />
      <g dangerouslySetInnerHTML={{ __html: mark }} />
    </svg>
  );
}

const BLOSSOMS: Array<[number, number]> = [
  [76, 49],
  [52, 69],
  [100, 73],
  [86, 24],
  [38, 56],
];

/** Smiling terracotta potted plant that blooms up to five flowers with progress. */
export function PottedPlant({
  blooms,
  className,
}: {
  blooms: number;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 150 150" className={className} aria-hidden>
      <ellipse cx="78" cy="137" rx="54" ry="6" fill="#a78754" opacity=".19" />
      <circle cx="45" cy="42" r="24" fill="#f6bf61" />
      <path
        d="M73 99Q68 54 92 33M73 81Q57 54 40 57M74 91Q83 67 109 69"
        fill="none"
        stroke="#356248"
        strokeWidth="4"
      />
      <g className="animate-leaf-sway">
        <path
          fill="#31634f"
          d="M77 56Q71 12 115 11Q116 53 77 56M71 80Q31 88 16 51Q58 41 71 80"
        />
        <path
          fill="#82a56c"
          d="M77 91Q86 58 133 62Q113 97 77 91M71 80Q29 84 16 51Z M77 56Q113 52 115 11Z"
        />
        {BLOSSOMS.slice(0, Math.max(0, Math.min(5, blooms))).map(([x, y], i) => (
          <g
            key={i}
            transform={`translate(${x} ${y}) rotate(${i * 14})`}
            fill={i % 2 ? "#ffe6ad" : "#fff5dd"}
          >
            {[0, 72, 144, 216, 288].map((angle) => (
              <ellipse
                key={angle}
                cy="-6"
                rx="4"
                ry="6"
                transform={`rotate(${angle})`}
              />
            ))}
            <circle r="4" fill="#dc734b" />
          </g>
        ))}
      </g>
      <path fill="#bf6445" d="M44 97h62l-9 37q-24 7-44 0Z" />
      <path fill="#e48a5d" d="M44 97h34l-3 40-22-3Z" />
      <rect x="38" y="91" width="74" height="13" rx="4" fill="#da764b" />
      <path
        d="M59 115q4 5 8 0m14 0q4 5 8 0m-18 6q3 3 6 0"
        stroke="#68392f"
        strokeLinecap="round"
        fill="none"
        strokeWidth="2.4"
      />
      <path
        fill="#db9b3b"
        d="M126 33q1 9 8 10-7 1-8 10-1-9-8-10 7-1 8-10M27 85q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7"
      />
    </svg>
  );
}

/** Concentric ring mark distinguishing North star (3), Year (2), and Month (1). */
export function RingMark({
  rings,
  className,
}: {
  rings: 1 | 2 | 3;
  className?: string;
}) {
  return (
    <svg
      className={cn("h-3.5 w-3.5 shrink-0", className)}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      {rings === 3 ? (
        <>
          <circle cx="10" cy="10" r="8.5" opacity=".4" />
          <circle cx="10" cy="10" r="5.5" opacity=".7" />
          <circle cx="10" cy="10" r="2.5" fill="currentColor" />
        </>
      ) : rings === 2 ? (
        <>
          <circle cx="10" cy="10" r="7.5" opacity=".45" />
          <circle cx="10" cy="10" r="3.5" fill="currentColor" />
        </>
      ) : (
        <circle cx="10" cy="10" r="4" fill="currentColor" />
      )}
    </svg>
  );
}

/** Minimal sprout mark used for monthly Focus actions. */
export function SproutMark({
  filled = false,
  className,
}: {
  filled?: boolean;
  className?: string;
}) {
  return (
    <svg
      className={cn("h-4 w-4 shrink-0", className)}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 21v-6C12 8 15 4 21 4q0 9-9 9M12 18Q3 18 3 9q8 0 9 9M7 21h10" />
    </svg>
  );
}
