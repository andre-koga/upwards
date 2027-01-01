import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArchetypeHero } from "@/components/you/archetype-hero";
import { PortraitRadar } from "@/components/you/portrait-card";
import { animalType } from "@/lib/personality/animal-type";
import { cn } from "@/lib/utils";
import { TraitTrack } from "@/components/you/trait-track";
import type { JournalReading, PersonalitySitting } from "@/lib/db/types";
import { band, gapDirection, level } from "@/lib/personality/bands";
import { journalComparison } from "@/lib/personality/highlights";
import { TRAITS, type Trait } from "@/lib/personality/items";
import { traitColor } from "@/lib/personality/trait-colors";
import {
  choicePositions,
  driftFromTest,
  type Evidence,
} from "@/lib/questions/evidence";

interface PersonalityResultProps {
  latest: PersonalitySitting;
  previous: PersonalitySitting | null;
  reading: JournalReading | null;
  /** What the daily answers add up to, or null before they are read. */
  evidence: Evidence | null;
  /** The portrait site: no journal reading, and no quotes page to open. */
  portraitOnly?: boolean;
  /** In the full app, keep the portrait inside its compact reference sheet. */
  compact?: boolean;
}

function TraitDot({ trait }: { trait: Trait }) {
  return (
    <span
      aria-hidden="true"
      className="size-2.5 shrink-0 rounded-full"
      style={{ background: traitColor(trait) }}
    />
  );
}

/** The portrait: a headline type and radar, then one coloured card per trait. */
export function PersonalityResult({
  latest,
  previous,
  reading,
  evidence,
  portraitOnly = false,
  compact = false,
}: PersonalityResultProps) {
  const { t } = useTranslation("personality");
  const { t: ty } = useTranslation("you");
  const scores = latest.scores;
  if (!scores) return null;

  const type = animalType(scores);
  const comparison = reading ? journalComparison(scores, reading.scores) : null;
  const highlights: Array<{ key: "closest" | "widest"; trait: Trait }> = [];
  if (comparison) {
    highlights.push({ key: "closest", trait: comparison.closest });
    if (comparison.widest) {
      highlights.push({ key: "widest", trait: comparison.widest });
    }
  }

  // Daily answers sit on the traits they have been asked about; the rest are
  // left out, not guessed.
  const choices = evidence ? choicePositions(evidence) : {};
  const hasChoices = Object.keys(choices).length > 0;
  const quoteCount = reading
    ? TRAITS.reduce(
        (sum, trait) => sum + (reading.quotes[trait]?.length ?? 0),
        0
      )
    : 0;

  return (
    <div className={compact ? "space-y-4" : "space-y-6 px-2 pt-2"}>
      {compact ? (
        <div>
          <p className="mb-2 font-display text-xl leading-[1.35]">
            {t(`type.names.${type.id}.blurb`)}
          </p>
          <p className="text-[13px] text-muted-foreground">
            {type.code} ·{" "}
            {type.letters
              .map(({ trait, pole }) => t(`type.poles.${trait}.${pole}`))
              .join(", ")}
          </p>
          <div className="my-[18px]">
            <PortraitRadar
              self={scores}
              journal={reading?.scores}
              last={previous?.scores}
              choices={hasChoices ? choices : null}
            />
          </div>
          <div className="flex flex-wrap items-center justify-evenly gap-2 text-[13px]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-[18px] border-t-[3px] border-lavender"
                aria-hidden
              />
              {ty("goals.testScore")}
            </span>
            {reading && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-[18px] border-t-2 border-dashed border-primary"
                  aria-hidden
                />
                {t("result.journal")}
              </span>
            )}
            {previous?.scores && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-[18px] border-t-2 border-dotted border-muted-foreground"
                  aria-hidden
                />
                {ty("goals.lastTest")}
              </span>
            )}
            {hasChoices && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="size-2 rotate-45 border-2 border-foreground"
                  aria-hidden
                />
                {t("result.choices")}
              </span>
            )}
          </div>
        </div>
      ) : (
        <ArchetypeHero
          self={scores}
          journal={reading?.scores ?? null}
          last={previous?.scores ?? null}
          choices={hasChoices ? choices : null}
        />
      )}

      {highlights.length > 0 && (
        <ul
          className={
            compact
              ? "space-y-1"
              : highlights.length > 1
                ? "grid grid-cols-2 gap-3"
                : "grid gap-3"
          }
        >
          {highlights.map(({ key, trait }) => (
            <li
              key={key}
              className={
                compact
                  ? "flex flex-wrap items-baseline gap-x-2 text-[13px] text-muted-foreground"
                  : "rounded-2xl border px-3.5 py-3"
              }
              style={
                compact
                  ? undefined
                  : {
                      borderColor: traitColor(trait, 0.4),
                      background: `linear-gradient(135deg, ${traitColor(trait, 0.18)}, transparent)`,
                    }
              }
            >
              <p className="text-xs text-muted-foreground">
                {t(`result.highlights.${key}`)}
              </p>
              <p
                className={
                  compact
                    ? "font-medium text-foreground"
                    : "mt-1 flex items-center gap-2 font-display text-[1.0625rem] text-foreground"
                }
              >
                {!compact && <TraitDot trait={trait} />}
                {t(`traits.${trait}.name`)}
              </p>
            </li>
          ))}
        </ul>
      )}

      <ul
        className={
          compact
            ? "divide-y divide-border border-t border-border"
            : "space-y-4"
        }
      >
        {TRAITS.map((trait) => {
          const self = scores[trait];
          const journal = reading ? reading.scores[trait] : null;
          const last = previous?.scores ? previous.scores[trait] : null;
          const gap = journal === null ? null : gapDirection(self, journal);
          const tone = band(self);
          const detail = level(self);
          const note = reading?.notes[trait];
          const choice = choices[trait] ?? null;
          const drift =
            evidence && choice !== null
              ? driftFromTest(evidence[trait], self)
              : null;
          const word =
            tone === "mid"
              ? t("result.balancedWord")
              : t(`traits.${trait}.${tone}`);

          return (
            <li
              key={trait}
              className={
                compact ? "py-3.5" : "rounded-3xl border px-4 pb-4 pt-4"
              }
              style={
                compact
                  ? undefined
                  : {
                      borderColor: traitColor(trait, 0.35),
                      background: `linear-gradient(160deg, ${traitColor(trait, 0.16)} 0%, transparent 70%)`,
                    }
              }
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3
                    className={cn(
                      "flex items-center gap-2 text-foreground",
                      compact
                        ? "text-base font-semibold"
                        : "font-display text-[1.1875rem]"
                    )}
                  >
                    {!compact && <TraitDot trait={trait} />}
                    {t(`traits.${trait}.name`)}
                  </h3>
                  {!compact && (
                    <p
                      className="mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium text-foreground"
                      style={{ background: traitColor(trait, 0.22) }}
                    >
                      {word}
                    </p>
                  )}
                </div>
                <p
                  aria-hidden="true"
                  className={
                    compact
                      ? "text-base tabular-nums text-foreground"
                      : "font-display text-[2.5rem] tabular-nums leading-none tracking-[-0.03em] text-foreground"
                  }
                >
                  {self}
                </p>
              </div>

              <div className={compact ? "mt-2" : "mt-4"}>
                <TraitTrack
                  trait={trait}
                  self={self}
                  journal={journal}
                  last={last}
                  choices={choice}
                  compact={compact}
                />
              </div>

              {compact &&
                (journal !== null || last !== null || choice !== null) && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {[
                      journal !== null && `${t("result.journal")} ${journal}`,
                      last !== null && `${ty("goals.lastTest")} ${last}`,
                      choice !== null && `${t("result.choices")} ${choice}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              <p
                className={
                  compact
                    ? "mt-2 text-sm leading-relaxed text-muted-foreground"
                    : "mt-3 font-display text-[1.0625rem] leading-relaxed text-foreground/85"
                }
              >
                {t(`result.bands.${trait}.${detail}`)}
              </p>
              {gap !== null && (
                <p className="mt-2 flex items-start gap-2 text-[0.9375rem] leading-relaxed text-foreground/75">
                  <span
                    aria-hidden="true"
                    className="mt-1.5 size-3 shrink-0 rounded-full border-[3px] border-foreground"
                  />
                  {t(`result.gap.${gap}`, {
                    trait: t(`traits.${trait}.name`),
                    adjective: t(`traits.${trait}.adjective`),
                  })}
                </p>
              )}
              {choice !== null && evidence && (
                <p className="mt-2 flex items-start gap-2 text-[0.9375rem] leading-relaxed text-foreground/75">
                  <span
                    aria-hidden="true"
                    className="mt-1.5 size-2.5 shrink-0 rotate-45 border-2 border-foreground"
                  />
                  <span>
                    {drift
                      ? ty(`choices.drift.${drift}`, {
                          word: t(
                            `traits.${trait}.${drift === "higher" ? "high" : "low"}`
                          ),
                        })
                      : ty("choices.same")}{" "}
                    <span className="text-muted-foreground">
                      {ty("choices.answers", { count: evidence[trait].count })}
                    </span>
                  </span>
                </p>
              )}
              {note && (
                <div
                  className="mt-3 border-l-2 pl-3 text-[0.875rem] leading-relaxed text-muted-foreground"
                  style={{ borderColor: traitColor(trait, 0.7) }}
                >
                  <p>
                    <span className="font-medium text-foreground/80">
                      {t("journal.noteLabel")}:
                    </span>{" "}
                    {note}
                  </p>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {quoteCount > 0 && !portraitOnly && (
        <Link
          to="/you/words"
          className="mx-auto flex w-fit items-center rounded-full border border-foreground/15 bg-background/60 px-4 py-2 text-sm text-foreground/85 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("words.open", { count: quoteCount })}
        </Link>
      )}
    </div>
  );
}
