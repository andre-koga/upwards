import { useEffect, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { todayDateString } from "@/lib/time-utils";
import type { GoalTier } from "@/components/ui/keepsake-art";

export interface GoalItem {
  id: string;
  /** "YYYY-MM" for monthly, "YYYY" for yearly, or "long" for North star dreams. */
  period: string;
  name: string;
  details?: string;
  plant?: string;
  parentId?: string | null;
  activityId?: string | null;
  done?: boolean;
  parentIds?: string[];
  /** "YYYY-MM-DD" when completed, used to surface milestone banners & Journal breaks. */
  completedOn?: string | null;
}

interface GoalsState {
  goals: GoalItem[];
  focusId: string | null;
  welcomedPeriods: string[];
}

const STORAGE_KEY = "upwards-goals-v1";
const listeners = new Set<() => void>();

function readState(): GoalsState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { goals: [], focusId: null, welcomedPeriods: [] };
    const parsed = JSON.parse(raw) as Partial<GoalsState>;
    return {
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      focusId: typeof parsed.focusId === "string" ? parsed.focusId : null,
      welcomedPeriods: Array.isArray(parsed.welcomedPeriods)
        ? parsed.welcomedPeriods
        : [],
    };
  } catch {
    return { goals: [], focusId: null, welcomedPeriods: [] };
  }
}

function writeState(next: GoalsState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage quota failures */
  }
  listeners.forEach((fn) => fn());
}

export function getGoalTier(goal: Pick<GoalItem, "period">): GoalTier {
  if (goal.period === "long") return "long";
  return goal.period.length === 4 ? "year" : "month";
}

export function isMonthlyGoal(goal: Pick<GoalItem, "period">): boolean {
  return goal.period.length === 7;
}

export function goalAppliesToDate(
  goal: Pick<GoalItem, "period">,
  dateStr: string
): boolean {
  return goal.period === "long" || dateStr.startsWith(goal.period);
}

export function countActiveGoals(goals: GoalItem[], period: string): number {
  return goals.filter((g) => g.period === period && !g.done).length;
}

export interface GoalBranch {
  goal: GoalItem;
  children: GoalBranch[];
}

/** Keep current-period goals connected, including completed parents of current goals. */
export function getCurrentGoalBranches(
  goals: GoalItem[],
  month: string
): GoalBranch[] {
  const year = month.slice(0, 4);
  const current = goals.filter(
    (g) =>
      g.period === month ||
      g.period === year ||
      (g.period === "long" &&
        (!g.done ||
          goals.some((c) => c.period === year && c.parentId === g.id)))
  );
  const nodes = new Map(
    current.map((goal) => [goal.id, { goal, children: [] as GoalBranch[] }])
  );
  const roots: GoalBranch[] = [];
  for (const node of nodes.values()) {
    const parent = node.goal.parentId
      ? nodes.get(node.goal.parentId)
      : undefined;
    if (
      parent &&
      ((parent.goal.period === "long" && node.goal.period === year) ||
        (parent.goal.period === year && node.goal.period === month))
    ) {
      parent.children.push(node);
    } else roots.push(node);
  }
  const order = (g: GoalItem) =>
    g.period === "long" ? 0 : g.period === year ? 1 : 2;
  return roots.sort((a, b) => order(a.goal) - order(b.goal));
}

export function getGoalHistory(
  goals: GoalItem[],
  tier: GoalTier,
  month: string
): GoalItem[] {
  return goals
    .filter(
      (g) =>
        getGoalTier(g) === tier &&
        (tier === "long"
          ? g.done
          : g.period !== (tier === "year" ? month.slice(0, 4) : month))
    )
    .sort(
      (a, b) =>
        b.period.localeCompare(a.period) ||
        (b.completedOn ?? "").localeCompare(a.completedOn ?? "")
    );
}

export function saveGoalItem(input: {
  id?: string;
  period: string;
  name: string;
  details?: string;
  plant?: string;
  parentId?: string | null;
  activityId?: string | null;
}): GoalItem | null {
  const trimmed = input.name.trim();
  if (!trimmed) return null;
  const state = readState();
  if (input.id) {
    const existing = state.goals.find((g) => g.id === input.id);
    if (!existing) return null;
    existing.name = trimmed;
    existing.details = input.details?.trim() ?? existing.details;
    existing.plant = input.plant ?? existing.plant;
    if (input.parentId !== undefined)
      existing.parentId = input.parentId || null;
    if (input.activityId !== undefined)
      existing.activityId = input.activityId || null;
    writeState(state);
    return existing;
  }
  const created: GoalItem = {
    id: uuidv4(),
    period: input.period,
    name: trimmed,
    details: input.details?.trim(),
    plant: input.plant,
    parentId: input.parentId || null,
    activityId: input.activityId || null,
    done: false,
    completedOn: null,
  };
  state.goals.push(created);
  const currentMonth = todayDateString().slice(0, 7);
  const currentFocus = state.goals.find((g) => g.id === state.focusId);
  if (
    (!currentFocus ||
      currentFocus.done ||
      currentFocus.period !== currentMonth) &&
    created.period === currentMonth
  ) {
    state.focusId = created.id;
  }
  writeState(state);
  return created;
}

export function toggleGoalDone(id: string): GoalItem | null {
  const state = readState();
  const goal = state.goals.find((g) => g.id === id);
  if (!goal) return null;
  goal.done = !goal.done;
  if (goal.done && state.focusId === id) state.focusId = null;
  if (!goal.done) {
    goal.parentIds = [];
    goal.parentId = null;
  }
  goal.completedOn = goal.done ? todayDateString() : null;
  writeState(state);
  return goal;
}

export function deleteGoalItem(id: string): void {
  const state = readState();
  state.goals = state.goals
    .filter((g) => g.id !== id)
    .map((g) => ({
      ...g,
      parentId: g.parentId === id ? null : g.parentId,
      parentIds: g.parentIds?.filter((p) => p !== id),
    }));
  if (state.focusId === id) state.focusId = null;
  writeState(state);
}

export function toggleGoalFocus(id: string): void {
  const state = readState();
  const goal = state.goals.find((g) => g.id === id);
  if (!goal || goal.done || !isMonthlyGoal(goal)) return;
  state.focusId = state.focusId === id ? null : id;
  writeState(state);
}

export function markPeriodWelcomed(period: string): void {
  const state = readState();
  if (state.welcomedPeriods.includes(period)) return;
  state.welcomedPeriods.push(period);
  writeState(state);
}

export function useGoalsState(): GoalsState {
  const [state, setState] = useState<GoalsState>(() => readState());
  useEffect(() => {
    const sync = () => setState(readState());
    listeners.add(sync);
    window.addEventListener("storage", sync);
    return () => {
      listeners.delete(sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return state;
}

export function getGoalsAchievedOn(
  goals: GoalItem[],
  dateStr: string
): GoalItem[] {
  return goals.filter((g) => g.done && g.completedOn === dateStr);
}

export function getGoalLineage(goals: GoalItem[], goal: GoalItem): string[] {
  const chain: string[] = [];
  let cursor = goal.parentId
    ? goals.find((g) => g.id === goal.parentId)
    : undefined;
  while (cursor && chain.length < 3) {
    chain.push(cursor.name);
    cursor = cursor.parentId
      ? goals.find((g) => g.id === cursor!.parentId)
      : undefined;
  }
  return chain;
}

export function connections(g: GoalItem) {
  return g.parentIds ?? (g.parentId ? [g.parentId] : []);
}
export function canPlant(g: GoalItem, target: GoalItem) {
  return (
    !!g.done &&
    g.period !== "long" &&
    target.period === (isMonthlyGoal(g) ? g.period.slice(0, 4) : "long") &&
    (!target.done || connections(g).includes(target.id))
  );
}
export function contributions(goals: GoalItem[], target: GoalItem) {
  return goals.filter((g) => g.done && connections(g).includes(target.id));
}
export function toggleConnection(id: string, targetId: string) {
  const state = readState(),
    g = state.goals.find((x) => x.id === id),
    target = state.goals.find((x) => x.id === targetId);
  if (!g || !target || !canPlant(g, target)) return;
  const ids = new Set(connections(g));
  if (ids.has(targetId)) ids.delete(targetId);
  else ids.add(targetId);
  g.parentIds = [...ids];
  g.parentId = null;
  writeState(state);
}
