import type { Ref } from "react";
import { Star } from "@/components/icons";
import type { AtomPathItem } from "@/api/atoms";
import { cn } from "@/lib/utils";

interface AtomPathNodeProps {
  atom: AtomPathItem;
  statusLabels: {
    completed: string;
    available: string;
    locked: string;
  };
  onClick?: () => void;
  className?: string;
  nodeRef?: Ref<HTMLButtonElement>;
}

export function AtomPathNode({
  atom,
  statusLabels,
  onClick,
  className,
  nodeRef,
}: AtomPathNodeProps) {
  const isLocked = atom.status === "locked";
  const isAvailable = atom.status === "available";
  const isCompleted = atom.status === "completed";
  const isClickable = !isLocked;

  return (
    <button
      ref={nodeRef}
      type="button"
      disabled={isLocked}
      onClick={onClick}
      className={cn(
        "group flex w-[min(100%,220px)] flex-col items-center gap-2 text-center transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4",
        isClickable &&
          "cursor-pointer hover:translate-y-[2px] active:translate-y-[7px]",
        isLocked && "cursor-not-allowed",
        className,
      )}
    >
      <div
        className={cn(
          "relative flex flex-col items-center pt-8",
          isAvailable && "atom-current-float",
        )}
      >
        {isAvailable ? (
          <span className="absolute top-0 z-10 rounded-xl border border-primary/25 bg-white/95 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-primary shadow-[0_4px_0_rgba(1,191,255,0.2),0_6px_14px_rgba(1,191,255,0.18)] dark:border-primary/40 dark:bg-card">
            {statusLabels.available}
          </span>
        ) : null}

        <div className="relative">
          {isAvailable ? (
            <>
              <span
                aria-hidden="true"
                className="atom-current-ripple pointer-events-none absolute -inset-1 rounded-full border-2 border-breneo-blue/50"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-2 rounded-full bg-breneo-blue/20 blur-md motion-safe:animate-pulse"
              />
            </>
          ) : null}

          <div
            className={cn(
              "relative flex h-[4.75rem] w-[4.75rem] items-center justify-center overflow-hidden rounded-full border-2 transition-all duration-150",
              // Glossy curved top reflection for tactile 3D cap feel
              "before:pointer-events-none before:absolute before:inset-x-2.5 before:top-1.5 before:h-5 before:rounded-full before:bg-gradient-to-b before:from-white/50 before:to-transparent before:content-['']",
              (isCompleted || isAvailable) && [
                "border-sky-300/80 bg-gradient-to-b from-[#33cfff] via-breneo-blue to-[#0092d6] text-white",
                "shadow-[inset_0_3px_4px_rgba(255,255,255,0.45),inset_0_-3px_6px_rgba(3,105,161,0.45),0_8px_0_#0b6aa8,0_15px_22px_-6px_rgba(1,191,255,0.45)]",
                "dark:border-sky-300/60 dark:shadow-[inset_0_3px_4px_rgba(255,255,255,0.35),inset_0_-3px_6px_rgba(3,105,161,0.5),0_8px_0_#074f80,0_16px_26px_-6px_rgba(1,191,255,0.38)]",
              ],
              isClickable && [
                "group-hover:shadow-[inset_0_3px_4px_rgba(255,255,255,0.45),inset_0_-3px_6px_rgba(3,105,161,0.45),0_6px_0_#0b6aa8,0_11px_18px_-6px_rgba(1,191,255,0.4)]",
                "group-active:shadow-[inset_0_2px_4px_rgba(3,105,161,0.4),0_1px_0_#0b6aa8,0_4px_8px_-4px_rgba(1,191,255,0.35)]",
                "dark:group-hover:shadow-[inset_0_3px_4px_rgba(255,255,255,0.35),inset_0_-3px_6px_rgba(3,105,161,0.5),0_6px_0_#074f80,0_11px_18px_-6px_rgba(1,191,255,0.35)]",
                "dark:group-active:shadow-[inset_0_2px_4px_rgba(3,105,161,0.45),0_1px_0_#074f80,0_4px_8px_-4px_rgba(1,191,255,0.3)]",
              ],
              isLocked && [
                "border-slate-200 bg-gradient-to-b from-slate-100 via-slate-200 to-slate-300 text-slate-500",
                "shadow-[inset_0_2px_3px_rgba(255,255,255,0.75),inset_0_-2px_4px_rgba(100,116,139,0.2),0_8px_0_#94a3b8,0_12px_18px_-8px_rgba(15,23,42,0.2)]",
                "dark:border-white/10 dark:from-slate-700 dark:via-slate-800 dark:to-slate-900 dark:text-slate-400",
                "dark:shadow-[inset_0_2px_3px_rgba(255,255,255,0.12),inset_0_-2px_4px_rgba(0,0,0,0.4),0_8px_0_#1e293b,0_12px_18px_-8px_rgba(0,0,0,0.55)]",
              ],
            )}
          >
            <Star
              className={cn(
                "relative z-10 h-9 w-9 fill-current",
                (isCompleted || isAvailable) &&
                  "drop-shadow-[0_2px_2px_rgba(3,105,161,0.5)]",
                isLocked && "drop-shadow-[0_1px_1px_rgba(255,255,255,0.45)] dark:drop-shadow-none",
              )}
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      <div className="px-2">
        <p
          className={cn(
            "text-sm font-semibold leading-snug",
            isLocked && "text-muted-foreground",
            isAvailable && "text-foreground",
            isCompleted && "text-foreground",
          )}
        >
          {atom.title}
        </p>
        <p
          className={cn(
            "mt-0.5 text-xs font-medium uppercase tracking-wide",
            isCompleted && "text-breneo-blue",
            isAvailable && "hidden",
            isLocked && "text-muted-foreground",
          )}
        >
          {isCompleted
            ? statusLabels.completed
            : isAvailable
              ? statusLabels.available
              : statusLabels.locked}
        </p>
      </div>
    </button>
  );
}
