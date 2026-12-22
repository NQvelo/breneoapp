import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useContext,
  useLayoutEffect,
} from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { AppSidebar } from "./AppSidebar";
import { DashboardHeader } from "./DashboardHeader";
import { useAuth } from "@/contexts/AuthContext";
import { removeLanguagePrefix } from "@/utils/localeUtils";
import { TokenManager } from "@/api/auth/tokenManager";
import { AcademyVerifiedCongratsModal } from "@/components/common/AcademyVerifiedCongratsModal";
import { XpGainedModal } from "@/components/common/XpGainedModal";
import { SubscriptionModal } from "@/components/subscription/SubscriptionModal";
import { BreneoAiWidget } from "@/components/ai/BreneoAiWidget";
import { BreneoAiProvider } from "@/components/ai/BreneoAiContext";
import { cn } from "@/lib/utils";
import { useGlobalNotificationAlerts } from "@/hooks/useGlobalNotificationAlerts";
import { useFcmNotifications } from "@/hooks/useFcmNotifications";
import {
  DashboardShellContext,
  DEFAULT_DASHBOARD_LAYOUT_OPTIONS,
} from "./dashboardShellContext";
import { MobileBottomDockContext } from "./mobileBottomDock";
import { JobsMobileNavProvider } from "./jobsMobileNavContext";

interface DashboardLayoutProps {
  children: React.ReactNode;
  showSidebar?: boolean;
  showHeader?: boolean;
  /** Bottom tab bar on small screens. Desktop sidebar stays either way. */
  showMobileNav?: boolean;
  background?: "default" | "white";
  /**
   * When false, `<main>` does not scroll internally; content grows with the page and the window scrolls.
   * Use for long forms (e.g. add course) to avoid a nested scroll area.
   */
  containMainScroll?: boolean;
  /** Keep the sidebar and tab bar visible, but block their navigation items. */
  navLocked?: boolean;
}

export function DashboardLayout({
  children,
  showSidebar = DEFAULT_DASHBOARD_LAYOUT_OPTIONS.showSidebar,
  showHeader = DEFAULT_DASHBOARD_LAYOUT_OPTIONS.showHeader,
  showMobileNav = DEFAULT_DASHBOARD_LAYOUT_OPTIONS.showMobileNav,
  background = DEFAULT_DASHBOARD_LAYOUT_OPTIONS.background,
  containMainScroll = DEFAULT_DASHBOARD_LAYOUT_OPTIONS.containMainScroll,
  navLocked = DEFAULT_DASHBOARD_LAYOUT_OPTIONS.navLocked,
}: DashboardLayoutProps) {
  const setShellOptions = useContext(DashboardShellContext);

  useLayoutEffect(() => {
    if (!setShellOptions) return;
    setShellOptions({
      showSidebar,
      showHeader,
      showMobileNav,
      background,
      containMainScroll,
      navLocked,
    });
    return () => setShellOptions(DEFAULT_DASHBOARD_LAYOUT_OPTIONS);
  }, [
    setShellOptions,
    showSidebar,
    showHeader,
    showMobileNav,
    background,
    containMainScroll,
    navLocked,
  ]);

  if (setShellOptions) return <>{children}</>;

  return (
    <DashboardChrome
      showSidebar={showSidebar}
      showHeader={showHeader}
      showMobileNav={showMobileNav}
      background={background}
      containMainScroll={containMainScroll}
      navLocked={navLocked}
    >
      {children}
    </DashboardChrome>
  );
}

/** The sidebar, header, mobile tab bar, scroll container and global dashboard modals. */
export function DashboardChrome({
  children,
  showSidebar = DEFAULT_DASHBOARD_LAYOUT_OPTIONS.showSidebar,
  showHeader = DEFAULT_DASHBOARD_LAYOUT_OPTIONS.showHeader,
  showMobileNav = DEFAULT_DASHBOARD_LAYOUT_OPTIONS.showMobileNav,
  background = DEFAULT_DASHBOARD_LAYOUT_OPTIONS.background,
  containMainScroll = DEFAULT_DASHBOARD_LAYOUT_OPTIONS.containMainScroll,
  navLocked = DEFAULT_DASHBOARD_LAYOUT_OPTIONS.navLocked,
}: DashboardLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState(false);
  const [mobileDockTarget, setMobileDockTarget] = useState<HTMLDivElement | null>(null);
  const [hasMobileDockExtension, setHasMobileDockExtension] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const mainContentRef = useRef<HTMLElement>(null);
  const location = useLocation();
  const pathWithoutLang = removeLanguagePrefix(location.pathname);
  const { user, employerDisplay } = useAuth();
  useGlobalNotificationAlerts();
  useFcmNotifications();

  const resolvedContainMainScroll =
    containMainScroll &&
    !pathWithoutLang.startsWith("/employer/jobs/add") &&
    !pathWithoutLang.includes("/employer/jobs/edit/");

  useEffect(() => {
    if (!pathWithoutLang.startsWith("/employer/") || pathWithoutLang === "/employer/register") {
      return;
    }
    console.log("[employer auth]", {
      path: pathWithoutLang,
      userRole:
        typeof window !== "undefined"
          ? localStorage.getItem("userRole")
          : null,
      userType: user?.user_type,
      email: user?.email,
      employerDisplay,
      hasAccessToken: !!TokenManager.getAccessToken(),
    });
  }, [location.pathname, user?.user_type, user?.email, employerDisplay]);

  useEffect(() => {
    if (searchParams.get("upgrade") === "true") {
      setIsSubscriptionModalOpen(true);
      // Clean up the URL
      const newParams = new URLSearchParams(searchParams);
      newParams.delete("upgrade");
      setSearchParams(newParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useLayoutEffect(() => {
    if (resolvedContainMainScroll) {
      mainContentRef.current?.scrollTo({ top: 0 });
    } else {
      window.scrollTo({ top: 0 });
    }
  }, [location.pathname, resolvedContainMainScroll]);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

  const openSubscriptionModal = useCallback(() => {
    setIsSubscriptionModalOpen(true);
  }, []);

  const mobileDockContextValue = React.useMemo(
    () => ({ target: mobileDockTarget, setHasExtension: setHasMobileDockExtension }),
    [mobileDockTarget],
  );

  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = resolvedContainMainScroll
        ? mainContentRef.current?.scrollTop ?? 0
        : window.scrollY || document.documentElement.scrollTop;
      if (scrollTop > 50) {
        setIsHeaderVisible(false);
      } else {
        setIsHeaderVisible(true);
      }
    };

    if (resolvedContainMainScroll) {
      const mainEl = mainContentRef.current;
      if (!mainEl) return;
      mainEl.addEventListener("scroll", handleScroll);
      return () => mainEl.removeEventListener("scroll", handleScroll);
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, [resolvedContainMainScroll]);

  return (
    <BreneoAiProvider>
    <JobsMobileNavProvider>
    <MobileBottomDockContext.Provider
      value={mobileDockContextValue}
    >
    <div
      className={cn(
        resolvedContainMainScroll
          ? "min-h-screen md:h-screen md:h-dvh md:overflow-hidden"
          : "min-h-screen overflow-x-clip",
        background === "white" ? "bg-white" : "bg-breneo-lightgray"
      )}
    >
      {showSidebar && (
        <AppSidebar
          collapsed={sidebarCollapsed}
          toggleSidebar={toggleSidebar}
          onUpgradeClick={openSubscriptionModal}
          navLocked={navLocked}
          showMobileNav={showMobileNav}
          onMobileDockExtensionMount={setMobileDockTarget}
        />
      )}
      {showHeader && (
        <DashboardHeader
          sidebarCollapsed={sidebarCollapsed}
          isVisible={isHeaderVisible}
          showSidebar={showSidebar}
        />
      )}

      <main
        ref={mainContentRef}
        data-dashboard-main=""
        className={cn(
          "transition-all duration-300",
          resolvedContainMainScroll
            ? "h-auto overflow-visible md:h-full md:min-h-0 md:overflow-y-auto md:overscroll-y-contain dashboard-main-scroll"
            : "h-auto min-h-[calc(100svh-6rem)] overflow-visible md:min-h-[calc(100vh-6rem)]",
          showSidebar && (sidebarCollapsed ? "md:ml-24" : "md:ml-[17rem]"),
          // Adjusted top padding for the new header position
          showHeader && "pt-[68px] pb-32 md:pt-24 md:pb-0",
          showMobileNav && hasMobileDockExtension && "pb-48 md:pb-0",
          (showSidebar || showHeader) && "px-2 md:px-6"
        )}
      >
        <div className={cn(resolvedContainMainScroll && "h-full")}>{children}</div>
      </main>
      <AcademyVerifiedCongratsModal />
      <XpGainedModal />
      <SubscriptionModal 
        isOpen={isSubscriptionModalOpen} 
        onClose={() => setIsSubscriptionModalOpen(false)} 
      />
      {user && (showSidebar || showHeader) ? <BreneoAiWidget /> : null}
    </div>
    </MobileBottomDockContext.Provider>
    </JobsMobileNavProvider>
    </BreneoAiProvider>
  );
}
