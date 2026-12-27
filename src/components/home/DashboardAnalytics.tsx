import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Glass } from "glisse";
import { useTheme } from "next-themes";
import { ArrowRight, ArrowUp, Mic } from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  BRENEO_AI_GLASS_ANIMATION_SRC,
  BreneoAiIllustration,
} from "@/components/ai/BreneoAiIllustration";
import { useBreneoAi } from "@/components/ai/BreneoAiContext";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  breneoAiApi,
  type AiLanguage,
  type DailyNewsItem,
} from "@/api/ai/breneoAiApi";

export interface ApplicationStats {
  applied: number;
  inReview: number;
  interviews: number;
}

export interface DailyPickJob {
  id: string;
  title: string;
  company: string;
  location: string;
  logo?: string;
  matchPercentage?: number;
}

interface DashboardAnalyticsProps {
  applicationStats?: ApplicationStats;
  applicationStatsLoading?: boolean;
  profileViewsCount?: number;
  profileViewsLoading?: boolean;
  dailyPick?: DailyPickJob | null;
  dailyPickLoading?: boolean;
  userRole?: string;
}

const sectionTitleClass =
  "text-base font-bold text-slate-900 dark:text-white";
const dailyNewsCardClass =
  "flex w-full min-w-0 flex-col justify-between gap-1.5 rounded-2xl p-3 md:flex-1 md:gap-2 md:p-3.5";
const statusTileClass =
  "flex flex-col items-start justify-center gap-0.5 rounded-2xl px-3 py-2.5 md:gap-1 md:px-4 md:py-4";

function useGlassProps() {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  return {
    "data-theme": isDark ? "dark" : "light",
    style: {
      "--lg-glass": isDark ? "rgb(36 36 36 / 0.6)" : "rgb(255 255 255 / 0.6)",
      ...(isDark ? {} : { boxShadow: "none" }),
    } as React.CSSProperties,
  };
}

function getDailyNewsStorageKey(
  dateKey: string,
  language: AiLanguage,
  role: string,
): string {
  return `breneo_daily_news_v1:${dateKey}:${language}:${role.toLowerCase()}`;
}

function readCachedDailyNews(
  dateKey: string,
  language: AiLanguage,
  role: string,
): DailyNewsItem | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(
      getDailyNewsStorageKey(dateKey, language, role),
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailyNewsItem;
    if (!parsed || typeof parsed !== "object" || !parsed.summary) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedDailyNews(item: DailyNewsItem, role: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      getDailyNewsStorageKey(item.date, item.language, role),
      JSON.stringify(item),
    );
  } catch {
    // Ignore storage quota errors
  }
}

const ANIMATED_PLACEHOLDERS: Record<AiLanguage, readonly string[]> = {
  en: [
    "I'd like help developing my career strategy",
    "Help me improve my CV for my target role",
    "Prepare me for an upcoming interview",
    "Suggest the best skills to learn next",
  ],
  ka: [
    "დამეხმარე კარიერული სტრატეგიის შექმნაში",
    "როგორ გავაუმჯობესო ჩემი CV?",
    "მომამზადე გასაუბრებისთვის",
    "რა უნარები ვისწავლო შემდეგ?",
  ],
};

function useTypewriterPlaceholder(phrases: readonly string[], active: boolean) {
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setPhraseIndex(0);
    setCharCount(0);
    setIsDeleting(false);
  }, [phrases]);

  useEffect(() => {
    if (!active || phrases.length === 0) return;
    const current = phrases[phraseIndex % phrases.length] ?? "";

    let delay = isDeleting ? 28 : 48;
    if (!isDeleting && charCount === current.length) {
      delay = 1800;
    } else if (isDeleting && charCount === 0) {
      delay = 320;
    }

    const timer = window.setTimeout(() => {
      if (!isDeleting && charCount < current.length) {
        setCharCount((c) => c + 1);
      } else if (!isDeleting && charCount === current.length) {
        setIsDeleting(true);
      } else if (isDeleting && charCount > 0) {
        setCharCount((c) => c - 1);
      } else {
        setIsDeleting(false);
        setPhraseIndex((i) => (i + 1) % phrases.length);
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [active, charCount, isDeleting, phraseIndex, phrases]);

  const current = phrases[phraseIndex % phrases.length] ?? "";
  return current.slice(0, charCount);
}

const BreneoAiChatSection: React.FC = () => {
  const { openAiWithPrompt, openAiInVoice } = useBreneoAi();
  const { language } = useLanguage();
  const [prompt, setPrompt] = useState("");
  const canSend = prompt.trim().length > 0;
  const isKa = language === "ka";
  const aiLang: AiLanguage = isKa ? "ka" : "en";
  const animatedPlaceholder = useTypewriterPlaceholder(
    ANIMATED_PLACEHOLDERS[aiLang],
    prompt.length === 0,
  );

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) return;
    openAiWithPrompt(trimmed);
    setPrompt("");
  };

  return (
    <motion.form
      onSubmit={handleSubmit}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="flex w-full items-center gap-2 rounded-full bg-white p-1.5 pl-2.5 shadow-[0_0_0_1px_rgba(93,120,255,0.28)] transition-shadow focus-within:shadow-[0_0_0_2px_rgba(93,120,255,0.55)] dark:bg-[#242424] dark:shadow-[0_0_0_1px_rgba(143,178,255,0.3)] dark:focus-within:shadow-[0_0_0_2px_rgba(93,120,255,0.65)]"
    >
      <BreneoAiIllustration
        animated
        floating={false}
        animationSrc={BRENEO_AI_GLASS_ANIMATION_SRC}
        className="h-9 w-9 shrink-0"
        label="Breneo AI"
      />
      <input
        type="text"
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        placeholder={animatedPlaceholder}
        aria-label={isKa ? "მესიჯი Breneo AI-ს" : "Message Breneo AI"}
        className="min-w-0 flex-1 bg-transparent py-2 text-sm text-slate-900 caret-breneo-blue placeholder:text-slate-500 focus:outline-none dark:text-white dark:placeholder:text-slate-400"
      />
      <button
        type="button"
        onClick={openAiInVoice}
        aria-label={isKa ? "ხმოვანი ჩატი" : "Voice chat"}
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-breneo-blue/40 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
      >
        <Mic className="h-4 w-4" />
      </button>
      <button
        type="submit"
        disabled={!canSend}
        aria-label={isKa ? "გაგზავნა" : "Send"}
        className={cn(
          "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#5D78FF_0%,#2EB9D1_100%)] text-white transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
          canSend ? "hover:opacity-90" : "cursor-not-allowed opacity-40",
        )}
      >
        <ArrowUp className="h-4 w-4 stroke-[2.5]" />
      </button>
    </motion.form>
  );
};

const DailyNewsSection: React.FC<{
  userRole?: string;
}> = ({ userRole }) => {
  const { openAiWithPrompt } = useBreneoAi();
  const { language } = useLanguage();
  const glassProps = useGlassProps();
  const aiLang: AiLanguage = language === "ka" ? "ka" : "en";
  const isKa = aiLang === "ka";
  const resolvedRole = (userRole || "").trim() || "career and technology";

  const [news, setNews] = useState<DailyNewsItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const today = new Date().toISOString().slice(0, 10);
    const cached = readCachedDailyNews(today, aiLang, resolvedRole);
    if (cached) {
      setNews(cached);
      setLoading(false);
      setError(false);
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);
    setError(false);
    breneoAiApi
      .getDailyNews({ role: resolvedRole, language: aiLang })
      .then((item) => {
        if (cancelled) return;
        setNews(item);
        writeCachedDailyNews(item, resolvedRole);
      })
      .catch(() => {
        if (cancelled) return;
        setError(true);
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [aiLang, resolvedRole]);

  const handleSeeMore = () => {
    if (!news) return;
    const prompt = isKa
      ? `მომწერე სრულად დღევანდელი სიახლე "${news.headline}" (${news.role}):\n\n${news.summary}`
      : `Please write the full daily news briefing on "${news.headline}" for ${news.role}:\n\n${news.summary}`;
    openAiWithPrompt(prompt);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, delay: 0.12, ease: "easeOut" }}
      className="flex w-full min-w-0 flex-col gap-1.5 md:w-3/5 md:max-w-[60%] md:shrink-0 md:gap-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className={sectionTitleClass}>
          {isKa ? "დღის სიახლეები" : "Daily News"}
        </h3>
        {news?.role && news.role !== "career and technology" ? (
          <span className="truncate text-xs font-medium text-slate-600 dark:text-slate-300">
            {news.role}
          </span>
        ) : null}
      </div>

      {loading ? (
        <Glass {...glassProps} className={dailyNewsCardClass}>
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-4/5" />
        </Glass>
      ) : news ? (
        <motion.div
          key={`${news.date}-${news.language}-${news.role}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="flex w-full flex-1"
        >
          <Glass {...glassProps} className={dailyNewsCardClass}>
            {news.headline ? (
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                {news.headline}
              </h4>
            ) : null}
            <p className="line-clamp-2 text-sm leading-snug text-slate-700 dark:text-slate-200 sm:line-clamp-3 sm:leading-relaxed">
              {news.summary}
            </p>
            <div className="pt-0.5">
              <button
                type="button"
                onClick={handleSeeMore}
                className="text-sm font-semibold text-breneo-blue transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:underline"
              >
                {isKa ? "მეტის ნახვა" : "See more"}
              </button>
            </div>
          </Glass>
        </motion.div>
      ) : (
        <Glass {...glassProps} className={dailyNewsCardClass}>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {error
              ? isKa
                ? "დღის სიახლეების ჩატვირთვა ვერ მოხერხდა."
                : "Could not load today's news right now."
              : isKa
                ? "დღეს სიახლეები არ არის."
                : "No news available right now."}
          </p>
        </Glass>
      )}
    </motion.div>
  );
};

const ApplicationStatusSection: React.FC<{
  stats?: ApplicationStats;
  isLoading?: boolean;
  profileViewsCount?: number;
  profileViewsLoading?: boolean;
}> = ({ stats, isLoading, profileViewsCount = 0, profileViewsLoading }) => {
  const { language } = useLanguage();
  const glassProps = useGlassProps();
  const isKa = language === "ka";
  const resolvedStats: ApplicationStats = stats ?? {
    applied: 0,
    inReview: 0,
    interviews: 0,
  };

  const metrics = [
    { label: isKa ? "გაგზავნილი" : "Applied", value: resolvedStats.applied },
    { label: isKa ? "განხილვაში" : "In Review", value: resolvedStats.inReview },
    {
      label: isKa ? "გასაუბრება" : "Interviews",
      value: resolvedStats.interviews,
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, delay: 0.18, ease: "easeOut" }}
      className="flex w-full min-w-0 flex-1 flex-col gap-2 md:gap-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className={sectionTitleClass}>
          {isKa ? "განაცხადების სტატუსი" : "Application Status"}
        </h3>
        <Link
          to="/profile#management"
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          {isKa ? "მართვა" : "Manage"}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-2.5 md:flex-1">
        {metrics.map(({ label, value }) => (
          <Glass key={label} {...glassProps} className={cn(statusTileClass)}>
            {isLoading ? (
              <Skeleton className="h-7 w-8" />
            ) : (
              <span className="text-2xl font-bold leading-tight text-slate-900 dark:text-white">
                {value}
              </span>
            )}
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {label}
            </span>
          </Glass>
        ))}
      </div>

      <Link to="/cv-views" className="mt-2 block md:mt-2.5">
        <Glass
          {...glassProps}
          className="flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 transition-opacity hover:opacity-90 md:px-4 md:py-3"
        >
          <span className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">
            {isKa ? "პროფილის ნახვები" : "Profile views"}
          </span>
          {profileViewsLoading ? (
            <Skeleton className="h-5 w-8" />
          ) : (
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
              {profileViewsCount}
              <ArrowRight className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            </span>
          )}
        </Glass>
      </Link>
    </motion.div>
  );
};

export const DashboardAnalytics: React.FC<DashboardAnalyticsProps> = ({
  applicationStats,
  applicationStatsLoading,
  profileViewsCount,
  profileViewsLoading,
  userRole,
}) => (
  <section className="w-full py-3 md:py-5">
    <div className="flex w-full flex-col gap-7 md:gap-6">
      <BreneoAiChatSection />
      <div className="flex w-full flex-col gap-7 md:flex-row md:items-stretch md:gap-6">
        <DailyNewsSection userRole={userRole} />
        <ApplicationStatusSection
          stats={applicationStats}
          isLoading={applicationStatsLoading}
          profileViewsCount={profileViewsCount}
          profileViewsLoading={profileViewsLoading}
        />
      </div>
    </div>
  </section>
);

export default DashboardAnalytics;
