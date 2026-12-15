"use client";

import { useRouter } from "@/training/navigation";
import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { useTranslations } from "use-intl";
import { clsx } from "clsx";
import { Search } from "lucide-react";

const CATEGORIES = [
  { value: "all", tKey: "all" },
  { value: "technical", tKey: "technical" },
  { value: "coding", tKey: "coding" },
  { value: "system_design", tKey: "systemDesign" },
  { value: "behavioral", tKey: "behavioral" },
];

const DIFFICULTIES = [
  { value: "all", tKey: "all" },
  { value: "junior", tKey: "junior" },
  { value: "mid", tKey: "mid" },
  { value: "senior", tKey: "senior" },
];

const STATUSES = [
  { value: "all", tKey: "all" },
  { value: "completed", tKey: "completed" },
  { value: "in_progress", tKey: "inProgress" },
];

const SORTS = [
  { value: "newest", tKey: "newest" },
  { value: "oldest", tKey: "oldest" },
  { value: "score_high", tKey: "scoreHigh" },
  { value: "score_low", tKey: "scoreLow" },
];

interface Props {
  category: string;
  difficulty: string;
  status: string;
  sort: string;
  query: string;
}

export function HistoryFilters({ category, difficulty, status, sort, query }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations("History");

  const updateParam = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value === "all" || (key === "sort" && value === "newest")) {
        params.delete(key);
      } else {
        params.set(key, value);
      }
      params.delete("page"); // Reset to page 1 on filter change
      const query = params.toString();
      router.push(query ? `/training/history?${query}` : "/training/history");
    },
    [router, searchParams]
  );

  const handleSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const q = formData.get("query") as string;
    updateParam("query", q || "all");
  };

  return (
    <div className="space-y-4">
      {/* Search Bar */}
      <form onSubmit={handleSearch} className="relative w-full">
        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          name="query"
          type="text"
          defaultValue={query === "all" ? "" : query}
          placeholder={t("searchPlaceholder")}
          className="w-full rounded-xl border border-border bg-background py-3 pl-11 pr-24 text-sm font-medium text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary/50 focus:bg-card"
        />
        <button
          type="submit"
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg bg-muted px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground transition-all hover:bg-primary/20 hover:text-primary"
        >
          {t("searchButton")}
        </button>
      </form>

      {/* Category Row */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[0.6875rem] font-mono font-medium text-muted-foreground uppercase tracking-widest w-20">
          {t("categoryLabel")}
        </span>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              onClick={() => updateParam("category", c.value)}
              className={clsx(
                "rounded-lg px-3 py-1.5 text-xs font-bold transition-all duration-300",
                category === c.value
                  ? "bg-primary text-primary-foreground border border-primary"
                  : "border border-border text-muted-foreground hover:text-muted-foreground hover:bg-card"
              )}
            >
              {t(c.tKey)}
            </button>
          ))}
        </div>
      </div>

      {/* Level/Difficulty Row */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[0.6875rem] font-mono font-medium text-muted-foreground uppercase tracking-widest w-20">
          {t("levelLabel")}
        </span>
        <div className="flex flex-wrap gap-2">
          {DIFFICULTIES.map((d) => (
            <button
              key={d.value}
              onClick={() => updateParam("difficulty", d.value)}
              className={clsx(
                "rounded-lg px-3 py-1.5 text-xs font-bold transition-all duration-300",
                difficulty === d.value
                  ? "bg-primary text-primary-foreground border border-primary"
                  : "border border-border text-muted-foreground hover:text-muted-foreground hover:bg-card"
              )}
            >
              {t(d.tKey)}
            </button>
          ))}
        </div>
      </div>

      {/* Status & Sort Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[0.6875rem] font-mono font-medium text-muted-foreground uppercase tracking-widest w-20">
            {t("statusLabel")}
          </span>
          <div className="flex flex-wrap gap-2">
            {STATUSES.map((s) => (
              <button
                key={s.value}
                onClick={() => updateParam("status", s.value)}
                className={clsx(
                  "rounded-lg px-3 py-1.5 text-xs font-bold transition-all duration-300",
                  status === s.value
                    ? "bg-primary text-primary-foreground border border-primary"
                    : "border border-border text-muted-foreground hover:text-muted-foreground hover:bg-card"
                )}
              >
                {t(s.tKey)}
              </button>
            ))}
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <span className="text-[0.6875rem] font-mono font-medium text-muted-foreground uppercase tracking-widest">
            {t("sortLabel")}
          </span>
          <select aria-label="Sort sessions"
            value={sort}
            onChange={(e) => updateParam("sort", e.target.value)}
            className="rounded-lg border border-border bg-card px-4 py-1.5 text-xs font-bold text-muted-foreground outline-none transition-all hover:border-border focus:border-[#93c5fd]/50"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {t(s.tKey)}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
