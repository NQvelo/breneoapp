import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { MobileBottomDockExtension } from "@/components/layout/mobileBottomDock";

type SwitchbarProps<T extends string> = {
  options: { value: T; label: string }[];
  value: T;
  onValueChange: (value: T) => void;
  layoutId: string;
  label?: string;
};

const pillSpring = {
  type: "spring" as const,
  stiffness: 500,
  damping: 40,
  mass: 1,
};

/** Shared segmented navigation, including the existing mobile dock treatment. */
export function Switchbar<T extends string>({
  options,
  value,
  onValueChange,
  layoutId,
  label,
}: SwitchbarProps<T>) {
  return (
    <MobileBottomDockExtension>
      <div className="mobile-attached-switcher fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 pt-2 pb-0 md:static md:translate-x-0 md:left-auto md:flex md:justify-start md:mb-4 md:w-auto">
        <motion.div
          layout
          role="group"
          aria-label={label}
          transition={pillSpring}
          className="mobile-attached-switcher-control relative inline-flex items-center gap-0 rounded-3xl border border-gray-200 bg-gray-100/95 p-1 shadow-[0_8px_32px_rgba(0,0,0,0.06)] backdrop-blur-xl dark:border-gray-800 dark:bg-[#242424]/80 dark:shadow-[0_8px_32px_rgba(0,0,0,0.2)] md:bg-white/95 dark:md:bg-[#242424]/80 md:shadow-sm"
        >
          {options.map((option) => {
            const isActive = value === option.value;
            return (
              <motion.button
                key={option.value}
                type="button"
                layout
                aria-pressed={isActive}
                onClick={() => onValueChange(option.value)}
                className={cn(
                  "relative shrink-0 whitespace-nowrap rounded-3xl px-6 py-2.5 text-sm outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-breneo-blue",
                  isActive
                    ? "font-bold text-gray-900 md:dark:text-gray-100"
                    : "font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200",
                )}
              >
                {isActive && (
                  <motion.div
                    layoutId={layoutId}
                    className="absolute inset-0 rounded-3xl bg-white shadow-sm md:bg-sky-100 dark:md:bg-gray-700"
                    transition={pillSpring}
                  />
                )}
                <span className="relative z-10">{option.label}</span>
              </motion.button>
            );
          })}
        </motion.div>
      </div>
    </MobileBottomDockExtension>
  );
}
