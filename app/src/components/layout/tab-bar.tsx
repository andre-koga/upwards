import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { TABS, activeTabForPath } from "@/lib/navigation/destinations";

/** Phone navigation: the tab bar, frosted, above the safe area. */
export function TabBar() {
  const { t } = useTranslation("nav");
  const { pathname } = useLocation();
  const active = activeTabForPath(pathname);

  return (
    <nav
      aria-label={t("primaryNavigation")}
      className="library-nav fixed bottom-0 left-0 right-0 z-[var(--z-chrome)] bg-paper"
    >
      <div className="library-brand font-display text-primary">
        <img src="/icon.svg" alt="" />
        {t("brand")}
      </div>
      <ul
        className="grid"
        style={{
          gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))`,
        }}
      >
        {TABS.map((tab) => {
          const isActive = tab.id === active;
          const Icon = tab.icon;
          return (
            <li key={tab.id} className="min-w-0">
              <Link
                to={tab.to}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative flex h-full flex-col items-center justify-center gap-1 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  isActive
                    ? "font-bold text-primary"
                    : "text-muted-foreground active:text-foreground"
                )}
              >
                <Icon
                  className="h-[1.375rem] w-[1.375rem]"
                  strokeWidth={isActive ? 2.4 : 1.7}
                  aria-hidden
                />
                <span className="truncate text-xs leading-none">
                  {t(tab.labelKey)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
