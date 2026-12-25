import * as React from "react";
import { Button as GlisseButton, type ButtonProps } from "glisse";
import { useTheme } from "next-themes";
import { X } from "@/components/icons";
import { cn } from "@/lib/utils";

export interface GlassCloseButtonProps extends Omit<ButtonProps, "icon" | "variant"> {
  iconClassName?: string;
}

export const GlassCloseButton = React.forwardRef<
  HTMLButtonElement,
  GlassCloseButtonProps
>(({ className, iconClassName, style, ...props }, ref) => {
  const { resolvedTheme } = useTheme();
  const themeAttr = resolvedTheme === "dark" ? "dark" : "light";

  return (
    <GlisseButton
      ref={ref}
      type="button"
      variant="glass"
      data-theme={themeAttr}
      aria-label="Close"
      icon={<X className={cn("h-4 w-4", iconClassName)} />}
      style={{
        ...(themeAttr === "light"
          ? ({ "--lg-edge": "rgb(0 0 0 / 0.16)" } as React.CSSProperties)
          : undefined),
        ...style,
      }}
      className={cn("!h-10 !w-10 !p-0 shrink-0", className)}
      {...props}
    />
  );
});
GlassCloseButton.displayName = "GlassCloseButton";
