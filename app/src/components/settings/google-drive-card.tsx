import { useEffect, useState } from "react";
import { Cloud, Copy, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  SettingsActionRow,
  SettingsGroup,
  SettingsValueRow,
} from "./settings-list";
import {
  copyMediaToDrive,
  driveStatus,
  startDrive,
  type CopyProgress,
} from "@/lib/drive/migrate";

export function GoogleDriveCard() {
  const { t } = useTranslation("settings");
  const [connected, setConnected] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<CopyProgress | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void driveStatus()
      .then((result) => {
        if (active) setConnected(result.connected);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  // The endpoint is intentionally owner-only. Don't expose this experimental
  // integration to other accounts or unset local development servers.
  if (connected === null) return null;
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setFailed(false);
    try {
      await action();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <SettingsGroup
      id="google-drive"
      title={t("drive.title")}
      footer={t("drive.description")}
    >
      <SettingsValueRow
        label={t("drive.status")}
        value={t(connected ? "drive.connected" : "drive.disconnected")}
      />
      <SettingsActionRow
        icon={Cloud}
        label={t(connected ? "drive.reconnect" : "drive.connect")}
        disabled={busy}
        onClick={() =>
          void run(async () => {
            const { url } = await startDrive();
            const target = new URL(url);
            if (
              target.origin !== "https://accounts.google.com" ||
              target.pathname !== "/o/oauth2/v2/auth"
            )
              throw new Error("Unexpected Google authorization URL");
            window.location.assign(url);
          })
        }
      />
      <SettingsActionRow
        icon={RefreshCw}
        label={t("drive.refresh")}
        disabled={busy}
        onClick={() =>
          void run(async () => {
            setConnected((await driveStatus()).connected);
          })
        }
      />
      {connected && (
        <SettingsActionRow
          icon={Copy}
          label={t("drive.copy")}
          hint={t("drive.copyHint")}
          busy={busy}
          disabled={busy}
          onClick={() =>
            void run(async () => {
              setProgress(null);
              setProgress(await copyMediaToDrive(setProgress));
            })
          }
        />
      )}
      <div
        className="space-y-1 px-4 py-3 text-xs text-muted-foreground"
        role="status"
        aria-live="polite"
      >
        {progress && <p>{t("drive.progress", { ...progress })}</p>}
        {progress &&
          progress.verified === progress.total &&
          !busy &&
          !failed && <p>{t("drive.verified")}</p>}
        {failed && <p className="text-destructive">{t("drive.failed")}</p>}
        {new URLSearchParams(window.location.search).get("drive") ===
          "failed" && (
          <p className="text-destructive">{t("drive.authFailed")}</p>
        )}
      </div>
    </SettingsGroup>
  );
}
