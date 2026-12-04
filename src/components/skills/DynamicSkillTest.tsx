import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext"; // corrected relative path
import apiClient from "@/api/auth/apiClient";
import { Button } from "@/components/ui/button";
import { ChevronRight, Award, CheckCircle2, AlertCircle } from "@/components/icons";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

export function AssessmentFooter({ children }: { children: React.ReactNode }) {
  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-[#eef3ff] dark:border-white/10 dark:bg-[#12141a]">
      <div className="mx-auto flex max-w-xl items-center gap-3 px-5 py-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] md:pb-4">
        {children}
      </div>
    </div>,
    document.body,
  );
}

function AssessmentOption({
  label,
  number,
  selected,
  onClick,
}: {
  label: string;
  number: number;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "flex w-full min-h-[4.5rem] items-center gap-4 rounded-3xl border bg-white px-5 py-5 text-left shadow-sm transition dark:bg-[#242424]",
        selected
          ? "border-breneo-blue ring-2 ring-breneo-blue/20"
          : "border-transparent hover:border-breneo-blue/30",
      )}
    >
      <span
        className={cn(
          "flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-xs font-medium",
          selected
            ? "bg-breneo-blue text-white"
            : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
        )}
      >
        {number}
      </span>
      <span className="text-base font-medium">{label}</span>
    </button>
  );
}

// Interfaces
export interface Question {
  id?: number;
  questiontext?: string; // API returns this field for soft skills
  text?: string;
  question?: string; // Alternative field name for question text
  skill?: string;
  option1?: string;
  option2?: string;
  option3?: string;
  option4?: string;
  correct_option?: string;
  difficulty?: string;
  RoleMapping?: string;
  type?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any; // Allow any additional properties
}

interface CareerOption {
  id: number;
  text: string;
  RoleMapping: string;
}

interface Result {
  total_score?: number;
  total_questions?: number;
  final_role?: string;
  score_per_skill?: Record<string, string>;
  results?: Record<
    string,
    {
      percentage: string;
      recommendation: string;
    }
  >;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tech?: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  soft?: any;
}

interface DynamicSkillTestProps {
  onPhaseChange?: (phase: "career" | "assessment" | "finished") => void;
  onTechQChange?: (question: Question | null) => void;
  onSoftQChange?: (question: Question | null) => void;
}

export function DynamicSkillTest({
  onPhaseChange,
  onTechQChange,
  onSoftQChange,
}: DynamicSkillTestProps = {}) {
  const { user } = useAuth(); // ✅ get current user
  const navigate = useNavigate();
  const [phase, setPhase] = useState<"career" | "assessment" | "finished">(
    "career",
  );

  // State variables
  const [careerQuestions, setCareerQuestions] = useState<any[]>([]);
  const [careerIndex, setCareerIndex] = useState(0);
  const [careerAnswers, setCareerAnswers] = useState<any[]>([]);
  const [roleMapping, setRoleMapping] = useState<string | null>(null);
  const [selectedCareerAnswer, setSelectedCareerAnswer] = useState<
    string | null
  >(null);

  const [techSession, setTechSession] = useState<any>(null);
  const [softSession, setSoftSession] = useState<any>(null);
  const [currentTechQ, setCurrentTechQ] = useState<Question | null>(null);
  const [currentSoftQ, setCurrentSoftQ] = useState<Question | null>(null);
  const [techDone, setTechDone] = useState(false);
  const [softDone, setSoftDone] = useState(false);
  const [results, setResults] = useState<Result | null>(null);
  const [isCalculatingResults, setIsCalculatingResults] = useState(false);
  const [loadingMessageIndex, setLoadingMessageIndex] = useState(0);
  const [selectedTechAnswer, setSelectedTechAnswer] = useState<string | null>(
    null,
  );
  const [selectedSoftAnswer, setSelectedSoftAnswer] = useState<string | null>(
    null,
  );
  const [questionKey, setQuestionKey] = useState(0);
  const numQuestions = 5;

  // Loading messages to display during calculation
  const loadingMessages = [
    "📊 ვითვლით თქვენს შედეგებს...",
    "🧮 ვიწყებთ ანალიზს...",
    "💡 ვადგენთ უნარებს...",
    "🎯 ვპოულობთ საუკეთესო მატჩს...",
    "✨ თითქმის მზადაა...",
  ];

  // Cycle through loading messages
  useEffect(() => {
    if (isCalculatingResults) {
      const interval = setInterval(() => {
        setLoadingMessageIndex((prev) => (prev + 1) % 5);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isCalculatingResults]);

  // Notify parent of phase changes
  useEffect(() => {
    if (onPhaseChange) {
      onPhaseChange(phase);
    }
  }, [phase, onPhaseChange]);

  // Notify parent of tech question changes
  useEffect(() => {
    if (onTechQChange) {
      onTechQChange(currentTechQ);
    }
  }, [currentTechQ, onTechQChange]);

  // Notify parent of soft question changes
  useEffect(() => {
    if (onSoftQChange) {
      onSoftQChange(currentSoftQ);
    }
  }, [currentSoftQ, onSoftQChange]);

  // Load career questions
  useEffect(() => {
    if (phase === "career") {
      apiClient
        .get(`/api/career-questions-random/?limit=${numQuestions}`)
        .then((res) => setCareerQuestions(res.data))
        .catch((err) => console.error(err));
    }
  }, [phase]);

  // Save test results
  const saveTestResults = async (resultsToSave: any) => {
    if (!user) {
      console.warn("No user found, cannot save test results");
      return;
    }
    try {
      // console.log("💾 Saving test results for user:", user.id);
      // console.log("💾 Raw test results data:", resultsToSave);

      // Validate and convert to numbers
      const totalScore = Number(resultsToSave.total_score);
      const totalQuestions = Number(resultsToSave.total_questions);

      // console.log("🔍 Validation check:");
      // console.log(
      //   "  - Total Score (raw):",
      //   resultsToSave.total_score,
      //   "Type:",
      //   typeof resultsToSave.total_score
      // );
      // console.log(
      //   "  - Total Questions (raw):",
      //   resultsToSave.total_questions,
      //   "Type:",
      //   typeof resultsToSave.total_questions
      // );
      // console.log(
      //   "  - Total Score (converted):",
      //   totalScore,
      //   "isNaN:",
      //   isNaN(totalScore)
      // );
      // console.log(
      //   "  - Total Questions (converted):",
      //   totalQuestions,
      //   "isNaN:",
      //   isNaN(totalQuestions)
      // );

      // Validate values are numbers
      if (isNaN(totalScore) || isNaN(totalQuestions)) {
        // console.error("❌ Invalid score values detected!");
        // console.error(
        //   "  - total_score:",
        //   resultsToSave.total_score,
        //   "→",
        //   totalScore
        // );
        // console.error(
        //   "  - total_questions:",
        //   resultsToSave.total_questions,
        //   "→",
        //   totalQuestions
        // );
      }

      // Clean and prepare payload - ensure all fields are defined and serializable
      // Combine tech and soft skills into skills_json as required by backend
      const skillsJson = {
        tech: resultsToSave.tech_score_per_skill || {},
        soft: resultsToSave.soft_score_per_skill || {},
      };

      const payload = {
        user: user.id,
        total_score: totalScore, // Use converted number
        total_questions: totalQuestions, // Use converted number
        final_role: resultsToSave.final_role || "N/A",
        skills_json: skillsJson, // Required field by Django backend
        career_answers: resultsToSave.career_answers || [],
      };

      // console.log(
      //   "📦 Final payload being sent:",
      //   JSON.stringify(payload, null, 2)
      // );
      // console.log("📦 Payload types:", {
      //   user: typeof payload.user,
      //   total_score: typeof payload.total_score,
      //   total_questions: typeof payload.total_questions,
      //   final_role: typeof payload.final_role,
      // });

      // Send data with user ID to Django backend
      const response = await apiClient.post("/api/skilltest/save/", payload);

      // console.log("✅ Test results saved successfully!");
      // console.log("✅ Response:", response.data);
      // console.log("✅ Saved total_score:", payload.total_score);
      // console.log("✅ Saved total_questions:", payload.total_questions);

      // Redirect to skill-path page
      navigate("/skill-path");
    } catch (err: any) {
      console.error("❌ Error saving test results:");
      console.error("Full error object:", err);

      // Log axios error details
      if (err.response) {
        console.error("❌ Response status:", err.response.status);
        console.error(
          "❌ Response data:",
          JSON.stringify(err.response.data, null, 2),
        );
        console.error("❌ Response headers:", err.response.headers);
      } else if (err.request) {
        console.error("❌ No response received:", err.request);
      } else {
        console.error("❌ Error setting up request:", err.message);
      }
    }
  };

  // Career answer selection
  const selectCareerAnswer = (option: CareerOption) => {
    setSelectedCareerAnswer(option.text);
    if (!roleMapping) setRoleMapping(option.RoleMapping);
  };

  // Career answer submission
  const submitCareerAnswer = () => {
    if (!selectedCareerAnswer) return;

    const question = careerQuestions[careerIndex];
    setCareerAnswers((prev) => [
      ...prev,
      { questionId: question.id, answer: selectedCareerAnswer },
    ]);

    setSelectedCareerAnswer(null);

    if (careerIndex + 1 < careerQuestions.length) {
      setCareerIndex(careerIndex + 1);
      setQuestionKey((prev) => prev + 1);
    } else {
      setPhase("assessment");
      void startAssessments();
      setQuestionKey((prev) => prev + 1);
    }
  };

  // Start tech & soft assessments
  const startAssessments = async () => {
    try {
      // console.log("🚀 Starting assessments...");

      // Start tech assessment
      // console.log("⚡ Starting tech assessment with params:", {
      //   num_questions: numQuestions,
      //   RoleMapping: roleMapping,
      // });

      const techRes = await apiClient.post("/api/start-assessment/", {
        num_questions: numQuestions,
        RoleMapping: roleMapping,
      });

      // console.log("✅ Tech Response:", techRes.data);
      setTechSession(techRes.data);
      setCurrentTechQ(techRes.data.questions[0]);
      setQuestionKey((prev) => prev + 1);

      // Start soft skills assessment
      // console.log("🌟 Starting SOFT SKILLS assessment with params:", {
      // num_questions: numQuestions,
      // });

      const softRes = await apiClient.post("/api/soft/start/", {
        num_questions: numQuestions,
      });

      // console.log("✅ SOFT SKILLS API Response - Full Data:", softRes.data);
      // console.log("🔍 SOFT SKILLS Response Keys:", Object.keys(softRes.data));

      setSoftSession(softRes.data);

      // Deep debug of soft response structure
      // console.log("🔍 SOFT SKILLS - Response Details:", {
      //   session_id: softRes.data?.session_id,
      //   first_question: softRes.data?.first_question,
      //   questions: softRes.data?.questions,
      //   question: softRes.data?.question,
      //   text: softRes.data?.text,
      //   option1: softRes.data?.option1,
      //   option2: softRes.data?.option2,
      //   option3: softRes.data?.option3,
      //   option4: softRes.data?.option4,
      //   hasQuestionsArray: Array.isArray(softRes.data?.questions),
      //   questionsLength: softRes.data?.questions?.length,
      // });

      // Try multiple possible response structures
      let softQuestion = null;

      if (softRes.data.first_question) {
        // console.log(
        //   "✅ Found first_question field:",
        //   softRes.data.first_question
        // );
        softQuestion = softRes.data.first_question;
      } else if (softRes.data.questions && softRes.data.questions[0]) {
        // console.log(
        //   "✅ Found questions array, using first item:",
        //   softRes.data.questions[0]
        // );
        softQuestion = softRes.data.questions[0];
      } else if (softRes.data.question) {
        // console.log("✅ Found question field:", softRes.data.question);
        softQuestion = softRes.data.question;
      } else {
        // console.log(
        //   "⚠️ No question found in expected fields, using full response:",
        //   softRes.data
        // );
        softQuestion = softRes.data;
      }

      // console.log("🔍 Setting soft question to:", softQuestion);
      // console.log(
      //   "🔍 Soft question has keys:",
      //   Object.keys(softQuestion || {})
      // );

      // Store first question in session for use after the technical assessment.
      const softSessionWithQuestion = {
        ...softRes.data,
        first_question: softQuestion,
      };
      setSoftSession(softSessionWithQuestion);

      // console.log("✅ Assessments started successfully");
    } catch (err) {
      // console.error("❌ Error starting assessments:", err);
      if (err instanceof Error) {
        // console.error("Error message:", err.message);
      }
    }
  };

  // Submit tech answer
  const submitTechAnswer = async () => {
    if (!techSession || !currentTechQ || !selectedTechAnswer) return;
    try {
      const res = await apiClient.post("/api/submit-answer/", {
        session_id: techSession.session_id,
        question_text: currentTechQ.text,
        answer: selectedTechAnswer,
      });
      setSelectedTechAnswer(null);
      if (res.data.next_question) {
        setCurrentTechQ(res.data.next_question);
        setQuestionKey((prev) => prev + 1);
      } else {
        setTechDone(true);
        setCurrentTechQ(null);
        setQuestionKey((prev) => prev + 1);
        void loadSoftQuestions();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Submit soft answer
  const submitSoftAnswer = async () => {
    if (!softSession || !currentSoftQ || !selectedSoftAnswer) return;
    try {
      // console.log("🔍 Submitting soft answer:", {
      //   session: softSession,
      //   sessionId: softSession?.session_id,
      //   currentQuestion: currentSoftQ,
      //   currentQuestionKeys: currentSoftQ ? Object.keys(currentSoftQ) : [],
      //   answer: selectedSoftAnswer,
      // });

      // Get the question text from various possible fields
      const questionText =
        currentSoftQ.questiontext ||
        currentSoftQ.text ||
        currentSoftQ.question ||
        "";

      // console.log("🔍 Question text being sent:", questionText);

      const requestPayload = {
        session_id: softSession.session_id,
        question_text: questionText,
        answer: selectedSoftAnswer,
      };

      // console.log("🔍 Request payload:", requestPayload);

      const res = await apiClient.post("/api/soft/submit/", requestPayload);

      // console.log("🔍 Soft answer response:", res.data);

      setSelectedSoftAnswer(null);

      if (res.data.next_question) {
        // console.log("✅ Got next question:", res.data.next_question);
        setCurrentSoftQ(res.data.next_question);
        setQuestionKey((prev) => prev + 1);
      } else {
        // console.log("✅ Soft questions completed");
        setSoftDone(true);
        setCurrentSoftQ(null);
        finishSoftAssessment();
      }
    } catch (err) {
      // console.error("❌ Error submitting soft answer:", err);
      // Log the full error details
      if (err instanceof Error) {
        console.error("Error details:", err.message);
      }
    }
  };

  const loadSoftQuestions = async () => {
    void finishTechAssessment();
    if (softSession) {
      try {
        // Check if soft session has first question stored
        let softQuestion = null;

        if (softSession.first_question) {
          softQuestion = softSession.first_question;
        } else if (softSession.questions && softSession.questions[0]) {
          softQuestion = softSession.questions[0];
        } else if (softSession.question) {
          softQuestion = softSession.question;
        } else {
          // If not stored, get it from API
          const softRes = await apiClient.post("/api/soft/next/", {
            session_id: softSession.session_id,
          });

          if (softRes.data.next_question) {
            softQuestion = softRes.data.next_question;
          } else if (softRes.data.question) {
            softQuestion = softRes.data.question;
          } else if (softRes.data.first_question) {
            softQuestion = softRes.data.first_question;
          } else {
            softQuestion = softRes.data;
          }
        }

        if (softQuestion) {
          setCurrentSoftQ(softQuestion);
          setQuestionKey((prev) => prev + 1);
        } else {
          console.error("❌ No soft question found");
        }
      } catch (err) {
        console.error("❌ Error getting first soft question:", err);
      }
    }
  };

  const finishTechAssessment = async () => {
    if (!techSession) return;
    try {
      // console.log(
      //   "🔍 Finishing tech assessment with session:",
      //   techSession.session_id
      // );
      const res = await apiClient.post("/api/finish-assessment/", {
        session_id: techSession.session_id,
      });
      // console.log("✅ Tech assessment finish response:", res.data);
      // console.log("✅ Tech response keys:", Object.keys(res.data));
      // console.log("✅ Tech total_score:", res.data.total_score);
      // console.log("✅ Tech total_questions:", res.data.total_questions);
      setResults((prev) => ({ ...prev, tech: res.data }));
    } catch (err) {
      console.error("❌ Error finishing tech assessment:", err);
    }
  };

  const finishSoftAssessment = async () => {
    if (!softSession) return;
    try {
      console.log(
        "🔍 Finishing soft assessment with session:",
        softSession.session_id,
      );
      const res = await apiClient.post("/api/soft/finish/", {
        session_id: softSession.session_id,
      });
      // console.log("✅ Soft assessment finish response:", res.data);
      // console.log("✅ Soft response keys:", Object.keys(res.data));
      // console.log("✅ Soft total_score:", res.data.total_score);
      // console.log("✅ Soft total_questions:", res.data.total_questions);
      setResults((prev) => ({ ...prev, soft: res.data }));
    } catch (err) {
      console.error("❌ Error finishing soft assessment:", err);
    }
  };

  // Render skill results helper with visual progress bars
  const renderSkillResults = (skills: Record<string, string>) =>
    Object.entries(skills)
      .filter(([_, pct]) => parseFloat(pct.replace("%", "")) > 0)
      .map(([skill, pct]) => {
        const percentage = parseFloat(pct.replace("%", ""));
        const isStrong = percentage >= 70;
        return (
          <div
            key={skill}
            className="mb-3 p-3 bg-gray-50 dark:bg-muted rounded-lg"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium dark:text-foreground">
                {skill}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-gray-700 dark:text-foreground">
                  {pct}
                </span>
                {isStrong ? (
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-orange-600" />
                )}
              </div>
            </div>
            <Progress
              value={percentage}
              className={`h-2 ${
                isStrong
                  ? "bg-green-100 dark:bg-green-900/30"
                  : "bg-orange-100 dark:bg-orange-900/30"
              }`}
            />
            <div className="text-xs mt-1 text-gray-600 dark:text-gray-400">
              {isStrong ? "Strong" : "Needs Improvement"}
            </div>
          </div>
        );
      });

  // Save final results when both assessments are done
  useEffect(() => {
    if (techDone && softDone && results && user) {
      // Start loading state
      setIsCalculatingResults(true);
      setLoadingMessageIndex(0);

      // Debug logging
      // console.log("🔍 Full results object:", results);
      // console.log("🔍 Tech results:", results.tech);
      // console.log("🔍 Soft results:", results.soft);

      // Extract scores - try from API response first, fallback to calculating from score_per_skill
      let techScore = results.tech?.total_score;
      let softScore = results.soft?.total_score;
      let techQuestions = results.tech?.total_questions;
      let softQuestions = results.soft?.total_questions;

      // If backend doesn't provide scores, calculate from skill percentages
      if (!techScore && results.tech?.score_per_skill) {
        // console.log("⚡ Calculating tech score from skill percentages");
        const skillScores = Object.values(results.tech.score_per_skill).map(
          (pct: string) => parseFloat(pct.replace("%", "")),
        );
        const avgScore =
          skillScores.reduce((sum, val) => sum + val, 0) / skillScores.length;
        techScore = Math.round((avgScore * numQuestions) / 100);
        techQuestions = numQuestions;
        // console.log(
        //   "⚡ Calculated tech score:",
        //   techScore,
        //   "from avg percentage:",
        //   avgScore
        // );
      }

      if (!softScore && results.soft?.score_per_skill) {
        // console.log("🌟 Calculating soft score from skill percentages");
        const skillScores = Object.values(results.soft.score_per_skill).map(
          (pct: string) => parseFloat(pct.replace("%", "")),
        );
        const avgScore =
          skillScores.reduce((sum, val) => sum + val, 0) / skillScores.length;
        softScore = Math.round((avgScore * numQuestions) / 100);
        softQuestions = numQuestions;
        // console.log(
        //   "🌟 Calculated soft score:",
        //   softScore,
        //   "from avg percentage:",
        //   avgScore
        // );
      }

      // Use defaults if still undefined
      techScore = techScore || 0;
      softScore = softScore || 0;
      techQuestions = techQuestions || 0;
      softQuestions = softQuestions || 0;

      // console.log("📊 Final score extraction:");
      // console.log("  - Tech Score:", techScore, "Questions:", techQuestions);
      // console.log("  - Soft Score:", softScore, "Questions:", softQuestions);

      const totalScore = techScore + softScore;
      const totalQuestions = techQuestions + softQuestions;

      // console.log("📊 Calculated totals:");
      // console.log("  - Total Score:", totalScore);
      // console.log("  - Total Questions:", totalQuestions);

      // Validate the values are actual numbers
      if (isNaN(totalScore) || isNaN(totalQuestions) || totalQuestions === 0) {
        // console.error("❌ Invalid calculated values:", {
        //   totalScore,
        //   totalQuestions,
        // });
        console.error("❌ Trying to save with numQuestions:", numQuestions * 2);
        // Fallback to using known question count
        const fallbackQuestions = numQuestions * 2; // career + tech + soft (we have 2 main assessments)
        const fallbackScore = totalScore || 0;
        console.log("❌ Using fallback values:", {
          fallbackScore,
          fallbackQuestions,
        });
      }

      const finalRole =
        results.soft?.final_role || results.tech?.final_role || "N/A";

      // Prepare data in snake_case for Django backend
      const resultsToSave = {
        total_score: totalScore || 0,
        total_questions: totalQuestions || numQuestions * 2,
        final_role: finalRole,
        tech_score_per_skill: results.tech?.score_per_skill || {},
        soft_score_per_skill: results.soft?.score_per_skill || {},
        career_answers: careerAnswers,
      };

      // console.log("📊 Final results to save:", resultsToSave);
      // console.log("📊 Type check:", {
      //   total_score_type: typeof resultsToSave.total_score,
      //   total_questions_type: typeof resultsToSave.total_questions,
      //   total_score_value: resultsToSave.total_score,
      //   total_questions_value: resultsToSave.total_questions,
      // });

      // Wait 10 seconds before saving and redirecting
      setTimeout(() => {
        console.log("✅ 10 seconds passed, saving results now");
        setIsCalculatingResults(false);
        setPhase("finished");
        saveTestResults(resultsToSave);
      }, 10000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [techDone, softDone, results, user]);

  // ----- RENDER LOGIC -----
  if (phase === "career" && careerQuestions.length > 0) {
    const q = careerQuestions[careerIndex];
    return (
      <div
        key={questionKey}
        className="flex min-h-full flex-col pb-24 animate-in fade-in duration-500"
      >
        <div className="flex-1">
          <h2 className="mb-0 mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {q.text}
          </h2>
          <div className="space-y-3 pt-6">
            {q.options.map((opt: CareerOption, index: number) => {
              const isSelected = selectedCareerAnswer === opt.text;
              return (
                <AssessmentOption
                  key={opt.id}
                  label={opt.text}
                  number={index + 1}
                  selected={isSelected}
                  onClick={() => selectCareerAnswer(opt)}
                />
              );
            })}
          </div>
        </div>
        <AssessmentFooter>
          <Button
            type="button"
            onClick={submitCareerAnswer}
            disabled={!selectedCareerAnswer}
            fullWidth
            className="h-auto min-h-14 whitespace-normal rounded-2xl px-4 py-3 text-center text-sm leading-snug sm:text-base"
          >
            Next
            <ChevronRight />
          </Button>
        </AssessmentFooter>
      </div>
    );
  }

  if (!techSession || !softSession) {
    console.log("⏳ Waiting for sessions...", {
      hasTechSession: !!techSession,
      hasSoftSession: !!softSession,
      techSession: techSession,
      softSession: softSession,
    });
    return (
      <div className="mx-auto mb-8 w-full max-w-xl py-8 text-center text-slate-600 dark:text-slate-300">
        Loading assessments...
      </div>
    );
  }

  // Debug logging for render state
  console.log("🔍 Render State:", {
    hasCurrentTechQ: !!currentTechQ,
    hasCurrentSoftQ: !!currentSoftQ,
    techDone,
    softDone,
    currentTechQData: currentTechQ,
    currentSoftQData: currentSoftQ,
  });

  if (currentTechQ) {
    return (
      <div
        key={questionKey}
        className="flex min-h-full flex-col pb-24 animate-in fade-in duration-500"
      >
        <div className="flex-1">
          {/* <h2 className="text-xl font-bold mb-2">⚡ Tech Question</h2> */}
          <p className="mb-0 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {currentTechQ.text}
          </p>
          <div className="space-y-3 pt-6">
            {[1, 2, 3, 4].map((i) => {
              const option = currentTechQ[`option${i}`];
              if (option) {
                const isSelected = selectedTechAnswer === option;
                return (
                  <AssessmentOption
                    key={i}
                    label={option}
                    number={i}
                    selected={isSelected}
                    onClick={() => setSelectedTechAnswer(option)}
                  />
                );
              }
              return null;
            })}
          </div>
        </div>
        <AssessmentFooter>
          <Button
            type="button"
            onClick={submitTechAnswer}
            disabled={!selectedTechAnswer}
            fullWidth
            className="h-auto min-h-14 whitespace-normal rounded-2xl px-4 py-3 text-center text-sm leading-snug sm:text-base"
          >
            Next
            <ChevronRight />
          </Button>
        </AssessmentFooter>
      </div>
    );
  }

  if (currentSoftQ) {
    // Debug check if soft question has the expected structure
    console.log("🌟 RENDERING SOFT QUESTION - Raw Data:", currentSoftQ);
    console.log(
      "🌟 RENDERING SOFT QUESTION - Has Keys:",
      Object.keys(currentSoftQ),
    );
    console.log("🌟 RENDERING SOFT QUESTION - Values:", {
      questiontext: currentSoftQ.questiontext,
      text: currentSoftQ.text,
      question: currentSoftQ.question,
      option1: currentSoftQ.option1,
      option2: currentSoftQ.option2,
      option3: currentSoftQ.option3,
      option4: currentSoftQ.option4,
      hasQuestiontext: !!currentSoftQ.questiontext,
      hasText: !!currentSoftQ.text,
      hasQuestion: !!currentSoftQ.question,
      hasOptions: !!(
        currentSoftQ.option1 ||
        currentSoftQ.option2 ||
        currentSoftQ.option3 ||
        currentSoftQ.option4
      ),
    });

    // Get the question text from various possible fields
    const questionText =
      currentSoftQ.questiontext ||
      currentSoftQ.text ||
      currentSoftQ.question ||
      "Question text unavailable";

    // Check if we have options, if not show error message
    const hasOptions =
      currentSoftQ.option1 ||
      currentSoftQ.option2 ||
      currentSoftQ.option3 ||
      currentSoftQ.option4;

    if (!hasOptions) {
      return (
        <>
          <h2 className="text-xl font-bold mb-2 dark:text-foreground">
            ⚠️ Error Loading Question
          </h2>
          <p className="text-red-600 dark:text-red-400 mb-4">
            The question data structure is incomplete.
          </p>
          <pre className="text-xs bg-gray-100 dark:bg-muted text-gray-800 dark:text-foreground p-4 overflow-auto">
            {JSON.stringify(currentSoftQ, null, 2)}
          </pre>
        </>
      );
    }

    return (
      <div
        key={questionKey}
        className="flex min-h-full flex-col pb-24 animate-in fade-in duration-500"
      >
        <div className="flex-1">
          {/* <h2 className="text-xl font-bold mb-2">🌟 Soft Skills Question</h2> */}
          <p className="mb-0 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {questionText}
          </p>
          <div className="space-y-3 pt-6">
            {[1, 2, 3, 4].map((i) => {
              const option = currentSoftQ[`option${i}`];
              if (option) {
                const isSelected = selectedSoftAnswer === option;
                return (
                  <AssessmentOption
                    key={i}
                    label={option}
                    number={i}
                    selected={isSelected}
                    onClick={() => setSelectedSoftAnswer(option)}
                  />
                );
              }
              return null;
            })}
          </div>
        </div>
        <AssessmentFooter>
          <Button
            type="button"
            onClick={submitSoftAnswer}
            disabled={!selectedSoftAnswer}
            fullWidth
            className="h-auto min-h-14 whitespace-normal rounded-2xl px-4 py-3 text-center text-sm leading-snug sm:text-base"
          >
            Next
            <ChevronRight />
          </Button>
        </AssessmentFooter>
      </div>
    );
  }

  // Show loading screen while calculating results
  if (isCalculatingResults) {
    return (
      <div className="w-full flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center justify-center">
          <div className="relative mb-8">
            <div className="h-32 w-32 rounded-full bg-gradient-to-r from-blue-500 to-[#01bfff] animate-spin"></div>
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
              <Award className="h-12 w-12 text-white" />
            </div>
          </div>
          <h2 className="text-3xl font-bold text-[#00afea] mb-4 text-center">
            {loadingMessages[loadingMessageIndex]}
          </h2>
          <p className="text-gray-600 dark:text-gray-400 text-center max-w-md">
            ვამუშავებთ თქვენს პასუხებს და ვახერხებთ საუკეთესო რეკომენდაციას
          </p>
          <div className="mt-8 w-full max-w-md">
            <Progress
              value={((loadingMessageIndex + 1) / loadingMessages.length) * 100}
              className="h-2"
            />
          </div>
        </div>
      </div>
    );
  }

  // Show loading screen when test is finished (redirecting to skill-path)
  if (phase === "finished") {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <div className="text-center">
          <div className="w-32 h-32 mx-auto mb-8 flex items-center justify-center">
            <Award className="w-32 h-32 text-green-500 dark:text-green-400 animate-pulse" />
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-4">
            Test Completed! 🎉
          </h2>
          <p className="text-base md:text-lg text-gray-600 dark:text-muted-foreground">
            Redirecting to your skill path...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto mb-8 w-full max-w-xl py-8 text-center text-slate-600 dark:text-slate-300">
      Loading...
    </div>
  );
}
