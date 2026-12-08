import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import type { AtomPathItem } from "@/api/atoms";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface FloatingAtomTopicCardProps {
  atom: AtomPathItem;
  actionLabel: string;
  onAction: (atom: AtomPathItem) => void;
  regionLabel?: string;
  className?: string;
}

/**
 * Floating bottom topic navigation card showing the active atom title
 * and primary action button with a matching page-background fade behind it.
 */
export function FloatingAtomTopicCard({
  atom,
  actionLabel,
  onAction,
  regionLabel,
  className,
}: FloatingAtomTopicCardProps) {
  const titleId = useId();
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 1023px)").matches
      : false,
  );

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsCompactViewport(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const content = (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 bottom-0 z-30 flex transform-gpu justify-center bg-gradient-to-t from-background from-40% via-background/85 to-transparent px-4 pt-14 pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] sm:px-6 md:left-[17rem] md:pb-6 lg:sticky lg:inset-auto lg:bottom-0 lg:left-auto lg:mt-auto lg:w-full lg:transform-none lg:px-0 lg:pt-14 lg:pb-6",
        className,
      )}
    >
      <Card
        role="region"
        aria-label={regionLabel ?? atom.title}
        className={cn(
          "pointer-events-auto w-full max-w-[340px] rounded-3xl border border-border/80 bg-card lg:bg-card/95 lg:backdrop-blur-md",
          "shadow-[0_14px_38px_-10px_rgba(15,23,42,0.16),0_4px_14px_rgba(0,0,0,0.06)]",
          "dark:border-white/10 dark:bg-card dark:lg:bg-card/95 dark:shadow-[0_18px_46px_-10px_rgba(0,0,0,0.65),0_0_0_1px_rgba(255,255,255,0.06)]",
        )}
      >
        <CardContent className="p-4 sm:p-5">
          <div
            key={atom.id}
            className="flex flex-col items-center gap-3.5 text-center animate-in fade-in-0 duration-200 motion-reduce:animate-none"
          >
            <h2
              id={titleId}
              className="line-clamp-2 text-base font-semibold leading-snug text-card-foreground sm:text-lg"
            >
              {atom.title}
            </h2>
            <Button
              type="button"
              variant="default"
              size="lg"
              fullWidth
              aria-describedby={titleId}
              onClick={() => onAction(atom)}
              className="shadow-sm hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100"
            >
              {actionLabel}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  if (isCompactViewport && typeof document !== "undefined") {
    return createPortal(content, document.body);
  }

  return content;
}
