import { useTranslation } from "react-i18next";
import { Folder, StickyNote } from "lucide-react";
import type { Activity } from "@/lib/db/types";
import { Button } from "@/components/ui/button";
import ActivityGroupsDrawer from "./activity-groups-drawer";

interface TodayQuickActionsProps {
  projectsOpen: boolean;
  setProjectsOpen: (open: boolean) => void;
  currentDate: Date;
  currentActivityId: string | null;
  activities: Activity[];
  getActivityDrawerElapsedMs: (activityId: string) => number;
  onStartActivity: (activityId: string) => void | Promise<void>;
  onStopActivity: () => void | Promise<void>;
  onAddManualActivityPeriod: (payload: {
    activityId: string;
    dateString: string;
    startIso: string;
    endIso: string;
    note: string | null;
  }) => Promise<void>;
  onOpenMemos: () => void;
  onTasksDataChanged?: () => void;
}
export default function TodayQuickActions({
  projectsOpen,
  setProjectsOpen,
  currentDate,
  currentActivityId,
  activities,
  getActivityDrawerElapsedMs,
  onStartActivity,
  onStopActivity,
  onAddManualActivityPeriod,
  onOpenMemos,
  onTasksDataChanged,
}: TodayQuickActionsProps) {
  const { t } = useTranslation("nav");

  return (
    <div className="today-dock">
      <ActivityGroupsDrawer
        open={projectsOpen}
        setOpen={setProjectsOpen}
        currentActivityId={currentActivityId}
        activities={activities}
        getActivityDrawerElapsedMs={getActivityDrawerElapsedMs}
        onStartActivity={onStartActivity}
        onStopActivity={onStopActivity}
        initialDate={currentDate}
        onAddManualEntry={onAddManualActivityPeriod}
        onTasksDataChanged={onTasksDataChanged}
        floating={false}
        triggerTitle={t("openProjects")}
        triggerIcon={Folder}
        triggerVariant="ghost"
        triggerLabel={t("projectsLabel")}
        triggerClassName="px-4 text-primary shadow-none"
      />
      <Button
        variant="ghost"
        onClick={onOpenMemos}
        aria-haspopup="dialog"
        className="gap-2 rounded-full px-4 font-semibold text-primary"
      >
        <StickyNote aria-hidden />
        {t("memosLabel")}
      </Button>
    </div>
  );
}
