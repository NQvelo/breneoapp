import { Switchbar } from "@/components/ui/switchbar";

export type NotificationsTab = "notifications" | "cv_views" | "join_requests";

export type NotificationsTabOption = {
  value: NotificationsTab;
  label: string;
};

type NotificationsTabSwitcherProps = {
  tabs: NotificationsTabOption[];
  activeTab: NotificationsTab;
  onTabChange: (tab: NotificationsTab) => void;
};

export function NotificationsTabSwitcher({
  tabs,
  activeTab,
  onTabChange,
}: NotificationsTabSwitcherProps) {
  return (
    <Switchbar
      options={tabs}
      value={activeTab}
      onValueChange={onTabChange}
      layoutId="notifications-page-tab-pill"
    />
  );
}
