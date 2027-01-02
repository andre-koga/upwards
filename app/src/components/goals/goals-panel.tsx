import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { Calendar, Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDismiss,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  RingMark,
  SproutMark,
  type GoalTier,
} from "@/components/ui/keepsake-art";
import { getActiveLocaleTag } from "@/lib/i18n";
import {
  todayDateString,
  fromDateString,
  formatDateShort,
  toDateString,
} from "@/lib/time-utils";
import {
  useGoalsState,
  getGoalTier,
  toggleGoalDone,
  toggleGoalFocus,
  saveGoalItem,
  deleteGoalItem,
  markPeriodWelcomed,
  connections,
  contributions,
  canPlant,
  type GoalItem,
} from "@/lib/goals/goals-store";
import { GoalCelebrationDialog } from "./goal-milestones";
import { Nursery, Plant } from "./garden";
import "./goal-hierarchy.css";

const tiers: GoalTier[] = ["month", "year", "long"];
const limit = { month: 4, year: 8, long: 5 };
function monthLabel(key: string, style: "long" | "short" = "long") {
  const label = fromDateString(key + "-01").toLocaleDateString(
    getActiveLocaleTag(),
    { month: style }
  );
  return label.charAt(0).toLocaleUpperCase() + label.slice(1);
}
function glow(g: GoalItem) {
  let seed = 0;
  for (const ch of g.period + g.name)
    seed = (Math.imul(seed, 31) + ch.codePointAt(0)!) >>> 0;
  return { "--glow": 12 + ((seed >>> 8) % 77) + "%" } as CSSProperties;
}
type Sheet =
  | "calendar"
  | "detail"
  | "edit"
  | "history"
  | "celebrate"
  | "welcome"
  | "delete"
  | null;
export function GoalsPanel() {
  const { t } = useTranslation("you");
  const { goals, focusId, welcomedPeriods, ready = true } = useGoalsState();
  const today = todayDateString(),
    current = today.slice(0, 7);
  const [month, setMonth] = useState(current);
  const [view, setView] = useState<GoalTier>("month");
  const year = month.slice(0, 4),
    period = view === "long" ? "long" : view === "year" ? year : month;
  const [picker, setPicker] = useState(+year);
  const [years, setYears] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const checkedWelcome = useRef(false);
  useEffect(() => {
    if (!ready || checkedWelcome.current) return;
    checkedWelcome.current = true;
    if (today.endsWith("-01") && !welcomedPeriods.includes(current))
      setSheet("welcome");
  }, [ready, today, current, welcomedPeriods]);
  const [selected, setSelected] = useState<string>();
  const goal = goals.find((g) => g.id === selected);
  const [error, setError] = useState(false);
  const [writeError, setWriteError] = useState(false);
  const [saving, setSaving] = useState(false);
  const run = (action: () => Promise<unknown>) => {
    setWriteError(false);
    void action().catch(() => setWriteError(true));
  };
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const suppress = useRef(0);
  const isCurrent = (key: string) =>
    key === "long" || key === current || key === current.slice(0, 4);
  const active = goals.filter((g) => g.period === period && !g.done).length;
  const focusable = (g: GoalItem) => g.period === current && !g.done;
  const list = goals
    .filter((g) => g.period === period && (view !== "long" || !g.done))
    .sort((a, b) => Number(!!a.done) - Number(!!b.done));
  const focus = list.find((g) => g.id === focusId && focusable(g));
  const rest = list.filter((g) => g !== focus);
  const dreams = goals.filter((g) => g.period === "long" && g.done);
  const title =
    view === "long"
      ? t("goals.longTerm")
      : view === "year"
        ? year
        : monthLabel(month);
  const first = Math.min(
    2020,
    ...goals
      .filter((g) => g.period !== "long")
      .map((g) => Number(g.period.slice(0, 4)))
  );
  function close() {
    if (sheet === "welcome")
      void markPeriodWelcomed(current).catch(() => setWriteError(true));
    setSheet(null);
    setError(false);
  }
  function choose(key: string) {
    if (key >= first + "-01" && key <= current) {
      setMonth(key);
      close();
    }
  }
  function jump(y: number) {
    const key = y + month.slice(4);
    choose(key > current ? current : key);
  }
  function step(offset: number) {
    if (sheet || view === "long") return;
    if (view === "year") {
      if (+year + offset <= +current.slice(0, 4)) jump(+year + offset);
      return;
    }
    const d = fromDateString(month + "-01");
    d.setMonth(d.getMonth() + offset);
    choose(toDateString(d).slice(0, 7));
  }
  function open(g: GoalItem) {
    setSelected(g.id);
    setSheet("detail");
  }
  function complete(g: GoalItem) {
    run(async () => {
      const next = await toggleGoalDone(g.id);
      setSelected(g.id);
      setSheet(next?.done ? "celebrate" : null);
    });
  }
  function check(g: GoalItem) {
    return (
      <Button
        type="button"
        variant="bare"
        className="goal-node-check"
        aria-pressed={!!g.done}
        aria-label={t(g.done ? "goals.reopenGoal" : "goals.completeGoal", {
          name: g.name,
        })}
        onClick={() => complete(g)}
      >
        <span className="check">
          <Check />
        </span>
      </Button>
    );
  }
  function notes(g: GoalItem) {
    return g.details?.trim() ? (
      <span className="goal-inline-details">{g.details}</span>
    ) : null;
  }
  function card(g: GoalItem) {
    const tier = getGoalTier(g),
      done = g.done ? " is-done" : "";
    const art = <Plant goal={g} goals={goals} />;
    const achievement = g.done && (
      <small className="goal-achieved">
        {t(tier === "long" ? "garden.fulfilled" : "garden.achieved")}
        {g.completedOn
          ? " · " + formatDateShort(fromDateString(g.completedOn))
          : ""}
      </small>
    );
    if (tier === "month")
      return (
        <li key={g.id} className={"monthly-goal-row" + done}>
          {check(g)}
          <Button
            variant="bare"
            className="monthly-goal-title"
            onClick={() => open(g)}
          >
            <strong>{g.name}</strong>
            {notes(g)}
          </Button>
          {focusable(g) ? (
            <Button
              variant="bare"
              className="pin-goal"
              aria-label={t("goals.focusButton", { name: g.name })}
              onClick={() => run(() => toggleGoalFocus(g.id))}
            >
              {art}
            </Button>
          ) : (
            art
          )}
        </li>
      );
    return (
      <li key={g.id}>
        <Button
          variant="bare"
          className={
            (tier === "year" ? "year-milestone" : "lifelong-dream") + done
          }
          style={glow(g)}
          onClick={() => open(g)}
        >
          {art}
          <span
            className={tier === "year" ? "year-card-copy" : "dream-card-copy"}
          >
            <strong>{g.name}</strong>
            {achievement}
            {tier === "long" && notes(g)}
          </span>
          {tier === "year" && notes(g)}
        </Button>
      </li>
    );
  }
  function modal(label: string, children: ReactNode) {
    return (
      <Dialog
        open
        onOpenChange={(v) => {
          if (!v) close();
        }}
      >
        <DialogContent
          key={sheet}
          size="sm"
          className="garden"
          aria-describedby={undefined}
        >
          <DialogDismiss />
          <DialogTitle className="pr-8">{label}</DialogTitle>
          {children}
          {writeError && <p role="alert">{t("goals.form.persistFailed")}</p>}
        </DialogContent>
      </Dialog>
    );
  }
  function editor() {
    const welcome = sheet === "welcome",
      jan = current.endsWith("-01");
    const fields = (key: string, prefix: string, label: string) => {
      const tier = getGoalTier({ period: key });
      const full =
        isCurrent(key) &&
        goals.filter((g) => g.period === key && !g.done).length >= limit[tier];
      return (
        <div className="grid gap-3">
          <label>
            {label}
            <Input
              name={prefix + "name"}
              required={!welcome || !jan}
              defaultValue={goal?.name}
            />
          </label>
          <label>
            {t("garden.details")}
            <textarea
              name={prefix + "details"}
              className="mt-1 block w-full rounded-xl bg-background p-3 text-base"
              rows={welcome ? 2 : 5}
              defaultValue={goal?.details}
            />
          </label>
          <Nursery tier={tier} goal={goal} field={prefix + "plant"} />
          {!goal && (
            <p className={"goal-planning-tip" + (full ? " is-caution" : "")}>
              {t("garden.tip." + tier)}
            </p>
          )}
        </div>
      );
    };
    return modal(
      welcome
        ? t(jan ? "goals.welcome.helloYear" : "goals.welcome.helloMonth", {
            year,
            month: title,
          })
        : goal
          ? t("goals.form.editTitle")
          : t(view === "long" ? "garden.newDream" : "goals.form.newTitle"),
      <form
        className="grid gap-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (saving) return;
          const data = new FormData(e.currentTarget);
          const field = (key: string) => String(data.get(key) ?? "").trim();
          async function save(key: string, prefix: string) {
            if (!field(prefix + "name")) return false;
            return !!(await saveGoalItem({
              id: goal?.id,
              period: key,
              name: field(prefix + "name"),
              details: field(prefix + "details"),
              plant: field(prefix + "plant"),
            }));
          }
          setSaving(true);
          try {
            const savedYear = welcome && jan && (await save(year, "year-"));
            if ((await save(period, "")) || savedYear) close();
            else setError(true);
          } catch {
            setWriteError(true);
          } finally {
            setSaving(false);
          }
        }}
      >
        {welcome ? (
          <>
            <img
              src={jan ? "/welcome-0.svg" : "/welcome-1.svg"}
              alt=""
              className="w-full rounded-xl"
            />
            <p>{t("goals.welcome.prompt")}</p>
          </>
        ) : (
          <small>
            {title}
            {view === "month" ? " " + year : ""}
          </small>
        )}
        {welcome &&
          jan &&
          fields(year, "year-", t("goals.welcome.thisYearLabel"))}
        {fields(
          period,
          "",
          welcome
            ? t("goals.welcome.inMonthLabel", { month: title })
            : t(view === "long" ? "garden.dream" : "goals.form.goalLabel")
        )}
        {error && <p role="alert">{t("goals.form.saveFailed")}</p>}
        <Button type="submit" disabled={saving}>
          {t(
            welcome && jan
              ? "goals.welcome.saveBoth"
              : view === "long"
                ? "garden.saveDream"
                : "goals.form.save"
          )}
        </Button>
        {welcome && (
          <Button variant="ghost" type="button" onClick={close}>
            {t("goals.welcome.later")}
          </Button>
        )}
        {goal && (
          <Button
            type="button"
            variant="destructiveOutline"
            onClick={() => setSheet("delete")}
          >
            {t("goals.form.delete")}
          </Button>
        )}
      </form>
    );
  }
  function calendar() {
    const last = Number(current.slice(0, 4));
    return modal(
      t(view === "year" ? "garden.pickYear" : "garden.pickMonth"),
      <>
        {view === "month" && (
          <div className="line">
            <Button
              variant="ghost"
              disabled={years || picker <= first}
              aria-label={t("garden.back")}
              onClick={() => setPicker(picker - 1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="ghost"
              className="font-display text-2xl"
              onClick={() => setYears(!years)}
            >
              {picker}
            </Button>
            <Button
              variant="ghost"
              disabled={years || picker >= last}
              aria-label={t("garden.forward")}
              onClick={() => setPicker(picker + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
        <div className="grid grid-cols-3 gap-2">
          {years
            ? Array.from({ length: last - first + 1 }, (_, i) => first + i).map(
                (y) => (
                  <Button
                    key={y}
                    variant={picker === y ? "default" : "ghost"}
                    onClick={() => {
                      if (view === "year") jump(y);
                      else {
                        setPicker(y);
                        setYears(false);
                      }
                    }}
                  >
                    {y}
                  </Button>
                )
              )
            : Array.from(
                { length: 12 },
                (_, i) => picker + "-" + String(i + 1).padStart(2, "0")
              ).map((key) => (
                <Button
                  key={key}
                  variant={key === month ? "default" : "ghost"}
                  disabled={key > current}
                  onClick={() => choose(key)}
                >
                  {monthLabel(key, "short")}
                </Button>
              ))}
        </div>
        <Button variant="link" onClick={() => choose(current)}>
          {t(view === "year" ? "goals.thisYear" : "goals.thisMonth")}
        </Button>
      </>
    );
  }
  function detail(g: GoalItem) {
    const tier = getGoalTier(g),
      children = contributions(goals, g);
    return modal(
      t("garden.label." + tier),
      <div className={"goal-detail-sheet tier-" + tier}>
        <Plant goal={g} goals={goals} />
        <span className="kicker">
          {tier === "month"
            ? monthLabel(g.period) + " " + g.period.slice(0, 4)
            : tier === "year"
              ? g.period
              : t("goals.longTerm")}
        </span>
        <h2>{g.name}</h2>
        {g.done && (
          <span className="goal-achieved">
            {t(tier === "long" ? "garden.fulfilled" : "garden.achieved")}
            {g.completedOn
              ? " · " + formatDateShort(fromDateString(g.completedOn))
              : ""}
          </span>
        )}
        {g.details && (
          <div className="goal-detail-text">
            <p>{g.details}</p>
          </div>
        )}
        {children.length > 0 && (
          <div className="goal-detail-text">
            <h3>{t("garden.from")}</h3>
            {children.map((c) => (
              <p key={c.id}>{c.name}</p>
            ))}
          </div>
        )}
        {g.done && connections(g).length > 0 && (
          <p>
            {t("garden.growing")} ·{" "}
            {goals
              .filter((x) => connections(g).includes(x.id))
              .map((x) => x.name)
              .join(" · ")}
          </p>
        )}
        {goals.some((x) => canPlant(g, x)) && (
          <Button variant="secondary" onClick={() => setSheet("celebrate")}>
            {t(
              connections(g).length
                ? "garden.manage"
                : tier === "month"
                  ? "garden.linkYear"
                  : "garden.linkDream"
            )}
          </Button>
        )}
        <div className="goal-detail-actions">
          {focusable(g) && (
            <Button
              variant="secondary"
              onClick={() => {
                run(async () => {
                  await toggleGoalFocus(g.id);
                  close();
                });
              }}
            >
              {t(focusId === g.id ? "garden.unfocus" : "garden.feature")}
            </Button>
          )}
          <Button variant="secondary" onClick={() => complete(g)}>
            {t(
              g.done
                ? tier === "long"
                  ? "goals.form.reopenDream"
                  : "garden.reopen"
                : "garden.finish." + tier
            )}
          </Button>
          <Button variant="link" onClick={() => setSheet("edit")}>
            {t("goals.form.editTitle")}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="garden">
      <div
        className="goal-horizons"
        onKeyDown={(e) => {
          if (
            !e.altKey &&
            !e.metaKey &&
            !e.ctrlKey &&
            (e.key === "ArrowLeft" || e.key === "ArrowRight")
          ) {
            e.preventDefault();
            step(e.key === "ArrowLeft" ? -1 : 1);
          }
        }}
        onPointerDown={(e) => {
          if (e.isPrimary && e.button === 0)
            drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        }}
        onPointerCancel={() => (drag.current = null)}
        onPointerUp={(e) => {
          const p = drag.current;
          drag.current = null;
          if (!p || p.id !== e.pointerId) return;
          const dx = e.clientX - p.x;
          if (
            Math.abs(dx) >= 70 &&
            Math.abs(dx) > 1.35 * Math.abs(e.clientY - p.y)
          ) {
            suppress.current = Date.now() + 300;
            step(dx > 0 ? -1 : 1);
          }
        }}
        onClickCapture={(e) => {
          if (e.detail && Date.now() < suppress.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        <div
          className="goal-view-switch"
          role="group"
          aria-label={t("garden.horizons")}
        >
          {tiers.map((k) => (
            <Button
              variant="bare"
              key={k}
              className={"goal-view-tab tier-" + k}
              aria-pressed={view === k}
              onClick={() => setView(k)}
            >
              {t(k === "long" ? "garden.dreams" : "goals." + k)}
              {k === "year" && view !== "year" ? " · " + year : ""}
            </Button>
          ))}
        </div>
        <section className={"goal-horizon tier-" + view}>
          <div className="goal-horizon-head">
            <div className="line">
              <div className="goal-period-heading">
                <span className="kicker">
                  <RingMark
                    rings={view === "month" ? 1 : view === "year" ? 2 : 3}
                  />
                  {t(
                    view === "long"
                      ? "goals.northStar"
                      : view === "year"
                        ? "garden.yearly"
                        : month === current
                          ? "goals.thisMonth"
                          : "garden.monthly"
                  )}
                </span>
                <h1 aria-live="polite">{title}</h1>
              </div>
              <div className="goal-horizon-actions">
                {view !== "long" ? (
                  <Button
                    variant="bare"
                    className="goal-calendar-trigger"
                    aria-label={t(
                      view === "year" ? "garden.pickYear" : "garden.pickMonth"
                    )}
                    onClick={() => {
                      setPicker(+year);
                      setYears(view === "year");
                      setSheet("calendar");
                    }}
                  >
                    <Calendar className="icon" />
                  </Button>
                ) : (
                  dreams.length > 0 && (
                    <Button
                      variant="bare"
                      className="goal-history-button"
                      onClick={() => setSheet("history")}
                    >
                      {t("garden.fulfilled")}
                    </Button>
                  )
                )}
                <Button
                  variant="bare"
                  className="goal-add"
                  aria-label={t("goals.addFor", { period: title })}
                  onClick={() => {
                    setSelected(undefined);
                    setSheet("edit");
                  }}
                >
                  <Plus className="icon" />
                </Button>
              </div>
            </div>
          </div>
          {view !== "long" && (
            <div className="goal-month-guidance">
              <p className="goal-guidance">{t("garden.guide." + view)}</p>
              {period !== (view === "year" ? current.slice(0, 4) : current) && (
                <Button
                  variant="link"
                  className="goal-return"
                  onClick={() => choose(current)}
                >
                  {t(view === "year" ? "goals.thisYear" : "goals.thisMonth")}
                </Button>
              )}
            </div>
          )}
          {isCurrent(period) && active > limit[view] && (
            <p role="status" className="goal-load-nudge">
              {t("garden.tip." + view)}
            </p>
          )}
          {focus && (
            <div className="featured-goal">
              <div className="featured-top">
                <span className="kicker">
                  <SproutMark className="icon" />
                  {t("goals.inFocus")}
                </span>
                {check(focus)}
              </div>
              <Button
                variant="bare"
                className="featured-body"
                onClick={() => open(focus)}
              >
                <span className="featured-copy">
                  <strong>{focus.name}</strong>
                </span>
                <Plant goal={focus} goals={goals} />
                {notes(focus)}
              </Button>
            </div>
          )}
          {rest.length > 0 && (
            <ul
              className={
                {
                  month: "monthly-goals",
                  year: "year-milestones",
                  long: "dream-postcards",
                }[view]
              }
            >
              {rest.map(card)}
            </ul>
          )}
          {!list.length && (
            <p className="goal-layer-empty">{t("garden.empty." + view)}</p>
          )}
        </section>
      </div>
      {writeError && !sheet && (
        <p role="alert">{t("goals.form.persistFailed")}</p>
      )}
      {(sheet === "edit" || sheet === "welcome") && editor()}
      {sheet === "detail" && goal && detail(goal)}
      {sheet === "calendar" && calendar()}
      {sheet === "history" &&
        modal(
          t("garden.fulfilled"),
          <ul className="dream-postcards">{dreams.map(card)}</ul>
        )}
      {sheet === "delete" &&
        goal &&
        modal(
          t("goals.form.delete"),
          <>
            <p>{goal.name}</p>
            <Button
              variant="destructive"
              onClick={() => {
                run(async () => {
                  await deleteGoalItem(goal.id);
                  close();
                });
              }}
            >
              {t("goals.form.delete")}
            </Button>
          </>
        )}
      {sheet === "celebrate" && goal && (
        <GoalCelebrationDialog goal={goal} allGoals={goals} onClose={close} />
      )}
    </div>
  );
}
