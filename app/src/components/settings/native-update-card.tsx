import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogDescription,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  SettingsActionRow,
  SettingsGroup,
  SettingsValueRow,
} from "./settings-list";
import {
  checkNativeUpdate,
  installNativeUpdate,
  restartNativeApp,
  useNativeUpdateState,
} from "@/lib/platform/native-updates";

export function NativeUpdatePrompt() {
  const { t } = useTranslation("settings");
  const { status, version } = useNativeUpdateState();
  const [dismissed, setDismissed] = useState<string | null>(null);
  useEffect(() => {
    void checkNativeUpdate();
  }, []);
  const open =
    (status === "available" ||
      status === "installing" ||
      status === "installed" ||
      status === "error") &&
    Boolean(version) &&
    dismissed !== version;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && status !== "installing") setDismissed(version ?? null);
      }}
    >
      <DialogContent
        size="sm"
        onEscapeKeyDown={(event) => {
          if (status === "installing") event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (status === "installing") event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("nativeUpdate." + status, { version })}</DialogTitle>
          <DialogDescription>{t("nativeUpdate.description")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={status === "installing"}
            onClick={() => setDismissed(version ?? null)}
          >
            {t("nativeUpdate.later")}
          </Button>
          <Button
            disabled={status === "installing"}
            onClick={() =>
              void (status === "installed"
                ? restartNativeApp()
                : status === "error"
                  ? checkNativeUpdate()
                  : installNativeUpdate())
            }
          >
            {t(
              status === "installed"
                ? "nativeUpdate.restart"
                : status === "error"
                  ? "nativeUpdate.check"
                  : status === "installing"
                    ? "nativeUpdate.installing"
                    : "nativeUpdate.install"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function NativeUpdateCard() {
  const { t } = useTranslation("settings");
  const { status, version } = useNativeUpdateState();
  if (status === "disabled" || status === "idle") return null;
  const working = status === "checking" || status === "installing";
  return (
    <SettingsGroup
      title={t("nativeUpdate.title")}
      footer={t("nativeUpdate.description")}
    >
      <SettingsValueRow
        label={t("nativeUpdate.status")}
        value={t("nativeUpdate." + status, { version })}
      />
      <SettingsActionRow
        icon={RefreshCw}
        label={t(
          status === "installed"
            ? "nativeUpdate.restart"
            : status === "available"
              ? "nativeUpdate.install"
              : "nativeUpdate.check"
        )}
        disabled={working}
        busy={working}
        onClick={() =>
          void (status === "installed"
            ? restartNativeApp()
            : status === "available"
              ? installNativeUpdate()
              : checkNativeUpdate())
        }
      />
    </SettingsGroup>
  );
}
