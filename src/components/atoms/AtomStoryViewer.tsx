import type {
  Atom,
  AtomCheckQuestionResult,
  AtomQuizOptionIndex,
  AtomSubmitResult,
} from "@/api/atoms";
import { StoryContainer } from "./StoryContainer";

interface AtomStoryViewerProps {
  atom: Atom;
  onSubmit: (selectedIndexes: AtomQuizOptionIndex[]) => Promise<AtomSubmitResult>;
  onCheckQuestion?: (
    questionIndex: number,
    selectedOptionIndex: AtomQuizOptionIndex,
  ) => Promise<AtomCheckQuestionResult>;
  onComplete: (result: AtomSubmitResult) => void;
  onClose?: () => void;
  className?: string;
}

export function AtomStoryViewer({
  atom,
  onSubmit,
  onCheckQuestion,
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
      onCheckQuestion={onCheckQuestion}
      onComplete={onComplete}
      onClose={onClose}
      className={className}
    />
  );
}
