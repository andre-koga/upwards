import { getActiveLocaleTag } from "@/lib/i18n";
import { fromDateString } from "@/lib/time-utils";
import { CatalogSuggestions } from "@/components/journal/catalog-suggestions";
import { StoredPhoto } from "./stored-photo";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ImagePlus, Loader2, Trash2, Video, X } from "lucide-react";
import {
  FormCharacterCount,
  FormControlButton,
  FormDialog,
  FormDialogActions,
  FormField,
  FormStack,
  FormTextareaField,
} from "@/components/forms";
import { getFirstEmoji } from "@/lib/emoji-utils";
import {
  JournalPhotoUploadError,
  JournalVideoUploadError,
  deleteJournalPhoto,
  uploadJournalPhoto,
  uploadJournalVideo,
} from "@/lib/journal";
import {
  clearJournalEditSessionDraft,
  getJournalEditSessionDraft,
  setJournalEditSessionDraft,
} from "@/lib/dialog-session-drafts";

const TITLE_LIMIT = 30;
const TEXT_LIMIT = 300;
const MAX_PHOTOS = 8;

interface JournalEditDialogProps {
  open: boolean;
  initialEmoji: string;
  initialTitle: string;
  initialText: string;
  initialVideoPath: string;
  initialPhotoPaths: string[];
  placeNames: string[];
  onEditPlaces: () => void;
  entryDate: string;
  canUploadVideo: boolean;
  /** The daily clip is opt-in; when off the editor offers photos only. */
  clipEnabled: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (values: {
    emoji: string;
    title: string;
    text: string;
    videoPath: string;
    photoPaths: string[];
  }) => void | Promise<boolean | null | undefined>;
}

export default function JournalEditDialog({
  open,
  initialEmoji,
  initialTitle,
  initialText,
  initialVideoPath,
  initialPhotoPaths,
  entryDate,
  placeNames,
  onEditPlaces,
  canUploadVideo,
  clipEnabled,
  onOpenChange,
  onSave,
}: JournalEditDialogProps) {
  const { t } = useTranslation("journal");
  const { t: tCommon } = useTranslation("common");
  const [emoji, setEmoji] = useState(initialEmoji);
  const [title, setTitle] = useState(initialTitle);
  const [text, setText] = useState(initialText);
  const [videoPath, setVideoPath] = useState(initialVideoPath);
  const [photoPaths, setPhotoPaths] = useState<string[]>(initialPhotoPaths);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const prevOpenRef = useRef(open);
  const closeReasonRef = useRef<"save" | "cancel" | null>(null);
  /** Journal day this form session is for; used as stash key on dismiss. */
  const [sessionEntryDate, setSessionEntryDate] = useState(entryDate);
  /** Photo paths when this edit session opened; used to detect removals and orphans. */
  const [initialPhotoPathsSnapshot, setInitialPhotoPathsSnapshot] =
    useState(initialPhotoPaths);

  // Only initialize fields when the dialog transitions from closed → open.
  // Running this whenever initial* props change would reset whatever the user
  // has already typed if a background save updates those props mid-session.
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setSessionEntryDate(entryDate);
      const draft = getJournalEditSessionDraft(entryDate);
      if (draft) {
        setEmoji(draft.emoji);
        setTitle(draft.title);
        setText(draft.text);
        setVideoPath(draft.videoPath);
        setPhotoPaths(draft.photoPaths);
        setInitialPhotoPathsSnapshot(draft.photoPaths);
      } else {
        setEmoji(initialEmoji);
        setTitle(initialTitle);
        setText(initialText);
        setVideoPath(initialVideoPath);
        setPhotoPaths(initialPhotoPaths);
        setInitialPhotoPathsSnapshot(initialPhotoPaths);
      }
      setUploadError(null);
    }
  }

  useEffect(() => {
    if (prevOpenRef.current && !open) {
      if (
        closeReasonRef.current === "save" ||
        closeReasonRef.current === "cancel"
      ) {
        closeReasonRef.current = null;
      } else {
        setJournalEditSessionDraft(sessionEntryDate, {
          emoji,
          title,
          text,
          videoPath,
          photoPaths,
        });
      }
    }
    prevOpenRef.current = open;
  }, [open, emoji, title, text, videoPath, photoPaths, sessionEntryDate]);

  const deleteOrphanedUploads = (currentPhotoPaths: string[]) => {
    const orphanedPaths = currentPhotoPaths.filter(
      (path) => !initialPhotoPathsSnapshot.includes(path)
    );
    if (orphanedPaths.length === 0) return;
    void Promise.all(
      orphanedPaths.map((path) =>
        deleteJournalPhoto(path).catch(() => undefined)
      )
    );
  };

  const pending = useRef(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const handleSave = async () => {
    if (pending.current) return;
    pending.current = true;
    setSaveFailed(false);
    try {
      const result = onSave({
        emoji: getFirstEmoji(emoji),
        title: title.trim(),
        text: text.trim(),
        videoPath: videoPath.trim(),
        photoPaths,
      });
      if (result) {
        const saved = await result;
        if (saved === null) setSaveFailed(true);
        if (saved === false || saved === null) return;
      }
      closeReasonRef.current = "save";
      clearJournalEditSessionDraft(sessionEntryDate);
      onOpenChange(false);
    } catch {
      setSaveFailed(true);
    } finally {
      pending.current = false;
    }
  };

  const handleVideoFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    setUploadingVideo(true);
    try {
      const path = await uploadJournalVideo(file, entryDate);
      setVideoPath(path);
    } catch (error) {
      let message = t("upload.videoFailed");
      if (error instanceof JournalVideoUploadError) {
        message = error.code ? t(`upload.clip.${error.code}`) : error.message;
      } else if (error instanceof Error) {
        message = error.message;
      }
      setUploadError(message);
    } finally {
      setUploadingVideo(false);
      const input = event.target;
      if (input) input.value = "";
    }
  };

  const handlePhotoFilesChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;

    setUploadError(null);
    setUploadingPhotos(true);

    try {
      // Determine how many slots remain
      const currentCount = photoPaths.length;
      const remaining = MAX_PHOTOS - currentCount;
      const filesToUpload = files.slice(0, remaining);

      if (filesToUpload.length === 0) {
        setUploadError(t("upload.maxPhotos", { count: MAX_PHOTOS }));
        return;
      }

      const results = await Promise.allSettled(
        filesToUpload.map((file) => uploadJournalPhoto(file, entryDate))
      );

      const newPaths: string[] = [];
      const errors: string[] = [];
      for (const result of results) {
        if (result.status === "fulfilled") {
          newPaths.push(result.value);
        } else {
          const err = result.reason;
          if (err instanceof JournalPhotoUploadError) {
            errors.push(err.message);
          } else {
            errors.push(t("upload.photoFailed"));
          }
        }
      }

      if (newPaths.length > 0) {
        setPhotoPaths((prev) => [...prev, ...newPaths]);
      }
      if (errors.length > 0) {
        setUploadError(errors[0]);
      }
    } finally {
      setUploadingPhotos(false);
      const input = event.target;
      if (input) input.value = "";
    }
  };

  const removePhoto = (index: number) => {
    setUploadError(null);
    const path = photoPaths[index];
    if (!path) return;
    setPhotoPaths((prev) => prev.filter((_, i) => i !== index));
    if (!initialPhotoPathsSnapshot.includes(path)) {
      void deleteJournalPhoto(path).catch(() => undefined);
    }
  };

  const photoCount = photoPaths.length;
  const canAddMorePhotos = photoCount < MAX_PHOTOS;

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={fromDateString(entryDate).toLocaleDateString(
        getActiveLocaleTag(),
        { month: "short", day: "numeric" }
      )}
    >
      <FormStack>
        <div className="grid grid-cols-[60px_minmax(0,1fr)] items-start gap-[10px]">
          <label className="grid gap-1.5 text-[13px] font-bold">
            {t("emojiField")}
            <input
              type="text"
              value={emoji}
              onChange={(e) => setEmoji(getFirstEmoji(e.target.value))}
              placeholder="🙂"
              className="h-12 w-full rounded-xl border border-line-strong/30 bg-card text-center text-2xl placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </label>

          <FormField
            id="journal-title"
            label={t("shortTitle")}

            value={title}
            maxLength={TITLE_LIMIT}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("titlePlaceholder")}
            message={
              <FormCharacterCount current={title.length} max={TITLE_LIMIT} />
            }
          />
        </div>
        <FormTextareaField
          id="journal-reflection"
          label={t("shortJournal")}

          value={text}
          maxLength={TEXT_LIMIT}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("reflectionPlaceholder")}
          rows={4}
          className="font-display text-[21px] leading-[1.42]"
          message={
            <FormCharacterCount current={text.length} max={TEXT_LIMIT} />
          }
        />
        <div className="grid gap-1.5">
          <span className="text-[13px] font-bold">{t("locations.title")}</span>
          <FormControlButton
            onClick={onEditPlaces}
            aria-haspopup="dialog"
            className="h-auto min-h-12 justify-start whitespace-normal border-line-strong/30 bg-card text-left"
          >
            {placeNames.length ? placeNames.join(" · ") : t("addLocations")}
          </FormControlButton>
        </div>
        {open && (
          <CatalogSuggestions
            text={text}
            onChange={setText}
            limit={TEXT_LIMIT}
            fieldId="journal-reflection"
          />
        )}

        <div className="space-y-2">
          {uploadError ? (
            <p className="text-xs text-destructive">{uploadError}</p>
          ) : null}

          {canUploadVideo && (
            <>
              {clipEnabled ? (
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={handleVideoFileChange}
                />
              ) : null}
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handlePhotoFilesChange}
              />
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-2">
                <strong className="text-lg">
                  {t("photosHeading")} · {photoCount}/{MAX_PHOTOS}
                </strong>
                <FormControlButton
                  className="w-auto shrink-0 border-0 bg-transparent px-3 text-primary [&_svg]:text-primary"
                  onClick={() => photoInputRef.current?.click()}
                  disabled={
                    uploadingVideo || uploadingPhotos || !canAddMorePhotos
                  }
                  title={
                    !canAddMorePhotos
                      ? t("upload.maxPhotosReached", { count: MAX_PHOTOS })
                      : photoCount > 0
                        ? t("upload.photoCount", {
                            current: photoCount,
                            max: MAX_PHOTOS,
                          })
                        : t("upload.addPhotos")
                  }
                  aria-label={
                    !canAddMorePhotos
                      ? t("upload.maxPhotosReached", { count: MAX_PHOTOS })
                      : photoCount > 0
                        ? t("upload.photoCount", {
                            current: photoCount,
                            max: MAX_PHOTOS,
                          })
                        : t("upload.addPhotos")
                  }
                >
                  {uploadingPhotos ? (
                    <Loader2 className="animate-spin" aria-hidden />
                  ) : (
                    <ImagePlus aria-hidden />
                  )}
                  {t("upload.addPhotos")}
                </FormControlButton>
              </div>

              {photoPaths.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {photoPaths.map((path, index) => {
                    return (
                      <div key={path} className="relative h-20 w-20 shrink-0">
                        <StoredPhoto
                          path={path}
                          alt={t("upload.photoAlt", { index: index + 1 })}
                          className="h-full w-full rounded-md object-cover"
                          fallback={
                            <div className="flex h-full w-full items-center justify-center rounded-md bg-muted text-xs text-muted-foreground">
                              {index + 1}
                            </div>
                          }
                        />
                        <button
                          type="button"
                          onClick={() => removePhoto(index)}
                          className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow"
                          title={t("upload.removePhoto", { index: index + 1 })}
                          aria-label={t("upload.removePhoto", {
                            index: index + 1,
                          })}
                        >
                          <X className="h-2.5 w-2.5" aria-hidden />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              {clipEnabled && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-2">
                  <strong className="mr-auto text-lg">
                    {t("clipHeading")}
                  </strong>
                  {clipEnabled && videoPath.trim().length > 0 ? (
                    <FormControlButton
                      className="w-10 shrink-0 justify-center px-0 text-destructive"
                      onClick={() => {
                        setUploadError(null);
                        setVideoPath("");
                      }}
                      title={t("upload.removeVideo")}
                      aria-label={t("upload.removeVideo")}
                    >
                      <Trash2 aria-hidden />
                    </FormControlButton>
                  ) : null}
                  {clipEnabled ? (
                    <FormControlButton
                      className="w-auto shrink-0 border-0 bg-transparent px-3 text-primary [&_svg]:text-primary"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingVideo || uploadingPhotos}
                      title={
                        videoPath.trim().length > 0
                          ? t("upload.replaceVideo")
                          : t("upload.addVideo")
                      }
                    >
                      {uploadingVideo ? (
                        <Loader2 className="animate-spin" aria-hidden />
                      ) : (
                        <Video aria-hidden />
                      )}
                      {videoPath.trim().length > 0
                        ? t("upload.replaceVideo")
                        : t("upload.addVideo")}
                    </FormControlButton>
                  ) : null}
                </div>
              )}
            </>
          )}
        </div>
      </FormStack>

      {saveFailed && <p role="alert">{t("archive.editError")}</p>}
      <FormDialogActions
        onConfirm={handleSave}
        confirmLabel={tCommon("save")}
        secondaryAction={{
          label: tCommon("cancel"),
          onClick: () => {
            closeReasonRef.current = "cancel";
            clearJournalEditSessionDraft(sessionEntryDate);
            deleteOrphanedUploads(photoPaths);
            onOpenChange(false);
          },
        }}
      />
    </FormDialog>
  );
}
