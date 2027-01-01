import { useCallback, useLayoutEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { GoalsPanel } from "@/components/goals/goals-panel";
import { JournalReadingPanel } from "@/components/you/journal-reading-panel";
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
}: {
  title: string;
  subtitle?: string | null;
  children: ReactNode;
}) {
  const masthead = subtitle != null;
  return (
    <div className="relative isolate space-y-6 px-2 pb-24 pt-4 md:p-4 md:pb-24 [&>h1+*]:!mt-0 [&>header+*]:!mt-0">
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
      ) : (
        <h1 className="sr-only">{title}</h1>
      )}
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

/**
 * You: goals take the lead (North star dreams → Year chapter tiles → Month
 * action checklist with exclusive Today focus), and the personality portrait
 * sits cleanly at the bottom as its own calm section.
 */
export default function YouPage() {
  const { t } = useTranslation("you");
  const { t: tp } = useTranslation("personality");
  const range = useLookBackRange();
  const { data, reload } = usePersonality();
  const { data: daily } = useDailyQuestion();
  const [testing, setTesting] = useState<PersonalitySitting | null>(null);
  const [confirmRetake, setConfirmRetake] = useState(false);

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

  return (
    <YouLayout title={t("title")} subtitle={isYouMode ? subtitle : null}>
      {!isYouMode && (
        <div className="mx-auto max-w-2xl pb-4">
          <h1 className="font-display text-[2.375rem] font-medium leading-[1.1] tracking-[-0.035em] text-foreground">
            {t("title")}
          </h1>
          <GoalsPanel />
        </div>
      )}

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
          {!isYouMode && (
            <div className="flex items-end justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.13em] text-muted-foreground">
                  {t("goals.portraitSection")}
                </span>
                <h2 className="font-display text-[1.625rem] font-medium leading-tight tracking-[-0.02em]">
                  {t("goals.portraitHeading")}
                </h2>
              </div>
              <Button asChild variant="ghost" size="sm" className="text-primary">
                <Link to="/you/types">{tp("types.open")}</Link>
              </Button>
            </div>
          )}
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
          {!isYouMode && (
            <JournalReadingPanel
              reading={data?.reading ?? null}
              hasTest
              range={range}
              onRangeChange={setLookBackRange}
              onSaved={reload}
            />
          )}
        </section>
      )}

      {latest && (
        <footer className="px-4 pt-2 text-center text-xs leading-relaxed text-muted-foreground">
          <p>{tp("funDisclaimer")}</p>
        </footer>
      )}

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
    </YouLayout>
  );
}
