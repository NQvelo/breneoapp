import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTheme } from "next-themes";
import { animate, motion, useMotionValue, useReducedMotion, type MotionValue } from "framer-motion";
import GlassSurface, { GlassLens } from "@/components/GlassSurface";
import { MobileBottomDockExtension } from "@/components/layout/mobileBottomDock";
import { cn } from "@/lib/utils";

type SwitchbarProps<T extends string> = {
  options: readonly { value: T; label: string; icon?: ReactNode }[];
  value: T;
  onValueChange: (value: T) => void;
  label?: string;
  className?: string;
  placement?: "dock" | "inline";
  animateOptions?: boolean;
};

// Some fonts have wider medium glyphs than bold ones. Reserve both widths.
function SegmentLabel({ text, active, opacity }: {
  text: string;
  active: boolean;
  opacity?: MotionValue<number>;
}) {
  return (
    <span className="grid min-w-0">
      <span
        aria-hidden="true"
        className={cn("invisible col-start-1 row-start-1", active ? "font-medium" : "font-bold")}
      >
        {text}
      </span>
      {opacity ? (
        <motion.span className="col-start-1 row-start-1" style={{ opacity }}>
          {text}
        </motion.span>
      ) : (
        <span className="col-start-1 row-start-1">{text}</span>
      )}
    </span>
  );
}

export function Switchbar<T extends string>({
  options,
  value,
  onValueChange,
  label,
  className,
  placement = "dock",
  animateOptions = false,
}: SwitchbarProps<T>) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const reduceMotion = useReducedMotion();
  const resize = animateOptions && !reduceMotion;
  const [displayed, setDisplayed] = useState(options);
  const opacity = useMotionValue(1);

  // Fade the secondary choices and their lens copies together. Swap the entire
  // set at zero opacity so the old and new labels never occupy the same frame.
  useEffect(() => {
    if (!resize) return;
    const changing = displayed.length !== options.length;
    const transition = animate(opacity, changing ? 0 : 1, {
      duration: changing ? 0.09 : 0.18,
      ease: changing ? "easeIn" : "easeOut",
      onComplete: () => {
        if (changing) setDisplayed(options);
      },
    });
    return () => transition.stop();
  }, [resize, displayed, options, opacity]);

  const items = resize && displayed.length !== options.length ? displayed : options;
  const labelOpacity = (index: number) => resize && index > 0 ? opacity : undefined;
  const activeIndex = items.findIndex((option) => option.value === value);
  const lensHandledPress = useRef(false);

  // The lens measures its own labels. Match the button grid even when labels wrap.
  const track = "grid w-full grid-flow-col auto-cols-auto rounded-3xl border p-1 max-md:p-[0.2rem]";
  const segment = "switchbar-segment flex min-w-0 items-center justify-center gap-1.5 rounded-3xl py-2.5 text-center max-md:py-[0.45rem] [overflow-wrap:anywhere]";
  const selected = isDark ? "font-bold text-white" : "font-bold text-[#111827]";
  const inactive = isDark ? "text-gray-300 hover:text-white" : "text-gray-500 hover:text-[#374151]";

  const surface = (
    <GlassSurface
      bare
      className={cn("max-w-full", isDark ? "bg-[#242424]" : "bg-[#fff]")}
      width="max-content"
      height="auto"
      borderRadius={24}
      elasticity={0.35}
      onPointerDown={() => { lensHandledPress.current = false; }}
    >
      <div role="group" aria-label={label} className={cn(track, isDark ? "border-[#404040]" : "border-[#e5e7eb]")}>
        {items.map((option, index) => {
          const active = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-label={option.label}
              aria-pressed={active}
              onClick={(event) => {
                // Pointer-up already committed the lens. Keep keyboard and fallback clicks.
                if (event.detail > 0 && lensHandledPress.current) return;
                onValueChange(option.value);
              }}
              className={cn(
                segment,
                "outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-breneo-blue",
                active ? selected : cn("font-medium", inactive),
              )}
            >
              {option.icon}
              <SegmentLabel text={option.label} active={active} opacity={labelOpacity(index)} />
            </button>
          );
        })}
      </div>
      {activeIndex >= 0 && (
        <GlassLens
          control="segments"
          value={activeIndex}
          opaque
          tint={isDark ? "#34516b" : "#d9f1fe"}
          onChange={(index) => {
            lensHandledPress.current = true;
            if (items[index] && index !== activeIndex) onValueChange(items[index].value);
          }}
        >
          <div className={cn(track, "border-transparent")}>
            {items.map((option, index) => (
              <span key={option.value} className={cn(segment, selected)}>
                {option.icon}
                <SegmentLabel text={option.label} active opacity={labelOpacity(index)} />
              </span>
            ))}
          </div>
        </GlassLens>
      )}
    </GlassSurface>
  );

  // Keep the lens mounted and resize the whole control as choices appear or disappear.
  const control = resize ? (
    <motion.div
      layout
      layoutDependency={items.length}
      className="w-max max-w-full"
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
    >
      {surface}
    </motion.div>
  ) : surface;

  if (placement === "inline") {
    return <div className={cn("switchbar-fit w-full min-w-0", className)}>{control}</div>;
  }

  return (
    <MobileBottomDockExtension>
      <div className={cn("switchbar-fit mobile-attached-switcher fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 pt-2 pb-0 md:static md:translate-x-0 md:left-auto md:flex md:justify-start md:mb-4 md:w-auto", className)}>
        {control}
      </div>
    </MobileBottomDockExtension>
  );
}
