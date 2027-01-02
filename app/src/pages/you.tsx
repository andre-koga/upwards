import { useCallback, useLayoutEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { GoalsPanel } from "@/components/goals/goals-panel";
import { JournalReadingPanel } from "@/components/you/journal-reading-panel";
import {
  PortraitCard,
  PortraitTypesGallery,
} from "@/components/you/portrait-card";
import { animalType } from "@/lib/personality/animal-type";
import { PersonalityResult } from "@/components/you/personality-result";
import { PersonalityTest } from "@/components/you/personality-test";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDismiss,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { isYouMode } from "@/lib/app-mode";
import { useDailyQuestion } from "@/hooks/use-daily-question";
import { usePersonality } from "@/hooks/use-personality";
import {
  setLookBackRange,
  useLookBackRange,
} from "@/lib/personality/look-back";
import type { PersonalitySitting } from "@/lib/db/types";
import { logError } from "@/lib/error-utils";
import { ITEM_COUNT } from "@/lib/personality/items";
import { countAnswered } from "@/lib/personality/scoring";
import { startSitting } from "@/lib/personality/store";
import { scrollAppToTop } from "@/lib/scroll-app-to-top";
import { formatDateShort } from "@/lib/time-utils";

function YouLayout({
  title,
  subtitle,
  children,
  overview = false,
}: {
  title: string;
  subtitle?: string | null;
  overview?: boolean;
  children: ReactNode;
}) {
  const masthead = subtitle != null;
  return (
    <div
      className={cn(
        "library-page relative isolate",
        overview
          ? "!max-w-[720px]"
          : "space-y-6 [&>h1+*]:!mt-0 [&>header+*]:!mt-0"
      )}
    >
      {masthead ? (
        <header className="flex flex-col items-center px-4 pb-0 pt-6 text-center">
          <h1 className="font-display text-[2.5rem] font-medium leading-[1.1] tracking-[-0.02em]">
            {title}
          </h1>
          {subtitle ? (
            <>
              <span
                aria-hidden="true"
                className="my-4 h-px w-10 bg-foreground/25"
              />
              <p className="max-w-[19rem] font-display text-[1.0625rem] italic leading-relaxed text-muted-foreground">
                {subtitle}
              </p>
            </>
          ) : null}
        </header>
      ) : !overview ? (
        <h1 className="sr-only">{title}</h1>
      ) : null}
      {children}
    </div>
  );
}

function CenteredScreen({
  labelledBy,
  children,
}: {
  labelledBy: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      className="fixed inset-x-0 bottom-[var(--app-tab-bar-h,0px)] top-[var(--ios-status-shield,0px)] overflow-y-auto"
    >
      <div className="mx-auto flex min-h-full max-w-[20rem] flex-col items-center justify-center px-4 py-8 text-center">
        {children}
      </div>
    </section>
  );
}

function ResumePrompt({
  centered,
  title,
  left,
  action,
  onResume,
}: {
  centered: boolean;
  title: string;
  left: string;
  action: string;
  onResume: () => void;
}) {
  const body = (
    <>
      <h2
        id="resume-test"
        className="font-display text-[1.375rem] italic leading-snug text-foreground/85"
      >
        {title}
      </h2>
      <p className="mt-2 text-[0.9375rem] text-muted-foreground">{left}</p>
      <Button type="button" className="mt-4 rounded-full" onClick={onResume}>
        {action}
      </Button>
    </>
  );
  if (centered) {
    return <CenteredScreen labelledBy="resume-test">{body}</CenteredScreen>;
  }
  return (
    <section
      aria-labelledby="resume-test"
      className="mx-auto flex max-w-[20rem] flex-col items-center px-4 pt-4 text-center"
    >
      {body}
    </section>
  );
}

export default function YouPage() {
  const { search } = useLocation();
  const { t } = useTranslation("you");
  if (isYouMode || new URLSearchParams(search).has("portrait"))
    return <PortraitPage />;
  return (
    <YouLayout title={t("title")} overview>
      <GoalsPanel />
    </YouLayout>
  );
}
function PortraitPage() {
  const { t } = useTranslation("you");
  const { t: tp } = useTranslation("personality");
  const range = useLookBackRange();
  const { data, reload } = usePersonality();
  const { data: daily } = useDailyQuestion();
  const [testing, setTesting] = useState<PersonalitySitting | null>(null);
  const [confirmRetake, setConfirmRetake] = useState(false);
  const [portraitOpen, setPortraitOpen] = useState(false);
  const [typesOpen, setTypesOpen] = useState(false);

  useLayoutEffect(() => {
    scrollAppToTop();
  }, []);

  const begin = useCallback(async () => {
    try {
      setTesting(await startSitting());
      scrollAppToTop();
    } catch (err) {
      logError("Starting the personality test", err);
    }
  }, []);

  const leaveTest = useCallback(() => {
    setTesting(null);
    reload();
  }, [reload]);

  const handleSaved = useCallback(
    (sitting: PersonalitySitting) => {
      if (sitting.completed_at) {
        setTesting(null);
        scrollAppToTop();
        reload();
      } else {
        setTesting(sitting);
      }
    },
    [reload]
  );

  if (testing) {
    return (
      <YouLayout title={t("title")}>
        <PersonalityTest
          key={testing.id}
          sitting={testing}
          onSaved={handleSaved}
          onLeave={leaveTest}
          onDiscarded={leaveTest}
        />
      </YouLayout>
    );
  }

  const latest = data?.completed[0] ?? null;
  const previous = data?.completed[1] ?? null;
  const current = data?.current ?? null;

  const subtitle = latest
    ? [
        latest.completed_at
          ? tp("result.takenOn", {
              date: formatDateShort(new Date(latest.completed_at)),
            })
          : null,
        tp("result.basedOn"),
        data?.reading
          ? tp("result.journalPill", { count: data.reading.days_read })
          : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : null;

  const resumeTest = () => {
    if (!current) return;
    setPortraitOpen(false);
    setTesting(current);
    scrollAppToTop();
  };
  const retakeDialog = (
    <AlertDialog open={confirmRetake} onOpenChange={setConfirmRetake}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{tp("test.retakeTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {tp("test.retakeBody")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{tp("test.cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={() => void begin()}>
            {tp("test.retakeConfirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
  if (!isYouMode) {
    return (
      <YouLayout title={t("title")} overview>
        <Button variant="ghost" asChild>
          <Link to="/settings">← {t("garden.settings")}</Link>
        </Button>
        <section className="mt-4" aria-labelledby="you-portrait">
          <div className="mb-3.5 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-[0.13em] text-primary">
                {t("goals.portraitSection")}
              </span>
              <h2
                id="you-portrait"
                className="mt-0.5 font-display text-[clamp(24px,6.2vw,28px)] font-medium leading-tight tracking-[-0.02em]"
              >
                {t("goals.portraitHeading")}
              </h2>
            </div>
            <Button
              type="button"
              variant="ghost"
              aria-haspopup="dialog"
              className="h-11 shrink-0 px-2 text-sm font-semibold text-primary"
              onClick={() => setTypesOpen(true)}
            >
              {t("goals.allTypes")}
            </Button>
          </div>
          {latest?.scores ? (
            <PortraitCard
              scores={latest.scores}
              onOpen={() => setPortraitOpen(true)}
            />
          ) : null}
          {current && (
            <ResumePrompt
              centered={false}
              title={tp("test.resumeTitle")}
              left={tp("test.resumeLeft", {
                count: ITEM_COUNT - countAnswered(current.answers),
              })}
              action={tp("test.resume")}
              onResume={resumeTest}
            />
          )}
          {data && !latest?.scores && !current && (
            <div className="rounded-[18px] border border-border bg-card p-4">
              <p className="font-display text-xl leading-snug">
                {t("empty.heading")}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {t("empty.body")}
              </p>
              <Button
                type="button"
                className="mt-4 rounded-full"
                onClick={() => void begin()}
              >
                {tp("test.start")}
              </Button>
            </div>
          )}
          {latest?.scores && (
            <Dialog open={portraitOpen} onOpenChange={setPortraitOpen}>
              <DialogContent panel>
                <DialogDismiss />
                <DialogTitle>
                  {tp(`type.names.${animalType(latest.scores).id}.name`)} ·{" "}
                  {t("goals.portraitHeading")}
                </DialogTitle>
                <PersonalityResult
                  latest={latest}
                  previous={previous}
                  reading={data?.reading ?? null}
                  evidence={daily?.evidence ?? null}
                  compact
                />
                <JournalReadingPanel
                  reading={data?.reading ?? null}
                  hasTest
                  range={range}
                  onRangeChange={setLookBackRange}
                  onSaved={reload}
                />
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {!current && (
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-full"
                      onClick={() => {
                        setPortraitOpen(false);
                        setConfirmRetake(true);
                      }}
                    >
                      {tp("test.retake")}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    aria-haspopup="dialog"
                    className="rounded-full text-primary"
                    onClick={() => {
                      setPortraitOpen(false);
                      setTypesOpen(true);
                    }}
                  >
                    {tp("types.open")}
                  </Button>
                </div>
                <p className="text-center text-xs leading-relaxed text-muted-foreground">
                  {tp("funDisclaimer")}
                </p>
              </DialogContent>
            </Dialog>
          )}
        </section>
        <Dialog open={typesOpen} onOpenChange={setTypesOpen}>
          <DialogContent panel>
            <DialogDismiss />
            <DialogTitle>{tp("types.title")}</DialogTitle>
            <PortraitTypesGallery scores={latest?.scores ?? null} />
            <Button
              asChild
              variant="ghost"
              className="justify-start rounded-full text-primary"
            >
              <Link to="/you/types">{t("goals.typeDetails")}</Link>
            </Button>
          </DialogContent>
        </Dialog>
        {retakeDialog}
      </YouLayout>
    );
  }

  return (
    <YouLayout title={t("title")} subtitle={subtitle}>
      {current && (
        <ResumePrompt
          centered={!latest && isYouMode}
          title={tp("test.resumeTitle")}
          left={tp("test.resumeLeft", {
            count: ITEM_COUNT - countAnswered(current.answers),
          })}
          action={tp("test.resume")}
          onResume={() => {
            setTesting(current);
            scrollAppToTop();
          }}
        />
      )}

      {data && !latest && !current && (
        <section className="mx-auto max-w-2xl border-t border-border pt-6">
          <span className="text-[11px] font-bold uppercase tracking-[0.13em] text-muted-foreground">
            {t("goals.portraitSection")}
          </span>
          <h2
            id="you-empty"
            className="mt-1 font-display text-[1.625rem] font-medium leading-snug tracking-[-0.02em] text-foreground"
          >
            {t("empty.heading")}
          </h2>
          <p className="mt-2 font-display text-[1.0625rem] leading-relaxed text-muted-foreground">
            {t("empty.body")}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {tp("test.intro")}
          </p>
          <Button
            type="button"
            className="mt-5 rounded-full"
            onClick={() => void begin()}
          >
            {tp("test.start")}
          </Button>
        </section>
      )}

      {latest && (
        <section className="mx-auto max-w-2xl space-y-4 border-t border-border pt-7">
          <div className="rounded-3xl border border-border bg-card p-4">
            <PersonalityResult
              latest={latest}
              previous={previous}
              reading={data?.reading ?? null}
              evidence={daily?.evidence ?? null}
              portraitOnly={isYouMode}
            />
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {!current && (
              <Button
                type="button"
                variant="outline"
                className="rounded-full"
                onClick={() => setConfirmRetake(true)}
              >
                {tp("test.retake")}
              </Button>
            )}
            {isYouMode && (
              <Button asChild variant="outline" className="rounded-full">
                <Link to="/you/types">{tp("types.open")}</Link>
              </Button>
            )}
          </div>
        </section>
      )}

      {latest && (
        <footer className="px-4 pt-2 text-center text-xs leading-relaxed text-muted-foreground">
          <p>{tp("funDisclaimer")}</p>
        </footer>
      )}

      {retakeDialog}
    </YouLayout>
  );
}
