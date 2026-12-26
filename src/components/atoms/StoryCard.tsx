import type { ContentCard } from "@/api/atoms";
import { ContentRenderer, splitCardHeading } from "./ContentRenderer";
import { cn } from "@/lib/utils";

interface StoryCardProps {
  card: ContentCard;
  title?: string;
  className?: string;
}

export function StoryCard({ card, title, className }: StoryCardProps) {
  const { title: extractedTitle, bodyCard } = splitCardHeading(card);
  const displayTitle = title ?? extractedTitle;

  return (
    <div className={cn("flex w-full flex-col gap-3", className)}>
      {displayTitle ? (
        <h2 className="text-lg font-semibold text-foreground">
          {displayTitle}
        </h2>
      ) : null}
      <ContentRenderer card={bodyCard} />
    </div>
  );
}
