export type ContentType = "markdown" | "code" | "math_formula" | "rich_text";

export interface ContentCard {
  card_index: number;
  content_type: ContentType;
  content_body: string;
}

export interface Profession {
  id: number;
  title: string;
  description: string;
  skills: string[];
  market_popularity: { year: string; value: number }[];
  relevant_courses: string[];
  created_at: string;
  updated_at: string;
}

export interface ProfessionAssignment {
  id: number;
  profession: Profession;
  match_score: number;
  created_at: string;
}

export type AtomQuizOptionIndex = 0 | 1 | 2;

export interface AtomQuizQuestion {
  question?: string;
  options: string[];
  correct_index?: number;
  explanation?: string;
}

export interface AtomMultiQuiz {
  questions: AtomQuizQuestion[];
}

export interface AtomSingleQuiz {
  question?: string;
  options: string[];
}

export type AtomQuiz = AtomMultiQuiz | AtomSingleQuiz;

export interface AtomLesson {
  title: string;
  content_cards: ContentCard[];
  quiz?: AtomQuiz;
}

export interface Atom {
  id: number;
  profession_id: number;
  profession_title: string;
  title: string;
  sequence_order: number;
  content_cards: ContentCard[];
  lessons?: AtomLesson[];
  quiz: AtomQuiz;
  /** Total atoms in this profession path (when returned by API). */
  total_atoms?: number;
  /** Lightweight path preview (when returned by API). */
  path_atoms?: {
    id: number;
    title: string;
    sequence_order: number;
  }[];
}

export interface AtomCheckQuestionResult {
  atom_id: number;
  question_index: number;
  selected_option_index: AtomQuizOptionIndex;
  is_correct: boolean;
  correct_index: number;
  explanation: string;
}

export interface AtomQuizQuestionResult {
  question_index: number;
  is_correct: boolean;
  correct_index: number;
  explanation: string;
}

export interface AtomSubmitResult {
  atom_id: number;
  profession_id: number;
  score_percentage: number;
  is_completed: boolean;
  requires_retake: boolean;
  passed: boolean;
  is_correct: boolean;
  correct_index: number;
  explanation: string;
  correct_count?: number;
  total_questions?: number;
  results?: AtomQuizQuestionResult[];
  last_attempted_at: string;
}

export type NextAtomErrorReason =
  | "profession_not_found"
  | "no_atoms"
  | "all_completed"
  | "unknown";

export interface NextAtomResult {
  atom: Atom | null;
  errorReason?: NextAtomErrorReason;
  errorDetail?: string;
}
