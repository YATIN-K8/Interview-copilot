"use client";

import { useAppLocale } from "@/components/app-locale-provider";
import { useOrg } from "@/components/org-provider";
import { useProject } from "@/components/project-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc/client";
import {
  AudioLines,
  GraduationCap,
  Video,
  ArrowRight,
  ClipboardList,
  Link2,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  Timer,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

const CHART_COLORS = {
  primary: "hsl(var(--link))",
  orange: "hsl(24, 80%, 55%)",
  green: "hsl(142, 60%, 45%)",
  muted: "hsl(var(--muted-foreground))",
};

const PIE_COLORS = [
  CHART_COLORS.primary,
  CHART_COLORS.orange,
  CHART_COLORS.green,
  CHART_COLORS.muted,
  "hsl(195, 65%, 48%)",
  "hsl(345, 65%, 58%)",
];

const TOOLTIP_STYLE = {
  borderRadius: "8px",
  border: "1px solid hsl(var(--border))",
  background: "hsl(var(--popover))",
  color: "hsl(var(--popover-foreground))",
  fontSize: "12px",
};

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

export default function DashboardPage() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const [arrival, setArrival] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem("antifirm.arrival")) {
        sessionStorage.removeItem("antifirm.arrival");
        setArrival(true);
      }
    } catch {}
  }, []);
  const firstName = (profile?.name || user?.user_metadata?.full_name || "").trim().split(/\s+/)[0];
  const { currentOrg, isLoading: orgLoading } = useOrg();
  const { currentProject, isLoading: projectLoading } = useProject();
  const { locale, t } = useAppLocale();
  const projectId = currentProject?.id;
  const canLoadDashboard = !orgLoading && (!currentOrg || !projectLoading);
  const [creatingNew, setCreatingNew] = useState(false);
  const stats = trpc.interview.dashboardStats.useQuery(
    { projectId: projectId ?? undefined },
    { enabled: canLoadDashboard },
  );
  const { data } = stats;
  const isLoading = !canLoadDashboard || stats.isLoading;
  const interviews = trpc.interview.list.useQuery(
    { limit: 5, projectId: projectId ?? undefined },
    { enabled: canLoadDashboard },
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{arrival ? (firstName ? "Hello, "+firstName+"." : "Hello.") : t("dashboard.title")}</h1>
          <p className="text-muted-foreground">{arrival ? "What would you like to work on today?" : t("dashboard.subtitle")}</p>
        </div>
        <Button
          data-tour="new-interview"
          disabled={creatingNew}
          onClick={() => {
            setCreatingNew(true);
            router.push("/interviews/new");
          }}
        >
          {creatingNew ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Plus className="mr-2 h-4 w-4" />
          )}
          {t("sidebar.newInterview")}
        </Button>
      </div>

      {stats.isError && !data ? (
        <Card role="alert" className="p-6">
          <h2 className="font-semibold">Activity couldn’t load</h2>
          <p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p>
          <Button className="mt-4" variant="outline" disabled={stats.isFetching} onClick={() => void stats.refetch()}>
            {stats.isFetching ? "Retrying…" : "Try again"}
          </Button>
        </Card>
      ) : (
      <>{/* Row 1: Summary stat cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatsCard
          title={t("dashboard.totalInterviews")}
          value={data?.totalInterviews}
          icon={MessageSquare}
          loading={isLoading}
        />
        <StatsCard
          title={t("dashboard.totalSessions")}
          value={data?.totalSessions}
          icon={Users}
          loading={isLoading}
        />
        <StatsCard
          title={t("dashboard.totalDuration")}
          value={data ? formatDuration(data.totalDuration) : undefined}
          icon={Timer}
          loading={isLoading}
        />
        <StatsCard
          title={t("dashboard.totalQuestions")}
          value={data?.totalQuestions}
          icon={ClipboardList}
          loading={isLoading}
        />
      </div>

      {data && data.totalSessions === 0 ? (
        <section aria-label="Get started">
          <h2 className="text-xl font-semibold">Choose how to start</h2>
          <p className="mt-1 text-sm text-muted-foreground">Your activity and scores will appear here after your first session.</p>
          <div className="mt-4 grid gap-3 min-[900px]:grid-cols-3">
            {[
              { title: "AI interview", detail: "Turn a job description into questions and invite candidates to a voice interview.", href: "/interviews/new", icon: AudioLines },
              { title: "Human interview", detail: "Set up a hiring project for live video interviews with private follow-ups.", href: "/human-interview/projects", icon: Video },
              { title: "Practice", detail: "Choose a role, try a question and get feedback on your answer.", href: "/training/questions", icon: GraduationCap },
            ].map(({ title, detail, href, icon: Icon }) => (
              <Link key={href} href={href} onPointerMove={event => {
                if (event.pointerType !== "mouse") return;
                const card = event.currentTarget;
                const bounds = card.getBoundingClientRect();
                card.style.setProperty("--spot-x", (event.clientX - bounds.left) + "px");
                card.style.setProperty("--spot-y", (event.clientY - bounds.top) + "px");
              }} className="workspace-action group relative rounded-2xl border bg-card p-4 text-card-foreground shadow-sm xl:p-6 transition-colors hover:border-ring/70">
                <span className="mb-3 flex size-10 items-center justify-center rounded-lg bg-muted text-primary"><Icon className="size-5" /></span>
                <ArrowRight className="absolute right-4 top-7 size-4 xl:right-6 xl:top-9 text-muted-foreground transition-transform motion-safe:group-hover:translate-x-1" />
                <h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm leading-5 text-muted-foreground">{detail}</p>
              </Link>
            ))}
          </div>
        </section>
      ) : (<>

      <div className="grid gap-4 md:grid-cols-2">
        <DailyChart
          title={t("dashboard.dailySessions")}
          data={data?.daily ?? []}
          dataKey="sessions"
          color={CHART_COLORS.primary}
          yLabel={t("dashboard.totalSessionsLabel").toLowerCase()}
          loading={isLoading}
        />
        <DailyChart
          title={t("dashboard.dailySessionTime")}
          data={data?.daily ?? []}
          dataKey="sessionMinutes"
          color={CHART_COLORS.orange}
          yLabel={locale === "zh" ? "分钟" : "minutes"}
          loading={isLoading}
        />
      </div>

      {/* Row 3: Daily Messages + Interviews & Questions */}
      <div className="grid gap-4 md:grid-cols-2">
        <DailyChart
          title={t("dashboard.dailyMessages")}
          data={data?.daily ?? []}
          dataKey="messages"
          color={CHART_COLORS.green}
          yLabel={locale === "zh" ? "消息" : "messages"}
          loading={isLoading}
        />
        <DailyDoubleChart
          title={t("dashboard.dailyInterviewsQuestions")}
          data={data?.daily ?? []}
          loading={isLoading}
        />
      </div>

      {/* Row 4: Breakdowns */}
      <div className="grid gap-4 xl:grid-cols-3">
        <PieCard
          title={t("dashboard.sessionStatus")}
          centerLabel={t("dashboard.totalSessionsLabel")}
          data={[
            {
              name: t("dashboard.completed"),
              value: data?.statusBreakdown.COMPLETED ?? 0,
            },
            {
              name: t("dashboard.inProgress"),
              value: data?.statusBreakdown.IN_PROGRESS ?? 0,
            },
            {
              name: t("dashboard.notStarted"),
              value: data?.statusBreakdown.NOT_STARTED ?? 0,
            },
          ]}
          loading={isLoading}
        />
        <PieCard
          title={t("dashboard.questionType")}
          centerLabel={t("dashboard.totalQuestionsLabel")}
          data={[
            {
              name: t("dashboard.openEnded"),
              value: data?.questionTypeBreakdown.OPEN_ENDED ?? 0,
            },
            {
              name: t("dashboard.singleChoice"),
              value: data?.questionTypeBreakdown.SINGLE_CHOICE ?? 0,
            },
            {
              name: t("dashboard.multipleChoice"),
              value: data?.questionTypeBreakdown.MULTIPLE_CHOICE ?? 0,
            },
            {
              name: t("dashboard.coding"),
              value: data?.questionTypeBreakdown.CODING ?? 0,
            },
            {
              name: t("dashboard.whiteboard"),
              value: data?.questionTypeBreakdown.WHITEBOARD ?? 0,
            },
            {
              name: t("dashboard.research"),
              value: data?.questionTypeBreakdown.RESEARCH ?? 0,
            },
          ]}
          loading={isLoading}
        />
        <ThemesCard
          themes={data?.topThemes ?? []}
          loading={isLoading}
          title={t("dashboard.topThemes")}
          emptyLabel={t("dashboard.noData")}
        />
      </div>

      </>)}
      {/* Row 5: Recent Completed Sessions */}
      {(data?.recentSessions.length ?? 0) > 0 && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap gap-2 items-center justify-between space-y-0">
            <CardTitle>{t("dashboard.recentSessions")}</CardTitle>
            <Link href="/candidates">
              <Button variant="ghost" size="sm">
                {t("common.viewAll")} <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {data?.recentSessions.map((s) => (
                <Link
                  key={s.id}
                  href={`/interviews/${s.interviewId}/results?session=${s.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 transition-colors hover:bg-muted/50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                      {s.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="break-words [overflow-wrap:anywhere] text-sm font-medium">{s.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(s.date).toLocaleDateString(
                          locale === "zh" ? "zh-CN" : "en-US",
                          { day: "numeric", month: "short", year: "numeric" },
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-sm">
                    {s.score !== null && <ScoreBadge score={s.score} />}
                    <span className="text-muted-foreground">
                      {t("dashboard.messagesShort", { count: s.messages })}
                    </span>
                    <span className="text-muted-foreground">
                      {formatDuration(s.duration)}
                    </span>
                    <StatusBadge status={s.status} />
                  </div>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Row 6: Recent Interviews */}
      </>
      )}
      {interviews.isError && !interviews.data ? (
        <Card role="alert" className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm">Recent interviews couldn’t load.</p>
          <Button variant="outline" disabled={interviews.isFetching} onClick={() => void interviews.refetch()}>Retry interviews</Button>
        </Card>
      ) : interviews.data?.interviews.length !== 0 && <Card>
        <CardHeader className="flex flex-row flex-wrap gap-2 items-center justify-between space-y-0">
          <CardTitle>{t("dashboard.recentInterviews")}</CardTitle>
          <Link href="/interviews">
            <Button variant="ghost" size="sm">
              {t("common.viewAll")} <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          {interviews.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {interviews.data?.interviews.map((interview) => (
                <Link
                  key={interview.id}
                  href={`/interviews/${interview.id}/edit`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 transition-colors hover:bg-muted/50"
                >
                  <div>
                    <p className="font-medium [overflow-wrap:anywhere]">{interview.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {interview._count.questions}{" "}
                      {t("dashboard.questions").toLowerCase()} &middot;{" "}
                      {interview._count.sessions}{" "}
                      {t("sidebar.sessions").toLowerCase()}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {interview.publicSlug &&
                    interview.isActive &&
                    !interview.requireInvite ? (
                      <Badge
                        variant="outline"
                        className="gap-1 max-w-[200px] border-border bg-background text-foreground"
                      >
                        <Link2 className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          /i/{interview.publicSlug}
                        </span>
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="gap-1">
                        <Lock className="h-3 w-3" />
                        {t("dashboard.inviteOnly")}
                      </Badge>
                    )}
                    {interview.chatEnabled && (
                      <Badge variant="outline">{t("dashboard.chat")}</Badge>
                    )}
                    {interview.voiceEnabled && (
                      <Badge variant="outline">{t("dashboard.voice")}</Badge>
                    )}
                    {interview.videoEnabled && (
                      <Badge variant="outline">{t("dashboard.video")}</Badge>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Sub-components                                                     */
/* ------------------------------------------------------------------ */

function StatsCard({
  title,
  value,
  icon: Icon,
  loading,
}: {
  title: string;
  value?: string | number;
  icon: React.ElementType;
  loading: boolean;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-3 p-4 xl:flex-row xl:items-center xl:gap-4 xl:p-6">
        <div className="rounded-lg bg-muted p-2.5">
          <Icon className="h-5 w-5 text-primary" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          {loading ? (
            <Skeleton className="mt-1 h-7 w-16" />
          ) : (
            <p className="break-words text-xl sm:text-2xl font-bold tabular-nums">{value ?? 0}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function DailyChart({
  title,
  data,
  dataKey,
  color,
  yLabel,
  loading,
}: {
  title: string;
  data: { date: string; [key: string]: number | string }[];
  dataKey: string;
  color: string;
  yLabel: string;
  loading: boolean;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-48 w-full" />
        ) : data.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
            No data yet
          </div>
        ) : (
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                margin={{ top: 4, right: 4, bottom: 0, left: -20 }}
              >
                <XAxis
                  dataKey="date"
                  tickFormatter={formatShortDate}
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={16}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  labelFormatter={(label) => formatShortDate(String(label))}
                  formatter={(value) => [
                    `${Number(value).toLocaleString()} ${yLabel}`,
                    title,
                  ]}
                />
                <Bar
                  dataKey={dataKey}
                  fill={color}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={40}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function DailyDoubleChart({
  title,
  data,
  loading,
}: {
  title: string;
  data: {
    date: string;
    interviews: number;
    questions: number;
    [key: string]: number | string;
  }[];
  loading: boolean;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-48 w-full" />
        ) : data.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
            No data yet
          </div>
        ) : (
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                margin={{ top: 4, right: 4, bottom: 0, left: -20 }}
              >
                <XAxis
                  dataKey="date"
                  tickFormatter={formatShortDate}
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={16}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  labelFormatter={(label) => formatShortDate(String(label))}
                />
                <Legend
                  verticalAlign="top"
                  align="right"
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: "12px", paddingBottom: "4px" }}
                />
                <Bar
                  dataKey="interviews"
                  name="Interviews"
                  fill={CHART_COLORS.primary}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={20}
                />
                <Bar
                  dataKey="questions"
                  name="Questions"
                  fill={CHART_COLORS.orange}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={20}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PieCard({
  title,
  centerLabel,
  data,
  loading,
}: {
  title: string;
  centerLabel: string;
  data: { name: string; value: number }[];
  loading: boolean;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const filtered = data.filter((d) => d.value > 0);
  const [hovered, setHovered] = useState<number | null>(null);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="pb-6">
        {loading ? (
          <Skeleton className="h-80 w-full" />
        ) : total === 0 ? (
          <div className="flex h-80 items-center justify-center text-sm text-muted-foreground">
            No data yet
          </div>
        ) : (
          <div>
            <div className="relative flex items-center justify-center py-6">
              <div className="h-52 w-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={filtered}
                      cx="50%"
                      cy="50%"
                      innerRadius="84%"
                      outerRadius="98%"
                      dataKey="value"
                      strokeWidth={1}
                      stroke="hsl(var(--card))"
                      cornerRadius={10}
                      paddingAngle={1}
                      onMouseEnter={(_, idx) => setHovered(idx)}
                      onMouseLeave={() => setHovered(null)}
                    >
                      {filtered.map((_, idx) => (
                        <Cell
                          key={idx}
                          fill={PIE_COLORS[idx % PIE_COLORS.length]}
                          opacity={
                            hovered === null || hovered === idx ? 1 : 0.4
                          }
                          style={{
                            transition: "opacity 0.2s ease, filter 0.2s ease",
                            filter:
                              hovered === idx
                                ? "brightness(1.1) drop-shadow(0 2px 4px rgba(0,0,0,0.2))"
                                : "none",
                            cursor: "pointer",
                          }}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(value, name) => [
                        `${Number(value)} (${Math.round((Number(value) / total) * 100)}%)`,
                        String(name),
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xs text-muted-foreground/60">
                  {centerLabel}
                </span>
                <span className="text-4xl">{total.toLocaleString()}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
              {data.map((d, idx) => (
                <div key={d.name} className="flex items-center gap-1.5 text-xs">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: PIE_COLORS[idx % PIE_COLORS.length],
                    }}
                  />
                  <span className="text-muted-foreground">{d.name}</span>
                  <span className="font-medium">{d.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ThemesCard({
  themes,
  loading,
  title,
  emptyLabel,
}: {
  themes: { theme: string; count: number }[];
  loading: boolean;
  title: string;
  emptyLabel: string;
}) {
  const maxCount = themes.length > 0 ? themes[0].count : 1;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-48 w-full" />
        ) : themes.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
            {emptyLabel}
          </div>
        ) : (
          <div className="space-y-2.5">
            {themes.map((t) => (
              <div key={t.theme} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="truncate text-muted-foreground">
                    {t.theme}
                  </span>
                  <span className="ml-2 shrink-0 font-medium">{t.count}</span>
                </div>
                <div className="h-1.5 rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${(t.count / maxCount) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ScoreBadge({ score }: { score: number }) {
  const color =
    score >= 7
      ? "text-green-700 dark:text-green-400"
      : score >= 4
        ? "text-amber-700 dark:text-amber-400"
        : "text-red-700 dark:text-red-400";
  return (
    <span className={`font-semibold ${color}`}>{score.toFixed(1)}/10</span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    COMPLETED: "bg-green-500/10 text-green-700 dark:text-green-400",
    IN_PROGRESS: "bg-selected text-link",
    NOT_STARTED: "bg-muted text-muted-foreground",
  };
  const labels: Record<string, string> = {
    COMPLETED: "Completed",
    IN_PROGRESS: "In Progress",
    NOT_STARTED: "Not Started",
  };
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${styles[status] ?? "bg-muted text-muted-foreground"}`}
    >
      {labels[status] ?? status}
    </span>
  );
}
