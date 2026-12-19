import { visiblePractice } from "@/training/lib/active-practice";
import { redirect } from "next/navigation";
import { Link } from "@/training/navigation";
import { auth } from "@/training/lib/auth";
import { prisma } from "@/training/lib/db";

import {
  AudioLines,
  BookOpen,
  CodeXml,
  ArrowRight,
  Bookmark,
} from "lucide-react";
import { getTranslations, getLocale } from "@/training/locale";
import { getGlobalStats } from "@/training/lib/analytics";
import { DashboardSearch } from "@/training/components/DashboardSearch";
import { Button } from "@/components/ui/button";
// import { StatCard, DeltaBadge } from "@/training/components/StatCard";
import { DashboardStats } from "@/training/components/DashboardStats";

// ── Course cards ───────────────────────────────────────────────────────────────
// ── Course mapping ─────────────────────────────────────────────────────────────
const CRITERIA_PRACTICE_MAP: Record<
  string,
  { title: string; desc: string; tag: string }
> = {
  correctness: {
    title: "Correctness",
    desc: "Explain why the approach works.",
    tag: "technical",
  },
  depth: {
    title: "Depth",
    desc: "Explain what happens behind the scenes.",
    tag: "technical",
  },
  practical_examples: {
    title: "Practical examples",
    desc: "Connect a concept to a real decision.",
    tag: "technical",
  },
  clarity: {
    title: "Clarity",
    desc: "Present the problem and solution in order.",
    tag: "technical",
  },
  time_complexity: {
    title: "Time complexity",
    desc: "Compare runtime and memory costs.",
    tag: "coding",
  },
  readability: {
    title: "Readability",
    desc: "Write code a teammate can maintain.",
    tag: "coding",
  },
  edge_cases: {
    title: "Edge cases",
    desc: "Test boundary conditions and failure cases.",
    tag: "coding",
  },
  scalability: {
    title: "Scalability",
    desc: "Plan for increased traffic.",
    tag: "system_design",
  },
  trade_offs: {
    title: "Trade offs",
    desc: "Explain the cost of an alternative.",
    tag: "system_design",
  },
  star_structure: {
    title: "Star structure",
    desc: "Connect your actions to the result.",
    tag: "behavioral",
  },
  self_awareness: {
    title: "Self awareness",
    desc: "Describe what you learned from a mistake.",
    tag: "behavioral",
  },
  completeness: {
    title: "Completeness",
    desc: "Check each functional requirement.",
    tag: "system_design",
  },
  communication: {
    title: "Communication",
    desc: "Walk through the design clearly.",
    tag: "system_design",
  },
  specificity: {
    title: "Specificity",
    desc: "Support your example with details.",
    tag: "behavioral",
  },
  relevance: {
    title: "Relevance",
    desc: "Connect your experience to the role.",
    tag: "behavioral",
  },
};
const DEFAULT_PRACTICE = [
  CRITERIA_PRACTICE_MAP.correctness,
  CRITERIA_PRACTICE_MAP.scalability,
];
// ── Analytics sub-components ──────────────────────────────────────────────────

const CATEGORY_LABEL: Record<string, string> = {
  technical: "Technical",
  coding: "Coding",
  system_design: "System Design",
  behavioral: "Behavioral",
};

function ScoreTrendChart({
  sessions,
  emptyLabel,
  locale,
}: {
  sessions: Array<{
    score: number | null;
    category: string;
    completedAt: Date | string | null;
  }>;
  emptyLabel: string;
  locale: string;
}) {
  const data = sessions
    .filter((s) => s.completedAt && s.score !== null)
    .slice(0, 10)
    .reverse();

  if (data.length === 0) {
    return (
      <div className="flex h-24 items-center justify-center">
        <p className="text-xs text-muted-foreground">{emptyLabel}</p>
      </div>
    );
  }

  return (
    <div className="flex h-32 items-stretch gap-2 px-1">
      {data.map((s, i) => {
        const score = Math.round(s.score!);
        const barColor =
          score >= 70
            ? "bg-emerald-400/60 group-hover:bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.2)]"
            : score >= 40
              ? "bg-yellow-400/60 group-hover:bg-yellow-400 shadow-[0_0_10px_rgba(250,204,21,0.2)]"
              : "bg-red-400/60 group-hover:bg-red-400 shadow-[0_0_10px_rgba(248,113,113,0.2)]";
        return (
          <div
            key={i}
            className="group relative flex h-full flex-1 flex-col items-center justify-end gap-2"
          >
            <span className="pointer-events-none absolute -top-6 hidden rounded bg-muted border border-white/10 px-2 py-1 font-mono text-[10px] text-foreground group-hover:block z-30">
              {score}%
            </span>
            <div
              style={{ height: `${Math.max(score, 8)}%` }}
              className={`w-full rounded-t-md transition-all duration-500 group-hover:scale-x-105 ${barColor}`}
            />
            <div className="flex flex-col items-center gap-0.5 mt-1">
              <span className="text-[9px] text-muted-foreground font-mono leading-none">
                {new Date(s.completedAt!).toLocaleDateString(locale, {
                  day: "2-digit",
                })}
              </span>
              <span className="text-[8px] text-muted-foreground/40 font-mono uppercase leading-none">
                {new Date(s.completedAt!).toLocaleDateString(locale, {
                  month: "short",
                })}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function WeakAreasCard({
  stats,
  emptyLabel,
}: {
  stats: Array<{
    category: string;
    _avg: { score: number | null };
    _count: { _all: number };
  }>;
  emptyLabel: string;
}) {
  const sorted = stats
    .filter((s) => s._avg.score !== null)
    .sort((a, b) => (a._avg.score ?? 0) - (b._avg.score ?? 0))
    .slice(0, 4);

  if (sorted.length === 0) {
    return (
      <div className="flex h-full items-center justify-center py-6">
        <p className="text-xs text-muted-foreground">{emptyLabel}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {sorted.map((s) => {
        const score = Math.round(s._avg.score ?? 0);
        const barColor =
          score >= 70
            ? "bg-emerald-400/60"
            : score >= 40
              ? "bg-yellow-400/60"
              : "bg-red-400/60";
        return (
          <div key={s.category}>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                {CATEGORY_LABEL[s.category] ?? s.category}
              </span>
              <span className="font-mono text-xs font-semibold text-foreground">
                {score}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted">
              <div
                className={`h-1.5 rounded-full transition-all ${barColor}`}
                style={{ width: `${score}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────────

function ScoreColor({ score }: { score: number }) {
  const color =
    score >= 70
      ? "text-emerald-400"
      : score >= 40
        ? "text-yellow-400"
        : "text-red-400";
  return <span className={color}>{Math.round(score)}</span>;
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tab?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const t = await getTranslations("Dashboard");
  const { q, tab } = await searchParams;
  const now = new Date();
  const query = q?.toLowerCase().trim() ?? "";
  const activeTab = tab === "analytics" ? "analytics" : "overview";

  const [
    globalStats,
    sessions,
    categoryStats,
    trendSessions,
    dueBookmarksCount,
    resume,
  ] = await Promise.all([
    getGlobalStats(session.user.id),
    prisma.session.findMany({
      where: { userId: session.user.id, AND: visiblePractice() },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        category: true,
        difficulty: true,
        totalQuestions: true,
        score: true,
        completedAt: true,
        createdAt: true,
        duration: true,
        targetStack: true,
      },
    }),
    activeTab === "overview"
      ? []
      : prisma.session.groupBy({
          by: ["category"],
          where: {
            userId: session.user.id,
            completedAt: { not: null },
            score: { not: null },
          },
          _avg: { score: true },
          _count: { _all: true },
        }),
    activeTab === "overview"
      ? []
      : prisma.session.findMany({
          where: {
            userId: session.user.id,
            completedAt: { not: null },
            score: { not: null },
          },
          orderBy: { createdAt: "desc" },
          take: 10,
          select: { score: true, category: true, completedAt: true },
        }),
    prisma.bookmark.count({
      where: {
        userId: session.user.id,
        OR: [{ nextReviewAt: null }, { nextReviewAt: { lte: now } }],
      },
    }),
    prisma.session.findFirst({
      where: { userId: session.user.id, completedAt: null, AND: visiblePractice() },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        category: true,
        targetStack: true,
        difficulty: true,
        totalQuestions: true,
        score: true,
        completedAt: true,
        createdAt: true,
        duration: true,
        inputModality: true,
        messages: {
          where: { role: "candidate" },
          select: { questionIndex: true },
        },
      },
    }),
  ]);

  const {
    totalSessions,
    sessionsDelta,
    avgScore,
    totalMinutes,
    currentMinutes,
    streak,
    weakCriteria,
  } = globalStats;

  const filteredSessions = query
    ? sessions.filter(
        (s) =>
          s.category.toLowerCase().includes(query) ||
          s.difficulty.toLowerCase().includes(query),
      )
    : sessions;

  const locale = await getLocale();

  const coding = Boolean((process.env.JUDGE0_TLS || process.env.JUDGE0_LOCAL_TOKEN));
  const actions = [
    {
      title: "Mock Interviews",
      href: "/training/session/new",
      icon: AudioLines,
      text: "Choose a role and practise answering follow-up questions by voice or text.",
      action: "Set up interview",
    },
    {
      title: "Question Bank",
      href: "/training/questions",
      icon: BookOpen,
      text: "Browse questions by role, topic and difficulty. Save the ones you want to revisit.",
      action: "Browse questions",
    },
    ...(coding
      ? [
          {
            title: "Coding Challenges",
            href: "/training/coding",
            icon: CodeXml,
            text: "Write a solution, run examples and submit against hidden test cases.",
            action: "Open editor",
          },
        ]
      : []),
  ];
  const suggestions = weakCriteria
    .map(({ key, avg }) => ({ ...CRITERIA_PRACTICE_MAP[key], avg }))
    .filter((c) => c.title);
  const recent = filteredSessions.filter((s) => query || s.id !== resume?.id);
  const sessionName = (s: (typeof sessions)[number]) =>
    [
      CATEGORY_LABEL[s.category] || s.category.replaceAll("_", " "),
      ...s.targetStack,
    ].join(" · ");
  const answered = new Set(
    resume?.messages.map((m) => m.questionIndex).filter((i) => i !== null),
  ).size;
  return (
    <div className="py-6 space-y-8">
      {activeTab === "overview" ? (
        <>
          {resume && (
            <section
              aria-label="Continue practising"
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indicator/35 bg-selected p-5"
            >
              <div className="min-w-0">
                <p className="mb-1 text-xs font-semibold text-link">
                  Continue practising
                </p>
                <h2 className="break-words text-lg font-semibold capitalize">
                  {sessionName(resume)}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground capitalize">
                  {resume.difficulty} · {resume.inputModality} ·{" "}
                  <span className="normal-case">
                    {answered > 0
                      ? Math.min(answered, resume.totalQuestions) +
                        " of " +
                        resume.totalQuestions +
                        " questions answered"
                      : t("questions", { count: resume.totalQuestions })}
                  </span>
                </p>
              </div>
              <Button asChild>
                <Link href={"/training/session/" + resume.id}>
                  Resume session <ArrowRight className="ml-2 size-4" />
                </Link>
              </Button>
            </section>
          )}
          <section>
            <h2 className="mb-4 text-lg font-semibold">Start practising</h2>
            <div
              className={
                "grid gap-4 " + (coding ? "lg:grid-cols-3" : "md:grid-cols-2")
              }
            >
              {actions.map(({ title, href, icon: Icon, text, action }) => (
                <Link
                  key={href}
                  href={href}
                  className="group flex flex-col rounded-2xl border bg-card p-5 transition-colors hover:border-indicator/60 hover:bg-selected"
                >
                  <span className="mb-4 grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
                    <Icon className="size-5" />
                  </span>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mb-5 mt-1 flex-1 text-sm leading-5 text-muted-foreground">
                    {text}
                  </p>
                  <span className="flex items-center gap-2 text-sm font-medium text-link">
                    {action}
                    <ArrowRight className="size-4 transition-transform motion-safe:group-hover:translate-x-1" />
                  </span>
                </Link>
              ))}
            </div>
          </section>
          <section>
            <h2 className="mb-4 text-lg font-semibold">
              {suggestions.length || dueBookmarksCount
                ? "Recommended for you"
                : "Suggested topics"}
            </h2>
            <div className="divide-y rounded-2xl border bg-card px-5">
              {dueBookmarksCount > 0 && (
                <Link
                  className="flex items-center gap-3 py-4 hover:text-link"
                  href="/training/bookmarks?due=true"
                >
                  <Bookmark className="size-4 text-link" />
                  {t("dueBookmarks", { count: dueBookmarksCount })}
                  <ArrowRight className="ml-auto size-4" />
                </Link>
              )}
              {(suggestions.length ? suggestions : DEFAULT_PRACTICE).map(
                (card) => (
                  <Link
                    key={card.title}
                    href={"/training/session/new?category=" + card.tag}
                    className="group flex items-center justify-between gap-3 py-4"
                  >
                    <div>
                      <h3 className="text-sm font-semibold group-hover:text-link">
                        {card.title}
                      </h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {card.desc}
                      </p>
                    </div>
                    <span className="flex items-center gap-3 text-xs text-muted-foreground">
                      {"avg" in card
                        ? String(card.avg) + "%"
                        : CATEGORY_LABEL[card.tag]}
                      <ArrowRight className="size-4 text-link" />
                    </span>
                  </Link>
                ),
              )}
            </div>
          </section>
          {(recent.length > 0 || query) && (
            <section>
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <h2 className="mr-auto text-lg font-semibold">
                  Recent activity
                </h2>
                <DashboardSearch placeholder={t("search")} />
                <Link
                  className="text-sm text-link hover:underline"
                  href="/training/history"
                >
                  View all
                </Link>
              </div>
              {!recent.length && (
                <p className="text-sm text-muted-foreground">
                  {t("noResults")}
                </p>
              )}
              <div className="divide-y rounded-2xl border bg-card px-5">
                {recent.map((s) => (
                  <Link
                    key={s.id}
                    className="flex items-center justify-between gap-3 py-4 text-sm hover:text-link"
                    href={
                      "/training/session/" +
                      s.id +
                      (s.completedAt ? "/results" : "")
                    }
                  >
                    <div className="min-w-0">
                      <h3 className="break-words font-medium capitalize">
                        {sessionName(s)}
                      </h3>
                      <p className="text-xs text-muted-foreground capitalize">
                        {s.difficulty} ·{" "}
                        {t("questions", { count: s.totalQuestions })} ·{" "}
                        {s.createdAt.toLocaleDateString(locale)}
                      </p>
                    </div>
                    <span className="shrink-0">
                      {!s.completedAt
                        ? t("inProgress")
                        : s.score === null
                          ? "View report"
                          : Math.round(s.score) + "/100"}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <div className="space-y-6">
          <Link
            className="text-link text-sm hover:underline"
            href="/training/analytics"
          >
            ← Analytics
          </Link>
          <DashboardStats
            totalCount={totalSessions}
            sessionsDelta={sessionsDelta}
            avgScore={avgScore}
            totalMinutes={totalMinutes}
            currentMinutes={currentMinutes}
            streak={streak}
          />
          {/* Score Trend + Weak Areas — two-column */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Score Trend */}
            <div className="lg:col-span-2 rounded-xl border border-border bg-card/70 p-5 shadow-[0_20px_40px_rgba(0,0,0,0.4)] backdrop-blur-[20px]">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  {t("analytics.scoreTrend")}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {t("analytics.last", {
                    count: trendSessions.filter((s) => s.completedAt).length,
                  })}
                </span>
              </div>
              <ScoreTrendChart
                sessions={trendSessions}
                emptyLabel={t("analytics.noData")}
                locale={locale}
              />
            </div>

            {/* Weak Areas */}
            <div className="rounded-xl border border-border bg-card/70 p-5 shadow-[0_20px_40px_rgba(0,0,0,0.4)] backdrop-blur-[20px]">
              <span className="mb-4 block text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                {t("analytics.weakAreas")}
              </span>
              <WeakAreasCard
                stats={categoryStats}
                emptyLabel={t("analytics.noData")}
              />
            </div>
          </div>

          {/* ── Per-session score history list ──────────────────────────── */}
          <div className="rounded-xl border border-border bg-card/70 p-5 shadow-[0_20px_40px_rgba(0,0,0,0.4)] backdrop-blur-[20px]">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                {t("recentSessions")}
              </span>
              {sessions.length > 0 && (
                <Link
                  href="/training/history"
                  className="text-xs text-link hover:underline"
                >
                  {t("viewAll")}
                </Link>
              )}
            </div>
            {sessions.filter((s) => s.completedAt).length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {t("analytics.noData")}
              </p>
            ) : (
              <div className="space-y-2">
                {sessions
                  .filter((s) => s.completedAt)
                  .map((s) => (
                    <Link
                      key={s.id}
                      href={
                        s.completedAt
                          ? `/training/session/${s.id}/results`
                          : `/training/session/${s.id}`
                      }
                      className="flex items-center justify-between rounded-lg border border-border/60 bg-muted/40 px-4 py-2.5 transition hover:border-primary/30 hover:bg-muted/70"
                    >
                      <div>
                        <p className="text-sm font-medium capitalize">
                          {s.category.replace("_", " ")}
                          {s.targetStack.length > 0 &&
                            ` · ${s.targetStack.join(", ")}`}
                        </p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {new Date(s.completedAt!).toLocaleDateString(locale)}{" "}
                          · {s.difficulty}
                        </p>
                      </div>
                      <p className="font-mono text-sm font-semibold">
                        <ScoreColor score={s.score ?? 0} />
                        <span className="text-muted-foreground">/100</span>
                      </p>
                    </Link>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
