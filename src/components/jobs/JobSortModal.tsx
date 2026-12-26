import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerFooter,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ChevronRight, Trash2 } from "@/components/icons";
import { useMobile } from "@/hooks/use-mobile";
import { useLanguage } from "@/contexts/LanguageContext";

interface SortOption {
  id: string;
  label: string;
}

interface JobSortModalProps {
  isOpen: boolean;
  onClose: () => void;
  sortBy: string;
  postedWithin: string;
  sortOptions: SortOption[];
  postedOptions: SortOption[];
  onApply: (sortBy: string, postedWithin: string) => void;
}

type MobileSortView = "main" | "sortBy" | "datePosted";

export const JobSortModal: React.FC<JobSortModalProps> = ({
  isOpen,
  onClose,
  sortBy,
  postedWithin,
  sortOptions,
  postedOptions,
  onApply,
}) => {
  const { t } = useLanguage();
  const isMobile = useMobile();
  const [mobileView, setMobileView] = useState<MobileSortView>("main");
  const [draftSortBy, setDraftSortBy] = useState(sortBy);
  const [draftPostedWithin, setDraftPostedWithin] = useState(postedWithin);

  useEffect(() => {
    if (isOpen) {
      setDraftSortBy(sortBy);
      setDraftPostedWithin(postedWithin);
      setMobileView("main");
    }
  }, [isOpen, sortBy, postedWithin]);

  const sortSummary =
    sortOptions.find((option) => option.id === draftSortBy)?.label ??
    t.jobs.sortByRelevance;
  const postedSummary =
    postedOptions.find((option) => option.id === draftPostedWithin)?.label ??
    t.jobs.postedAllTime;

  const hasChanges =
    draftSortBy !== "relevance" || draftPostedWithin !== "all";

  const handleReset = () => {
    setDraftSortBy("relevance");
    setDraftPostedWithin("all");
  };

  const handleApply = () => {
    onApply(draftSortBy, draftPostedWithin);
    onClose();
  };

  if (isMobile) {
    return (
      <Drawer open={isOpen} onOpenChange={onClose}>
        <DrawerContent className="max-h-[90vh] flex flex-col bg-white backdrop-blur-none text-left">
          <DrawerHeader className="flex-shrink-0 py-3">
            <div className="flex items-center gap-2">
              <DrawerTitle className="text-xl font-bold">
                {mobileView === "sortBy"
                  ? t.jobs.sortBy
                  : mobileView === "datePosted"
                    ? t.jobs.datePosted
                    : t.jobs.sort}
              </DrawerTitle>
            </div>
          </DrawerHeader>

          <div className="px-6 py-6 flex-1 overflow-y-auto min-h-0">
            {mobileView === "sortBy" && (
              <div className="flex flex-col h-full">
                <div className="flex-1 overflow-y-auto overflow-x-hidden">
                  <div className="space-y-1">
                    {sortOptions.map((option) => {
                      const isChecked = draftSortBy === option.id;
                      return (
                        <label
                          key={option.id}
                          className="flex min-h-11 items-center gap-3 rounded-[14px] px-3 py-2.5 text-left hover:bg-[#e4e4e4] dark:hover:bg-[#3a3a3a]"
                        >
                          <span className="text-left text-sm text-gray-900 dark:text-gray-100 flex-1 min-w-0">
                            {option.label}
                          </span>
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={() => setDraftSortBy(option.id)}
                            className="h-6 w-6 shrink-0 rounded-[8px] border-[#e4e4e4] bg-white dark:border-[#3a3a3a] dark:bg-[#2c2c2c] data-[state=checked]:bg-breneo-blue data-[state=checked]:border-breneo-blue"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {mobileView === "datePosted" && (
              <div className="flex flex-col h-full">
                <div className="flex-1 overflow-y-auto overflow-x-hidden">
                  <div className="space-y-1">
                    {postedOptions.map((option) => {
                      const isChecked = draftPostedWithin === option.id;
                      return (
                        <label
                          key={option.id}
                          className="flex min-h-11 items-center gap-3 rounded-[14px] px-3 py-2.5 text-left hover:bg-[#e4e4e4] dark:hover:bg-[#3a3a3a]"
                        >
                          <span className="text-left text-sm text-gray-900 dark:text-gray-100 flex-1 min-w-0">
                            {option.label}
                          </span>
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={() =>
                              setDraftPostedWithin(option.id)
                            }
                            className="h-6 w-6 shrink-0 rounded-[8px] border-[#e4e4e4] bg-white dark:border-[#3a3a3a] dark:bg-[#2c2c2c] data-[state=checked]:bg-breneo-blue data-[state=checked]:border-breneo-blue"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {mobileView === "main" && (
              <div className="overflow-hidden rounded-[14px] border border-gray-200 bg-transparent text-left">
                <button
                  type="button"
                  onClick={() => setMobileView("sortBy")}
                  className="flex items-center justify-between w-full border-b border-gray-200 px-4 py-3.5 text-left text-gray-700 transition-colors hover:bg-gray-50"
                >
                  <span className="text-left text-sm font-medium">{t.jobs.sortBy}</span>
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="max-w-[40vw] truncate text-sm font-medium text-breneo-blue">
                      {sortSummary}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileView("datePosted")}
                  className="flex items-center justify-between w-full px-4 py-3.5 text-left text-gray-700 transition-colors hover:bg-gray-50"
                >
                  <span className="text-left text-sm font-medium">
                    {t.jobs.datePosted}
                  </span>
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="max-w-[40vw] truncate text-sm font-medium text-breneo-blue">
                      {postedSummary}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                  </div>
                </button>
              </div>
            )}
          </div>

          {mobileView === "main" ? (
            <DrawerFooter>
              <div
                className={`flex gap-3 w-full ${
                  hasChanges ? "justify-between" : "justify-end"
                }`}
              >
                {hasChanges && (
                  <Button
                    onClick={handleReset}
                    variant="ghost"
                    className="shrink-0"
                  >
                    {t.jobs.clearAllFilters}
                  </Button>
                )}
                <div className="flex gap-2">
                  <Button onClick={handleApply} size="default">
                    {t.common.apply}
                  </Button>
                </div>
              </div>
            </DrawerFooter>
          ) : (
            <DrawerFooter>
              <Button onClick={() => setMobileView("main")} size="default">
                Done
              </Button>
            </DrawerFooter>
          )}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-xl max-h-[90vh] flex flex-col bg-background backdrop-blur-none text-left">
        <DialogHeader className="flex-shrink-0">
          <DialogTitle>{t.jobs.sort}</DialogTitle>
        </DialogHeader>
        <div className="py-4 overflow-y-auto flex-1 min-h-0 space-y-6">
          <div className="bg-white dark:bg-[#3A3A3A] rounded-lg p-4 space-y-3">
            <h3 className="text-base font-medium dark:text-gray-100">
              {t.jobs.sortBy}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {sortOptions.map((option) => {
                const isChecked = draftSortBy === option.id;
                return (
                  <label
                    key={option.id}
                    className="flex items-center space-x-3 cursor-pointer hover:bg-[#e4e4e4] dark:hover:bg-[#3a3a3a] rounded-[0.7rem] px-2 py-2"
                  >
                    <Checkbox
                      checked={isChecked}
                      onCheckedChange={() => setDraftSortBy(option.id)}
                      className="h-6 w-6 rounded-[4px] border-[#e4e4e4] bg-white dark:border-[#3a3a3a] dark:bg-[#2c2c2c] data-[state=checked]:bg-breneo-blue data-[state=checked]:border-breneo-blue"
                    />
                    <span className="text-sm text-gray-900 dark:text-gray-100">
                      {option.label}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="bg-white dark:bg-[#3A3A3A] rounded-lg p-4 space-y-3">
            <h3 className="text-base font-medium dark:text-gray-100">
              {t.jobs.datePosted}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {postedOptions.map((option) => {
                const isChecked = draftPostedWithin === option.id;
                return (
                  <label
                    key={option.id}
                    className="flex items-center space-x-3 cursor-pointer hover:bg-[#e4e4e4] dark:hover:bg-[#3a3a3a] rounded-[0.7rem] px-2 py-2"
                  >
                    <Checkbox
                      checked={isChecked}
                      onCheckedChange={() => setDraftPostedWithin(option.id)}
                      className="h-6 w-6 rounded-[4px] border-[#e4e4e4] bg-white dark:border-[#3a3a3a] dark:bg-[#2c2c2c] data-[state=checked]:bg-breneo-blue data-[state=checked]:border-breneo-blue"
                    />
                    <span className="text-sm text-gray-900 dark:text-gray-100">
                      {option.label}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
        <DialogFooter className="flex-shrink-0">
          <div
            className={`flex gap-3 w-full ${
              hasChanges ? "justify-between" : "justify-end"
            }`}
          >
            {hasChanges && (
              <Button
                onClick={handleReset}
                variant="ghost"
                size="icon"
                aria-label={t.common.clear}
                className="h-12 w-12 shrink-0 bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-600 dark:bg-red-950/30 dark:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-600 border-0"
              >
                <Trash2 className="h-5 w-5" />
              </Button>
            )}
            <div className="flex gap-2 ml-auto">
              <Button onClick={handleApply} variant="default" size="default">
                {t.common.apply}
              </Button>
            </div>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
