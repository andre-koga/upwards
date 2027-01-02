import { useRef, useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { SproutMark, type GoalTier } from "@/components/ui/keepsake-art";
import {
  canPlant,
  connections,
  contributions,
  getGoalTier,
  toggleConnection,
  type GoalItem,
} from "@/lib/goals/goals-store";
import { plants, stages, plantArt } from "./plants.js";

function plantName(g: GoalItem) {
  const choices = plants[getGoalTier(g)];
  return g.plant && choices.includes(g.plant) ? g.plant : choices[0];
}
// Only fixed botanical drawings enter the image URL. User text stays in React.
function Drawing({ name, stage }: { name: string; stage: number }) {
  const { t } = useTranslation("you");
  return (
    <img
      draggable={false}
      alt={t("garden.species." + name)}
      className="growth"
      src={
        "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent(plantArt(name, stage))
      }
    />
  );
}
export function Plant({ goal, goals }: { goal: GoalItem; goals: GoalItem[] }) {
  const tier = getGoalTier(goal),
    count = contributions(goals, goal).length;
  return (
    <Drawing
      name={plantName(goal)}
      stage={goal.done ? stages[tier] : Math.min(count, stages[tier])}
    />
  );
}
export function Nursery({
  tier,
  goal,
  field = "plant",
}: {
  tier: GoalTier;
  goal?: GoalItem;
  field?: string;
}) {
  const { t } = useTranslation("you");
  return (
    <fieldset className="nursery">
      <legend>{t("garden.choose")}</legend>
      <div>
        {plants[tier].map((name) => (
          <label key={name}>
            <input
              type="radio"
              name={field}
              value={name}
              defaultChecked={
                name === (goal ? plantName(goal) : plants[tier][0])
              }
            />
            <span className="contents" aria-hidden>
              <Drawing name={name} stage={stages[tier]} />
            </span>
            {t("garden.species." + name)}
          </label>
        ))}
      </div>
      <small>{t("garden.growth." + tier)}</small>
    </fieldset>
  );
}
export function Planting({
  goal,
  goals,
}: {
  goal: GoalItem;
  goals: GoalItem[];
}) {
  const { t } = useTranslation("you");
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const [over, setOver] = useState<string>();
  const targets = goals.filter((g) => canPlant(goal, g));
  const [changed, setChanged] = useState<string>();
  const [error, setError] = useState(false);
  if (!targets.length) return null;
  function toggle(id: string) {
    setError(false);
    void toggleConnection(goal.id, id)
      .then(() => setChanged(id))
      .catch(() => setError(true));
  }
  function hit(e: PointerEvent) {
    return document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("[data-bed]")?.dataset.bed;
  }
  function reset(e: PointerEvent<HTMLSpanElement>) {
    drag.current = null;
    e.currentTarget.style.transform = "";
    e.currentTarget.classList.remove("dragging");
    setOver(undefined);
  }
  return (
    <div className="planting">
      {error && <p role="alert">{t("goals.form.persistFailed")}</p>}
      <span
        aria-hidden
        className="seed"
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
          e.currentTarget.classList.add("dragging");
        }}
        onPointerMove={(e) => {
          const p = drag.current;
          if (!p || p.id !== e.pointerId) return;
          e.currentTarget.style.transform = `translate(${e.clientX - p.x}px,${e.clientY - p.y}px) rotate(-12deg)`;
          setOver(hit(e));
        }}
        onPointerCancel={reset}
        onLostPointerCapture={reset}
        onPointerUp={(e) => {
          if (drag.current?.id !== e.pointerId) return;
          const id = hit(e);
          reset(e);
          if (id) toggle(id);
        }}
      >
        <SproutMark className="icon" />
      </span>
      <p>{t("garden.connect." + getGoalTier(goal))}</p>
      <div className="beds">
        {targets.map((g) => (
          <Button
            type="button"
            variant="bare"
            data-bed={g.id}
            key={g.id}
            aria-pressed={connections(goal).includes(g.id)}
            className={
              "bed " +
              (over === g.id ? "receiving" : "") +
              (changed === g.id ? "just-planted" : "")
            }
            onClick={() => toggle(g.id)}
          >
            <Plant goals={goals} goal={g} />
            <span>{g.name}</span>
          </Button>
        ))}
      </div>
    </div>
  );
}
