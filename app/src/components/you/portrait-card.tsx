import { useId } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnimalPicture } from "@/components/you/animal-picture";
import {
  ANIMAL_GROUPS,
  allAnimalTypes,
  animalType,
  groupColor,
} from "@/lib/personality/animal-type";
import { TRAITS, type Trait, type TraitScores } from "@/lib/personality/items";
import { traitColor } from "@/lib/personality/trait-colors";
import { cn } from "@/lib/utils";

function point(i: number, radius: number) {
  return [
    Math.sin((i * 2 * Math.PI) / TRAITS.length) * radius,
    -Math.cos((i * 2 * Math.PI) / TRAITS.length) * radius,
  ] as const;
}

function polygon(radius: (trait: Trait) => number) {
  return TRAITS.map((trait, i) => point(i, radius(trait)).join(",")).join(" ");
}

/** The library's compact OCEAN chart. Never substitutes illustrative scores for actual data. */
export function PortraitRadar({
  self,
  journal,
  last,
  choices,
  className,
}: {
  self: TraitScores;
  journal?: TraitScores | null;
  last?: TraitScores | null;
  choices?: Partial<Record<Trait, number>> | null;
  className?: string;
}) {
  const { t } = useTranslation("personality");
  const { t: ty } = useTranslation("you");
  const gradientId = useId();
  const describe = (scores: Partial<Record<Trait, number>>) =>
    TRAITS.filter((trait) => scores[trait] !== undefined)
      .map((trait) => `${t(`traits.${trait}.name`)} ${scores[trait]}`)
      .join(", ");
  const label = [
    `${ty("goals.testScore")}: ${describe(self)}`,
    journal && `${t("result.journal")}: ${describe(journal)}`,
    last && `${ty("goals.lastTest")}: ${describe(last)}`,
    choices && `${t("result.choices")}: ${describe(choices)}`,
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <svg
      viewBox="-132 -138 264 252"
      role="img"
      aria-label={label}
      className={cn(
        "mx-auto block w-full max-w-[228px] overflow-visible",
        className
      )}
    >
      <defs>
        <linearGradient id={gradientId} x2="1" y2="1">
          <stop stopColor="hsl(var(--lavender))" />
          <stop offset="1" stopColor="hsl(var(--terracotta))" />
        </linearGradient>
      </defs>
      {[25, 50, 75, 100].map((r) => (
        <polygon
          key={r}
          points={polygon(() => r)}
          fill="none"
          stroke="hsl(var(--line))"
          strokeWidth="2"
        />
      ))}
      {TRAITS.map((trait, i) => (
        <path
          key={trait}
          d={`M0 0L${point(i, 100).join(" ")}`}
          stroke="hsl(var(--line))"
        />
      ))}
      <polygon
        points={polygon((trait) => self[trait])}
        fill={`url(#${gradientId})`}
        fillOpacity=".48"
        stroke={`url(#${gradientId})`}
        strokeWidth="4"
      />
      {last && (
        <polygon
          points={polygon((trait) => last[trait])}
          fill="none"
          stroke="hsl(var(--ink-muted))"
          strokeWidth="2"
          strokeDasharray="2 5"
        />
      )}
      {journal && (
        <polygon
          points={polygon((trait) => journal[trait])}
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth="2.5"
          strokeDasharray="7 4"
        />
      )}
      {TRAITS.map((trait, i) => {
        const [x, y] = point(i, self[trait]);
        const [tx, ty] = point(i, 120);
        const choice = choices?.[trait];
        const [cx, cy] = point(i, choice ?? 0);
        return (
          <g key={trait}>
            <circle cx={x} cy={y} r="6" fill={traitColor(trait)} />
            {choice !== undefined && (
              <rect
                x={cx - 4}
                y={cy - 4}
                width="8"
                height="8"
                transform={`rotate(45 ${cx} ${cy})`}
                fill="hsl(var(--background))"
                stroke="hsl(var(--ink))"
                strokeWidth="2"
              />
            )}
            <text
              x={tx}
              y={ty + 7}
              textAnchor="middle"
              fontSize="21"
              fill="hsl(var(--ink))"
            >
              {["O", "C", "E", "A", "N"][i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function PortraitCard({
  scores,
  onOpen,
}: {
  scores: TraitScores;
  onOpen: () => void;
}) {
  const { t } = useTranslation("personality");
  const { t: ty } = useTranslation("you");
  const type = animalType(scores);
  const name = t(`type.names.${type.id}.name`);
  return (
    <Button
      type="button"
      variant="bare"
      aria-haspopup="dialog"
      onClick={onOpen}
      className="grid h-auto w-full grid-cols-[78px_minmax(0,1fr)_88px] items-center gap-3 whitespace-normal rounded-[18px] border border-border bg-card px-3.5 py-4 text-left max-[350px]:grid-cols-[62px_minmax(0,1fr)_72px] max-[350px]:gap-2 max-[350px]:px-2.5 max-[350px]:py-3"
      style={{
        backgroundImage:
          "radial-gradient(ellipse closest-side at 20% 50%, hsl(var(--lavender) / .2), transparent 115%), radial-gradient(ellipse closest-side at 82% 50%, hsl(var(--sky) / .11), transparent 115%)",
      }}
    >
      <AnimalPicture
        id={type.id}
        className="mx-auto h-[82px] w-[78px] max-[350px]:h-[66px] max-[350px]:w-[62px]"
        fallback={
          <span
            aria-hidden
            className="mx-auto size-14 rounded-full"
            style={{ background: groupColor(type.group, 0.2) }}
          />
        }
      />
      <span className="grid min-w-0 gap-0.5">
        <em className="font-display text-[28px] font-normal leading-[1.1] [overflow-wrap:anywhere]">
          {name}
        </em>
        <small className="text-[13px] font-medium tracking-[0.04em] text-muted-foreground">
          {t(`type.groups.${type.group}.name`)} · {type.code}
        </small>
        <span className="mt-1.5 inline-flex items-center gap-0.5 text-[13px] font-semibold text-primary">
          {ty("goals.viewPortrait")}{" "}
          <ChevronRight className="size-[15px]" aria-hidden />
        </span>
      </span>
      <PortraitRadar self={scores} />
    </Button>
  );
}

/** Same four-habitat typology grid as the library, using all actual type assets. */
export function PortraitTypesGallery({
  scores,
}: {
  scores: TraitScores | null;
}) {
  const { t } = useTranslation("personality");
  const types = allAnimalTypes();
  const own = scores ? animalType(scores).id : null;
  return (
    <div className="space-y-5">
      {ANIMAL_GROUPS.map((group) => (
        <section key={group}>
          <h3 className="mb-2 font-display text-xl font-medium">
            {t(`type.groups.${group}.name`)}
          </h3>
          <ul className="grid grid-cols-4 gap-x-2 gap-y-3">
            {types
              .filter((type) => type.group === group)
              .map((type) => (
                <li
                  key={type.id}
                  className={cn(
                    "grid min-w-0 justify-items-center gap-1 rounded-xl px-0.5 py-1 text-center text-xs leading-tight [overflow-wrap:anywhere]",
                    type.id === own && "bg-sage text-primary"
                  )}
                >
                  <AnimalPicture
                    id={type.id}
                    loading="lazy"
                    className="h-[58px] w-full max-w-[64px]"
                    fallback={
                      <span
                        aria-hidden
                        className="size-12 rounded-full"
                        style={{ background: groupColor(group, 0.2) }}
                      />
                    }
                  />
                  <span>{t(`type.names.${type.id}.name`)}</span>
                  {type.id === own && (
                    <span className="sr-only">{t("types.you")}</span>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
