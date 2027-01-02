import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { jobsSearchLocation, jobsViewFromLocation } from "@/components/jobs/jobsView";
import { useTheme } from "next-themes";
import {
  Book1,
  Briefcase,
  Home2,
  People,
  ProfileCircle,
  Teacher,
} from "iconsax-react";
import { Search, SlidersHorizontal } from "lucide-react";
import GlassSurface, { GlassLens } from "@/components/GlassSurface";
import { LocalizedLink } from "@/components/routing/LocalizedLink";
import { useTranslation } from "@/contexts/LanguageContext";
import { useLocalizedNavigate } from "@/hooks/useLocalizedNavigate";
import { cn } from "@/lib/utils";
import { removeLanguagePrefix } from "@/utils/localeUtils";
import { isNavHrefActive } from "./navActive";
import { useJobsMobileNav } from "./jobsMobileNavContext";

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
  const location = useLocation();
  const { pathname } = location;
  const navigateHere = useNavigate();
  const { resolvedTheme } = useTheme();
  const t = useTranslation();
  const navigate = useLocalizedNavigate();
  const jobsNav = useJobsMobileNav();
  const [localSearchTerm, setLocalSearchTerm] = React.useState("");
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const isJobsMorphRoute = role === "user" && isJobsMorphPath(pathname);
  const [isExpanded, setIsExpanded] = React.useState(true);

  // Keep the user's dock mode while switching between jobs tabs.
  React.useEffect(() => {
    setIsExpanded(true);
  }, [pathname]);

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
    // The dashboard dock can mount before the lazy jobs page registers its handlers.
    if (removeLanguagePrefix(pathname) === "/jobs") {
      navigateHere(
        jobsSearchLocation(jobsViewFromLocation(location), new URLSearchParams(location.search), searchTerm),
        { replace: true },
      );
      return;
    }
    const trimmed = searchTerm.trim();
    navigate(
      trimmed ? `/jobs?search=${encodeURIComponent(trimmed)}#all` : "/jobs#all",
    );
  }, [pageHandlers, searchTerm, navigate, pathname, location, navigateHere]);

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

  const activeIndex = navItems.findIndex((item) =>
    isNavHrefActive(item.href, pathname),
  );
  const lensValue = isMorphCollapsed
    ? undefined
    : activeIndex >= 0
      ? activeIndex
      : undefined;

  const handleTabChange = React.useCallback(
    (index: number) => {
      if (isMorphCollapsed) {
        setIsExpanded(true);
        return;
      }
      const target = navItems[index];
      if (target) {
        navigate(target.href);
      }
    },
    [isMorphCollapsed, navItems, navigate],
  );

  const themeAttr = resolvedTheme === "dark" ? "dark" : "light";
  const isDark = themeAttr === "dark";
  const glassTint = isDark ? "#282828" : "#ffffff";
  const glassShine = isDark ? 0.55 : 1;
  const glassShadow = isDark ? 0.5 : 0.35;

  const navWidth = isMorphCollapsed
    ? "var(--morph-nav-collapsed-w)"
    : isMorphExpanded
      ? "var(--morph-nav-expanded-w)"
      : "calc(var(--breneo-tabs) * var(--breneo-tab-w) + 8px)";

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
            {
              "--breneo-tabs": navItems.length,
            } as React.CSSProperties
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
            <GlassSurface
              className="breneo-tab-bar"
              data-theme={themeAttr}
              width={navWidth}
              height={60}
              borderRadius={30}
              tint={glassTint}
              tintOpacity={isDark ? 0.72 : 0.7}
              frost={7}
              refraction={1.1}
              depth={18}
              zoom={1.04}
              dispersion={0.15}
              shine={glassShine}
              shadow={glassShadow}
              adaptive={false}
              intro={false}
            >
              <nav
                aria-label="Main navigation"
                className="breneo-glass-tabs"
              >
                {navItems.map((item, index) => {
                  const isActive =
                    index === activeIndex && !isMorphCollapsed;
                  const isProfile = item.href === profilePath;
                  return (
                    <LocalizedLink
                      key={item.href}
                      to={item.href}
                      aria-label={item.label}
                      aria-current={isActive ? "page" : undefined}
                      className="breneo-glass-tab"
                    >
                      <span className="breneo-glass-tab-icon">
                        {isProfile && profileImageUrl ? (
                          <img
                            src={profileImageUrl}
                            alt=""
                            className="breneo-tab-avatar"
                            data-active={isActive ? "" : undefined}
                            data-square={role === "employer" ? "" : undefined}
                          />
                        ) : (
                          <item.icon variant={isActive ? "Bold" : "Linear"} />
                        )}
                      </span>
                      <span className="breneo-glass-tab-label">
                        {item.label}
                      </span>
                    </LocalizedLink>
                  );
                })}
              </nav>

              {!isMorphCollapsed && (
                <GlassLens
                  control="tabs"
                  value={lensValue}
                  onChange={handleTabChange}
                  inset={4}
                  tint={isDark ? "rgb(255 255 255 / 0.14)" : "rgb(0 0 0 / 0.06)"}
                >
                  <div className="breneo-glass-tabs breneo-glass-tabs--selected">
                    {navItems.map((item) => {
                      const isProfile = item.href === profilePath;
                      return (
                        <span key={item.href} className="breneo-glass-tab">
                          <span className="breneo-glass-tab-icon">
                            {isProfile && profileImageUrl ? (
                              <img
                                src={profileImageUrl}
                                alt=""
                                className="breneo-tab-avatar"
                                data-active=""
                                data-square={
                                  role === "employer" ? "" : undefined
                                }
                              />
                            ) : (
                              <item.icon variant="Bold" />
                            )}
                          </span>
                          <span className="breneo-glass-tab-label">
                            {item.label}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </GlassLens>
              )}
            </GlassSurface>
          </div>

          <GlassSurface
            className="breneo-morph-search-shell"
            data-theme={themeAttr}
            width="auto"
            height={60}
            borderRadius={30}
            tint={glassTint}
            tintOpacity={isDark ? 0.72 : 0.7}
            frost={7}
            refraction={1.1}
            depth={18}
            zoom={1.04}
            dispersion={0.15}
            shine={glassShine}
            shadow={0}
            adaptive={false}
            intro={false}
            interactive={isMorphExpanded}
            aria-hidden={!isJobsMorphRoute || undefined}
            onClick={() => {
              if (isMorphExpanded) {
                handleOpenSearchFromBubble();
              }
            }}
          >
            <div className="breneo-morph-search-content">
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
                  <SlidersHorizontal
                    className="h-[18px] w-[18px]"
                    strokeWidth={2}
                  />
                </button>
              ) : null}
            </div>
          </GlassSurface>
        </div>
      </div>
    </div>
  );
});
