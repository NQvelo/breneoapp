import { useTheme } from "next-themes";
import {
  CircleCheck,
  CircleX,
  Info,
  LoaderCircle,
  TriangleAlert,
} from "lucide-react";
import { Toaster as Sonner, toast } from "sonner";
import { useMobile } from "@/hooks/use-mobile";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({
  position = "bottom-right",
  offset,
  ...props
}: ToasterProps) => {
  const { theme = "light" } = useTheme();
  const isMobile = useMobile();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      position={isMobile ? "top-center" : position}
      offset={
        isMobile ? "calc(env(safe-area-inset-top) + 4.5rem)" : offset
      }
      icons={{
        success: (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CircleCheck className="h-4 w-4" aria-hidden="true" />
          </span>
        ),
        info: (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400">
            <Info className="h-4 w-4" aria-hidden="true" />
          </span>
        ),
        warning: (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <TriangleAlert className="h-4 w-4" aria-hidden="true" />
          </span>
        ),
        error: (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-red-500/15 text-red-600 dark:text-red-400">
            <CircleX className="h-4 w-4" aria-hidden="true" />
          </span>
        ),
        loading: (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-primary">
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
          </span>
        ),
      }}
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-background/80 group-[.toaster]:text-foreground group-[.toaster]:border-border/70 group-[.toaster]:shadow-xl group-[.toaster]:rounded-2xl group-[.toaster]:backdrop-blur-xl",
          icon: "mr-3",
          description: "group-[.toast]:text-muted-foreground",
          actionButton:
            "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground group-[.toast]:rounded-md",
          cancelButton:
            "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground group-[.toast]:rounded-md",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
