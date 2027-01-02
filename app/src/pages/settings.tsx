import { useLayoutEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { fold } from "@/lib/journal/catalog";
import { Search, AppWindow, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AppPageShell } from "@/components/layout/app-page-shell";
import { GeneralSettingsGroup } from "@/components/settings/appearance-card";
import { HolidaysCard } from "@/components/settings/holidays-card";
import { PrivacyOptInsCard } from "@/components/settings/privacy-opt-ins-card";
import { AuthCard } from "@/components/settings/auth-card";
import { AppRefreshActions } from "@/components/pwa/app-refresh-actions";
import { SyncCard } from "@/components/settings/sync-card";
import { AiCard } from "@/components/settings/ai-card";
import { isNativeBuild } from "@/lib/platform/native";
import { GoogleDriveCard } from "@/components/settings/google-drive-card";
import { BackupCard } from "@/components/settings/backup-card";
import { NativeUpdateCard } from "@/components/settings/native-update-card";
import { AboutCard } from "@/components/settings/navigation-cards";
import {
  SettingsActionRow,
  SettingsGroup,
} from "@/components/settings/settings-list";
import { FULL_APP_URL, isYouMode } from "@/lib/app-mode";
import { useIsGuest } from "@/lib/guest";
import { useAuth } from "@/lib/use-auth";

export default function SettingsPage() {
  const { t } = useTranslation("settings");
  const { t: ty } = useTranslation("you");
  const { isSupabaseConfigured, isAuthed } = useAuth();
  const guest = useIsGuest();
  const buildLabel = import.meta.env.VITE_APP_BUILD_TIMESTAMP ?? "dev";
  const randomPhrase = import.meta.env.VITE_APP_RANDOM_PHRASE ?? "hey there!";
  const { hash } = useLocation();
  const [query, setQuery] = useState("");
  const categories = [
    {
      id: "journal",
      items: [
        {
          keys: [
            "optIns",
            "filmAudio",
            "preferences",
            "darkMode",
            "locationShort",
          ],
          node: !isYouMode && <PrivacyOptInsCard />,
        },
        {
          keys: ["ai"],
          node: isSupabaseConfigured && !isYouMode && <AiCard />,
        },
      ],
    },
    {
      id: "general",
      items: [
        {
          keys: ["appearance", "language", "screenEdges"],
          node: <GeneralSettingsGroup />,
        },
        { keys: ["holidays"], node: !isYouMode && <HolidaysCard /> },
      ],
    },
    {
      id: "account",
      items: [
        {
          keys: ["portrait"],
          node: !isYouMode && (
            <SettingsGroup title={ty("goals.portraitSection")}>
              <SettingsActionRow
                to="/you?portrait=1"
                icon={UserRound}
                label={ty("goals.portraitHeading")}
              />
            </SettingsGroup>
          ),
        },
        { keys: ["auth"], node: isSupabaseConfigured && <AuthCard /> },
        { keys: ["sync", "syncIssues"], node: !guest && <SyncCard /> },
      ],
    },
    {
      id: "storage",
      items: [
        {
          keys: ["drive"],
          node: isAuthed && !isYouMode && !isNativeBuild && <GoogleDriveCard />,
        },
        { keys: ["backup"], node: !isYouMode && <BackupCard /> },
      ],
    },
    {
      id: "about",
      items: [
        {
          keys: ["fullApp"],
          node: isYouMode && (
            <SettingsGroup title={t("fullApp.title")}>
              <SettingsActionRow
                href={FULL_APP_URL}
                icon={AppWindow}
                label={t("fullApp.open")}
                hint={t("fullApp.hint")}
              />
            </SettingsGroup>
          ),
        },
        { keys: ["nativeUpdate"], node: isNativeBuild && <NativeUpdateCard /> },
        { keys: ["about", "logsPage", "deviceReport"], node: <AboutCard /> },
      ],
    },
  ].filter((group) => group.items.some((item) => item.node));
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    if (hash)
      document
        .getElementById(hash.slice(1))
        ?.scrollIntoView({ block: "start" });
  }, [hash]);
  const terms = fold(query.trim()).split(/\s+/);
  const sections = categories
    .map((group) => ({
      id: group.id,
      items: group.items.filter((item) => {
        if (!item.node) return false;
        if (!query.trim()) return true;
        const haystack = fold(
          [
            t("index." + group.id),
            ...item.keys.map((key) =>
              key === "portrait"
                ? ty("goals.portraitHeading")
                : JSON.stringify(t(key, { returnObjects: true }))
            ),
          ].join(" ")
        );
        return terms.every((term) => haystack.includes(term));
      }),
    }))
    .filter((group) => group.items.length > 0);
  return (
    <AppPageShell
      title={t("page.title")}
      className="settings-page mx-auto space-y-5"
    >
      <div
        className="flex items-center gap-3 rounded-[1.125rem] border border-primary/25 bg-card p-3.5"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 65% 110% at 8% 50%, hsl(var(--green) / 0.14), transparent 72%)",
        }}
      >
        <img
          src="/icon.svg"
          alt=""
          width={44}
          height={44}
          className="h-11 w-11 shrink-0 rounded-xl"
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <strong className="block font-display text-[1.375rem] font-medium leading-tight text-foreground">
            Upwards
          </strong>
          <p className="truncate text-xs text-muted-foreground">
            {t("page.tagline")}
          </p>
        </div>
        {isAuthed && <AppRefreshActions layout="compact" />}
      </div>
      <div className="relative">
        <Search
          size={17}
          className="pointer-events-none absolute left-4 top-4 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          className="h-12 rounded-full border-transparent bg-muted/70 pl-11"
          aria-label={t("index.search")}
          placeholder={t("index.search")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {sections.map(({ id, items }) => (
        <div key={id} id={id} className="scroll-mt-6 space-y-6">
          {items.map(({ keys, node }) => (
            <div key={keys[0]}>{node}</div>
          ))}
        </div>
      ))}
      {!sections.length && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("index.empty")}
        </p>
      )}
      <div className="space-y-1 pb-2 pt-2 text-center text-xs text-muted-foreground">
        <p>{t("page.tagline")}</p>
        <p className="text-[0.6875rem] tabular-nums text-muted-foreground/70">
          {randomPhrase} - {buildLabel}
        </p>
      </div>
    </AppPageShell>
  );
}
