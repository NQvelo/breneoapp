import React from "react";
import { useLocation, type LinkProps } from "react-router-dom";
import { useTheme } from "next-themes";
import { Glass, TabBar } from "glisse";
import {
  Book1,
  Briefcase,
  Home2,
  People,
  ProfileCircle,
  Teacher,
} from "iconsax-react";
import { Search, SlidersHorizontal } from "lucide-react";
import { LocalizedLink } from "@/components/routing/LocalizedLink";
import { useTranslation } from "@/contexts/LanguageContext";
import { useLocalizedNavigate } from "@/hooks/useLocalizedNavigate";
import { cn } from "@/lib/utils";
import { removeLanguagePrefix } from "@/utils/localeUtils";
import { isNavHrefActive } from "./navActive";
import { useJobsMobileNav } from "./jobsMobileNavContext";

const TabBarLink = ({ href, ...props }: Omit<LinkProps, "to"> & { href: string }) => (
  <LocalizedLink to={href} {...props} />
);

function isJobSearchPath(pathname: string): boolean {
  return removeLanguagePrefix(pathname) === "/jobs/search";
}

function isJobsMorphPath(pathname: string): boolean {
  const currentPath = removeLanguagePrefix(pathname);
  return currentPath === "/jobs" || /^\/jobs\/[^/]+$/.test(currentPath);
}

interface MobileTabBarProps {
  role: "user" | "academy" | "employer";
  profilePath: string;
  profileImageUrl?: string;
  navLocked?: boolean;
  onExtensionMount?: (element: HTMLDivElement | null) => void;
}

/**
 * Memoized so it only re-renders on route or language changes,
 * not on every sidebar update (auth, notifications, employer profile loading).
 */
export const MobileTabBar = React.memo(function MobileTabBar({
  role,
  profilePath,
  profileImageUrl,
  navLocked = false,
  onExtensionMount,
}: MobileTabBarProps) {
  const { pathname } = useLocation();
  const { resolvedTheme } = useTheme();
  const t = useTranslation();
  const navigate = useLocalizedNavigate();
  const jobsNav = useJobsMobileNav();
  const [localSearchTerm, setLocalSearchTerm] = React.useState("");
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const isJobsMorphRoute = role === "user" && isJobsMorphPath(pathname);
  const isJobSearchRoute = role === "user" && isJobSearchPath(pathname);
  const [isExpanded, setIsExpanded] = React.useState(!isJobSearchRoute);

  // Start with search expanded on /jobs/search, and navbar expanded on /jobs and /jobs/:jobId.
  React.useEffect(() => {
    setIsExpanded(!isJobSearchRoute);
  }, [isJobsMorphRoute, isJobSearchRoute, pathname]);

  const isMorphCollapsed = isJobsMorphRoute && !isExpanded;
  const isMorphExpanded = isJobsMorphRoute && isExpanded;

  const searchTerm = jobsNav ? jobsNav.searchTerm : localSearchTerm;
  const setSearchTerm = jobsNav ? jobsNav.setSearchTerm : setLocalSearchTerm;
  const pageHandlers = jobsNav?.pageHandlers;

  const handleSearchSubmit = React.useCallback(() => {
    if (pageHandlers?.onSearch) {
      pageHandlers.onSearch(searchTerm);
      return;
    }
    const trimmed = searchTerm.trim();
    navigate(
      trimmed ? `/jobs/search?search=${encodeURIComponent(trimmed)}` : "/jobs/search",
    );
  }, [pageHandlers, searchTerm, navigate]);

  const handleOpenSearchFromBubble = React.useCallback(() => {
    setIsExpanded(false);
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 120);
  }, []);

  const navItems = React.useMemo(
    () =>
      role === "academy"
        ? [
            { icon: Home2, label: t.nav.home, href: "/academy/home" },
            { icon: Book1, label: t.nav.courses, href: "/academy/courses" },
            { icon: ProfileCircle, label: t.nav.profile, href: profilePath },
          ]
        : role === "employer"
          ? [
              { icon: Briefcase, label: t.nav.yourJobs, href: "/employer/jobs" },
              { icon: People, label: t.nav.members, href: "/employer/members" },
              { icon: ProfileCircle, label: t.nav.profile, href: profilePath },
            ]
          : [
              { icon: Home2, label: t.nav.home, href: "/home" },
              { icon: Briefcase, label: t.nav.jobs, href: "/jobs" },
              { icon: Teacher, label: t.nav.growthShort, href: "/courses" },
              { icon: ProfileCircle, label: t.nav.profile, href: profilePath },
            ],
    [role, t, profilePath],
  );

  const activeHref =
    navItems.find((item) => isNavHrefActive(item.href, pathname))?.href ??
    null;
  const items = React.useMemo(
    () =>
      navItems.map((item) => {
        const isActive = item.href === activeHref && !isMorphCollapsed;
        const isProfile = item.href === profilePath;
        return {
          value: item.href,
          href: item.href,
          label: item.label,
          icon:
            isProfile && profileImageUrl ? (
              <img
                src={profileImageUrl}
                alt=""
                className="breneo-tab-avatar"
                data-active={isActive ? "" : undefined}
                data-square={role === "employer" ? "" : undefined}
              />
            ) : (
              <item.icon variant={isActive ? "Bold" : "Linear"} />
            ),
        };
      }),
    [navItems, activeHref, isMorphCollapsed, profilePath, profileImageUrl, role],
  );

  const themeAttr = resolvedTheme === "dark" ? "dark" : "light";

  return (
    <div
      className={cn(
        "breneo-tab-bar-dock md:hidden fixed bottom-0 left-0 right-0 z-50",
        navLocked && "pointer-events-none opacity-40",
      )}
      aria-disabled={navLocked || undefined}
    >
      <div ref={onExtensionMount} className="breneo-mobile-nav-extension" />
      <div className="breneo-tab-bar-inner relative flex justify-center px-4 pt-2">
        <div
          className="breneo-morph-row"
          data-morph={
            !isJobsMorphRoute
              ? "off"
              : isExpanded
                ? "expanded"
                : "collapsed"
          }
          data-theme={themeAttr}
          style={
            themeAttr === "light"
              ? ({
                  "--lg-edge": "rgb(0 0 0 / 0.45)",
                  "--lg-shadow": "rgb(25 25 35 / 0.05)",
                } as React.CSSProperties)
              : ({
                  "--lg-shadow": "rgb(0 0 0 / 0.18)",
                } as React.CSSProperties)
          }
        >
          <div
            className="breneo-morph-nav-shell"
            onClickCapture={(e) => {
              if (isMorphCollapsed) {
                e.preventDefault();
                e.stopPropagation();
                setIsExpanded(true);
              }
            }}
          >
            <TabBar
              aria-label="Main navigation"
              className="breneo-tab-bar"
              data-theme={themeAttr}
              link={TabBarLink}
              value={isMorphCollapsed ? null : activeHref}
              items={items}
              style={
                themeAttr === "light"
                  ? ({
                      "--lg-tab-selected": "#19B5FE",
                      "--lg-edge": "rgb(0 0 0 / 0.45)",
                      "--lg-shadow": "rgb(25 25 35 / 0.05)",
                    } as React.CSSProperties)
                  : ({
                      "--lg-tab-selected": "#19B5FE",
                      "--lg-shadow": "rgb(0 0 0 / 0.18)",
                    } as React.CSSProperties)
              }
            />
          </div>

          <Glass
            className="breneo-morph-search-shell"
            data-theme={themeAttr}
            style={
              themeAttr === "light"
                ? ({
                    "--lg-edge": "rgb(0 0 0 / 0.45)",
                    "--lg-shadow": "rgb(25 25 35 / 0.05)",
                  } as React.CSSProperties)
                : ({
                    "--lg-shadow": "rgb(0 0 0 / 0.18)",
                  } as React.CSSProperties)
            }
            aria-hidden={!isJobsMorphRoute || undefined}
            onClick={() => {
              if (isMorphExpanded) {
                handleOpenSearchFromBubble();
              }
            }}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (isMorphExpanded) {
                  handleOpenSearchFromBubble();
                } else {
                  handleSearchSubmit();
                }
              }}
              aria-label={
                isMorphExpanded ? t.jobs.searchPlaceholder : t.jobs.search
              }
              tabIndex={!isJobsMorphRoute ? -1 : 0}
              className="breneo-morph-search-icon-btn"
            >
              <Search className="h-[19px] w-[19px]" strokeWidth={2} />
            </button>

            <input
              ref={searchInputRef}
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSearchSubmit();
                }
              }}
              placeholder={t.jobs.searchPlaceholder}
              aria-label={t.jobs.searchPlaceholder}
              tabIndex={isMorphCollapsed ? 0 : -1}
              className="breneo-morph-search-input"
            />

            {pageHandlers?.onOpenFilters ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  pageHandlers.onOpenFilters?.();
                }}
                aria-label={t.jobs.filters}
                tabIndex={isMorphCollapsed ? 0 : -1}
                className="breneo-morph-search-filter-btn"
              >
                <SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={2} />
              </button>
            ) : null}
          </Glass>
        </div>
      </div>
    </div>
  );
});
