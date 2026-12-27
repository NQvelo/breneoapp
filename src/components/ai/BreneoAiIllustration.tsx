import React from "react";
import { Lottie } from "lottie-react";
import { cn } from "@/lib/utils";

export const BRENEO_AI_ANIMATION_SRC =
  "/lovable-uploads/breneo-ai-chat-animation.json";
export const BRENEO_AI_ROTATE_ANIMATION_SRC =
  "/lovable-uploads/breneo-ai-rotate.json";
export const BRENEO_AI_GLASS_ANIMATION_SRC =
  "/lovable-uploads/breneo-ai-glass.json";
export const BRENEO_AI_IMAGE_SRC = "/lovable-uploads/breneo-ai-chat.png";

export interface BreneoAiIllustrationProps {
  /** Use the animated Lottie character (default true) or static PNG avatar. */
  animated?: boolean;
  /** Apply the gentle floating keyframe animation from index.css (default true when animated). */
  floating?: boolean;
  /** Override the Lottie JSON URL when animated. */
  animationSrc?: string;
  /** Container size classes; defaults to `h-12 w-12`. */
  className?: string;
  /** Optional aria-label; when omitted, renders as decorative. */
  label?: string;
}

/**
 * Reusable Breneo AI character illustration.
 * Uses the existing `/lovable-uploads/breneo-ai-chat-animation.json` Lottie asset
 * and `/lovable-uploads/breneo-ai-chat.png` static asset with `.breneo-ai-chat-float`.
 */
export const BreneoAiIllustration: React.FC<BreneoAiIllustrationProps> = ({
  animated = true,
  floating = true,
  animationSrc = BRENEO_AI_ANIMATION_SRC,
  className,
  label,
}) => {
  if (!animated) {
    return (
      <img
        src={BRENEO_AI_IMAGE_SRC}
        alt={label ?? "Breneo AI"}
        className={cn(
          "h-10 w-10 shrink-0 rounded-full bg-white object-contain dark:bg-[#242424]",
          className,
        )}
      />
    );
  }

  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        "relative inline-flex h-12 w-12 shrink-0 items-center justify-center",
        className,
      )}
    >
      <span
        className={cn(
          "absolute inset-0",
          floating && "breneo-ai-chat-float",
        )}
      >
        <Lottie
          src={animationSrc}
          loop
          autoplay
          aria-hidden="true"
          className="h-full w-full"
        />
      </span>
    </span>
  );
};
