import { memo, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import type { OneTimeTask } from "@/lib/db/types";
import TaskCheckbox from "@/components/tasks/task-checkbox";
import { Button } from "@/components/ui/button";
import { Folder } from "lucide-react";
import { PinToggle } from "@/components/tasks/pin-toggle";
import { MemoEditDialog } from "@/components/tasks/memo-edit-dialog";
import { ArchiveMemoDialog } from "@/components/tasks/archive-memo-dialog";
import { DeleteMemoDialog } from "@/components/tasks/delete-memo-dialog";
import { HOLD_ACTION_DELAY_MS } from "@/lib/constants";
import {
  formatDateShort,
  fromDateString,
  todayDateString,
} from "@/lib/time-utils";

function getDueDateDisplayLabel(
  dueDate: string,
  t: TFunction<"tasks">
): string {
  const due = fromDateString(dueDate);
  const dueMs = due.getTime();

  const today = fromDateString(todayDateString());
  const todayMs = today.getTime();

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayMs = yesterday.getTime();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowMs = tomorrow.getTime();

  if (dueMs < yesterdayMs) return t("memo.dueLabels.past");
  if (dueMs === yesterdayMs) return t("memo.dueLabels.yesterday");
  if (dueMs === todayMs) return t("memo.dueLabels.today");
  if (dueMs === tomorrowMs) return t("memo.dueLabels.tomorrow");
  return formatDateShort(due);
}

interface OneTimeTaskItemProps {
  task: OneTimeTask;
  isToday: boolean;
  onToggle: (task: OneTimeTask) => void;
  onDelete: (taskId: string) => void;
  onUpdate: (
    taskId: string,
    patch: Partial<Pick<OneTimeTask, "title" | "is_pinned" | "due_date">>
  ) => Promise<boolean>;
  onArchive?: (taskId: string) => void;
}

function OneTimeTaskItem({
  task,
  isToday,
  onToggle,
  onDelete,
  onUpdate,
  onArchive,
}: OneTimeTaskItemProps) {
  const { t } = useTranslation("tasks");
  const { t: tCommon } = useTranslation("common");
  const [editOpen, setEditOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [draftDueDate, setDraftDueDate] = useState<string | null>(
    task.due_date
  );
  const [saving, setSaving] = useState(false);

  const handleOpenEdit = (open: boolean) => {
    if (open) {
      setDraftTitle(task.title);
      setDraftDueDate(task.due_date);
      setArchiveConfirmOpen(false);
    }
    setEditOpen(open);
  };

  const handleSave = async () => {
    if (!draftTitle.trim()) return;
    setSaving(true);
    const success = await onUpdate(task.id, {
      title: draftTitle.trim(),
      due_date: draftDueDate || null,
    });
    if (success) setEditOpen(false);
    setSaving(false);
  };

  const handleDelete = () => {
    setDeleteConfirmOpen(true);
  };

  const handleDeleteConfirm = () => {
    setDeleteConfirmOpen(false);
    setEditOpen(false);
    onDelete(task.id);
  };

  const handleArchiveClick = () => {
    setArchiveConfirmOpen(true);
  };

  const handleArchiveConfirm = () => {
    setArchiveConfirmOpen(false);
    setEditOpen(false);
    onArchive?.(task.id);
  };

  const handleTogglePin = () => {
    void onUpdate(task.id, { is_pinned: !task.is_pinned });
  };

  const memoLongPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const memoLongPressFiredRef = useRef(false);
  const suppressNextMemoClickRef = useRef(false);

  useEffect(() => {
    return () => {
      if (memoLongPressTimerRef.current != null) {
        clearTimeout(memoLongPressTimerRef.current);
      }
    };
  }, []);

  const clearMemoLongPressTimer = () => {
    if (memoLongPressTimerRef.current != null) {
      clearTimeout(memoLongPressTimerRef.current);
      memoLongPressTimerRef.current = null;
    }
  };

  const handleMemoPointerDown = () => {
    if (!isToday) return;
    clearMemoLongPressTimer();
    memoLongPressFiredRef.current = false;
    memoLongPressTimerRef.current = setTimeout(() => {
      memoLongPressTimerRef.current = null;
      memoLongPressFiredRef.current = true;
      suppressNextMemoClickRef.current = true;
      handleTogglePin();
    }, HOLD_ACTION_DELAY_MS);
  };

  const handleMemoPointerUp = () => {
    clearMemoLongPressTimer();
  };

  const handleMemoPointerCancel = () => {
    clearMemoLongPressTimer();
  };

  const handleMemoClick = () => {
    if (!isToday) return;
    if (suppressNextMemoClickRef.current || memoLongPressFiredRef.current) {
      suppressNextMemoClickRef.current = false;
      memoLongPressFiredRef.current = false;
      return;
    }
    setEditOpen(true);
  };

  const isOverdue =
    !task.is_completed &&
    task.due_date !== null &&
    task.due_date !== undefined &&
    task.due_date < todayDateString();
  const dueDateDisplay = task.due_date
    ? isOverdue
      ? t("memo.overdue")
      : t("memo.due", { date: getDueDateDisplayLabel(task.due_date, t) })
    : null;

  return (
    <>
      <div className="flex items-center gap-2">
        <TaskCheckbox
          size="sm"
          className="relative size-[22px] min-h-[22px] min-w-[22px] border-line-strong after:absolute after:-inset-[11px]"
          isComplete={!!task.is_completed}
          isToday={isToday}
          onClick={() => onToggle(task)}
          title={
            task.is_pinned
              ? isToday
                ? task.is_completed
                  ? t("memo.pinnedMarkIncomplete")
                  : t("memo.pinnedMarkComplete")
                : t("memo.pinnedMemo")
              : undefined
          }
        />

        <div
          className="flex min-h-8 min-w-0 flex-1 cursor-pointer flex-col overflow-hidden rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={isToday ? handleMemoClick : undefined}
          onPointerDown={isToday ? handleMemoPointerDown : undefined}
          onPointerUp={isToday ? handleMemoPointerUp : undefined}
          onPointerLeave={isToday ? handleMemoPointerCancel : undefined}
          onPointerCancel={isToday ? handleMemoPointerCancel : undefined}
          onKeyDown={
            isToday
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setEditOpen(true);
                  }
                }
              : undefined
          }
          role={isToday ? "button" : undefined}
          tabIndex={isToday ? 0 : undefined}
        >
          <p
            className={`min-w-0 flex-1 whitespace-pre-wrap break-words px-2 py-1 text-left text-[0.9375rem] leading-snug ${
              task.is_completed ? "text-muted-foreground line-through" : ""
            }`}
          >
            {task.title}
            {dueDateDisplay ? (
              <span
                className={`ml-2 inline-block whitespace-nowrap text-xs ${
                  isOverdue
                    ? "font-medium text-terracotta-text"
                    : "text-muted-foreground"
                }`}
              >
                {dueDateDisplay}
              </span>
            ) : null}
          </p>
        </div>

        {isToday && onArchive && (
          <Button
            variant="ghost"
            size="iconRoundLg"
            className="shrink-0 text-primary"
            aria-label={t("memo.archive")}
            onClick={handleArchiveClick}
          >
            <Folder className="size-4" aria-hidden />
          </Button>
        )}
        <PinToggle
          pinned={!!task.is_pinned}
          onToggle={isToday ? handleTogglePin : undefined}
          pinLabel={t("memo.pin")}
          unpinLabel={t("memo.unpin")}
          pinnedLabel={t("memo.pinnedMemo")}
        />
      </div>

      <MemoEditDialog
        open={editOpen}
        onOpenChange={handleOpenEdit}
        title={draftTitle}
        onTitleChange={setDraftTitle}
        dueDate={draftDueDate}
        onDueDateChange={setDraftDueDate}
        onConfirm={handleSave}
        onDelete={handleDelete}
        onArchive={handleArchiveClick}
        confirmLabel={tCommon("save")}
        confirmDisabled={saving || !draftTitle.trim()}
      />

      <ArchiveMemoDialog
        open={archiveConfirmOpen}
        memoId={task.id}
        memoTitle={task.title}
        onOpenChange={setArchiveConfirmOpen}
        onArchived={handleArchiveConfirm}
      />

      <DeleteMemoDialog
        open={deleteConfirmOpen}
        memoId={task.id}
        memoTitle={task.title}
        onOpenChange={setDeleteConfirmOpen}
        onDeleted={handleDeleteConfirm}
      />
    </>
  );
}

export default memo(OneTimeTaskItem);
