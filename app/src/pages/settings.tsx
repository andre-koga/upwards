import { useLayoutEffect, useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fold } from "@/lib/journal/catalog";
import {
  SlidersHorizontal,
  BookOpen,
  Cloud,
  Database,
  Info,
  Search,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { AppPageShell } from "@/components/layout/app-page-shell";
import { GeneralSettingsGroup } from "@/components/settings/appearance-card";
import { HolidaysCard } from "@/components/settings/holidays-card";
import { PrivacyOptInsCard } from "@/components/settings/privacy-opt-ins-card";
import { AuthCard } from "@/components/settings/auth-card";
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
import { AppWindow } from "lucide-react";

export default function SettingsPage() {
  const { t } = useTranslation("settings");
  const { isSupabaseConfigured, isAuthed } = useAuth();
  const guest = useIsGuest();
  const buildLabel = import.meta.env.VITE_APP_BUILD_TIMESTAMP ?? "dev";
  const randomPhrase = import.meta.env.VITE_APP_RANDOM_PHRASE ?? "hey there!";
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [query, setQuery] = useState("");
  const categories = [
    {
      id: "general",
      icon: SlidersHorizontal,
      items: [
        {
          keys: ["appearance", "language", "screenEdges"],
          node: <GeneralSettingsGroup />,
        },
        { keys: ["holidays"], node: !isYouMode && <HolidaysCard /> },
      ],
    },
    {
      id: "journal",
      icon: BookOpen,
      items: [
        { keys: ["optIns"], node: !isYouMode && <PrivacyOptInsCard /> },
        {
          keys: ["ai"],
          node: isSupabaseConfigured && !isYouMode && <AiCard />,
        },
      ],
    },
    {
      id: "account",
      icon: Cloud,
      items: [
        { keys: ["auth"], node: isSupabaseConfigured && <AuthCard /> },
        { keys: ["sync", "syncIssues"], node: !guest && <SyncCard /> },
      ],
    },
    {
      id: "storage",
      icon: Database,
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
      icon: Info,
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
  const selected =
    hash === "#ai"
      ? "journal"
      : hash === "#google-drive"
        ? "storage"
        : hash.slice(1);
  const current = categories.find((c) => c.id === selected)?.id ?? "general";
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    if (hash)
      document
        .getElementById(hash.slice(1))
        ?.scrollIntoView({ block: "start" });
  }, [hash]);
  const terms = fold(query.trim()).split(/\s+/);
  const sections = categories.flatMap((group) =>
    group.items
      .filter((item) => item.node)
      .map(({ keys, node }) => {
        const haystack = fold(
          [
            t("index." + group.id),
            ...keys.map((key) =>
              JSON.stringify(t(key, { returnObjects: true }))
            ),
          ].join(" ")
        );
        return {
          id: keys[0],
          node,
          visible: query.trim()
            ? terms.every((term) => haystack.includes(term))
            : group.id === current,
        };
      })
  );
  return (
    <AppPageShell
      title={t("page.title")}
      subtitle={t("page.subtitle")}
      className="space-y-9"
    >
      <div className="grid items-start gap-6 md:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
        <div className="space-y-3 md:sticky md:top-5">
          <div className="relative">
            <Search
              size={17}
              className="absolute left-4 top-3.5 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              className="h-11 rounded-full bg-card pl-10"
              aria-label={t("index.search")}
              placeholder={t("index.search")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="h-12 w-full rounded-xl bg-muted px-4 md:hidden"
            value={query ? "" : current}
            aria-label={t("page.title")}
            onChange={(e) => {
              setQuery("");
              navigate("#" + e.target.value);
            }}
          >
            {query && (
              <option value="" disabled>
                {t("index.search")}
              </option>
            )}
            {categories.map(({ id }) => (
              <option key={id} value={id}>
                {t("index." + id)}
              </option>
            ))}
          </select>
          <nav
            aria-label={t("page.title")}
            className="hidden gap-1.5 md:flex md:flex-col"
          >
            {categories.map(({ id, icon: Icon }) => (
              <Button
                asChild
                key={id}
                className="h-11 justify-start rounded-2xl px-3 text-[13px] md:text-sm"
                variant={current === id && !query ? "default" : "outline"}
              >
                <Link
                  to={"#" + id}
                  onClick={() => setQuery("")}
                  aria-current={current === id && !query ? "page" : undefined}
                >
                  <Icon size={16} />
                  {t("index." + id)}
                </Link>
              </Button>
            ))}
          </nav>
        </div>
        <div className="grid min-w-0 gap-7 rounded-3xl border bg-card p-3 py-5 sm:p-6">
          {sections.map(({ id, node, visible }) => (
            <div key={id} hidden={!visible}>
              {node}
            </div>
          ))}
          {!sections.some((item) => item.visible) && (
            <p role="status" className="text-sm text-muted-foreground">
              {t("index.empty")}
            </p>
          )}
        </div>
      </div>
      <div className="space-y-1 pb-2 pt-2 text-center text-xs text-muted-foreground">
        <p>{t("page.tagline")}</p>
        <p className="text-[0.6875rem] tabular-nums text-muted-foreground/70">
          {randomPhrase} - {buildLabel}
        </p>
      </div>
    </AppPageShell>
  );
}
