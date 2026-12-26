import type {
  Atom,
  AtomQuizOptionIndex,
  AtomSubmitResult,
} from "@/api/atoms";
import { StoryContainer } from "./StoryContainer";

interface AtomStoryViewerProps {
  atom: Atom;
  onSubmit: (selectedIndexes: AtomQuizOptionIndex[]) => Promise<AtomSubmitResult>;
  onComplete: (result: AtomSubmitResult) => void;
  onClose?: () => void;
  className?: string;
}

export function AtomStoryViewer({
  atom,
  onSubmit,
  onComplete,
  onClose,
  className,
}: AtomStoryViewerProps) {
  return (
    <StoryContainer
      cards={atom.content_cards}
      lessons={atom.lessons}
      quiz={atom.quiz}
      atomTitle={atom.title}
      lessonTitle={atom.profession_title}
      onSubmit={onSubmit}
      onComplete={onComplete}
      onClose={onClose}
      className={className}
    />
  );
}
