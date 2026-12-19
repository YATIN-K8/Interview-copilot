"use client";

import { useState } from "react";
import { useRouter } from "@/training/navigation";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Link } from "@/training/navigation";
import { plannedQuestions } from "@/training/lib/questions/constants";

type TechItem = { id: string; category: string };

const TECHNOLOGIES: TechItem[] = [
  { id: "React", category: "technical" },
  { id: "Angular", category: "technical" },
  { id: "Spring Boot + Kotlin", category: "technical" },
  { id: "Java", category: "technical" },
  { id: "JavaScript", category: "technical" },
  { id: "Python", category: "technical" },
  { id: "AWS", category: "technical" },
  { id: "CI/CD", category: "technical" },
  { id: "Node.js", category: "technical" },
  { id: "Design Patterns", category: "system_design" },
  { id: "System Design", category: "system_design" },
];

const DIFFICULTIES = [
  { id: "junior", label: "Junior", level: "Lvl 1-2" },
  { id: "mid", label: "Mid-Level", level: "Lvl 3-5" },
  { id: "senior", label: "Senior", level: "Lvl 6+" },
];


const DURATIONS = [
  { minutes: 60, label: "60 min", subKey: "duration60" },
  { minutes: 5, label: "5 min", subKey: "duration5" },
  { minutes: 15, label: "15 min", subKey: "duration15" },
  { minutes: 30, label: "30 min", subKey: "duration30" },
];

const MODE_TO_CATEGORY: Record<string, string> = {
  technical: "technical",
  behavioral: "behavioral",
  system_design: "system_design",
  live_coding: "coding",
  mixed: "mixed",
};

const INTERVIEW_MODES = [
  { value: "technical", labelKey: "modeTechnical" },
  { value: "behavioral", labelKey: "modeBehavioral" },
  { value: "system_design", labelKey: "modeSystemDesign" },
  { value: "live_coding", labelKey: "modeLiveCoding" },
  { value: "mixed", labelKey: "modeMixed" },
];

interface RoadmapConfig {
  tech: string | null;
  interviewMode: string;
  difficulty: string;
  durationMinutes: number;
  questionCountOverride?: number;
  feedbackMode?: string;
  timerEnabled?: boolean;
}

const ROADMAPS: {
  id: string;
  labelKey: string;
  tagKey: string;
  config: RoadmapConfig;
}[] = [
  {
    id: "angular",
    labelKey: "roadmapAngularLabel",
    tagKey: "roadmapAngularTag",
    config: {
      tech: "Angular",
      interviewMode: "technical",
      difficulty: "mid",
      durationMinutes: 15,
    },
  },
  {
    id: "spring",
    labelKey: "roadmapSpringLabel",
    tagKey: "roadmapSpringTag",
    config: {
      tech: "Spring Boot + Kotlin",
      interviewMode: "technical",
      difficulty: "mid",
      durationMinutes: 15,
    },
  },
  {
    id: "patterns",
    labelKey: "roadmapPatternsLabel",
    tagKey: "roadmapPatternsTag",
    config: {
      tech: "Design Patterns",
      interviewMode: "system_design",
      difficulty: "mid",
      durationMinutes: 30,
    },
  },
  {
    id: "algorithms",
    labelKey: "roadmapAlgorithmsLabel",
    tagKey: "roadmapAlgorithmsTag",
    config: {
      tech: "JavaScript",
      interviewMode: "live_coding",
      difficulty: "mid",
      durationMinutes: 30,
    },
  },
  {
    id: "friday",
    labelKey: "roadmapFridayLabel",
    tagKey: "roadmapFridayTag",
    config: {
      tech: null,
      interviewMode: "mixed",
      difficulty: "mid",
      durationMinutes: 30,
      questionCountOverride: 10,
      feedbackMode: "silent",
      timerEnabled: true,
    },
  },
];


interface SessionConfigFormProps {
  maxMinutes: number;
  category?: string;
  settings?: {
    feedbackMode?: string;
    defaultCategories?: string[];
    defaultDifficulty?: string;
    outputModality?: string;
    targetStack?: string[];
  } | null;
}

export function SessionConfigForm({ settings, category, maxMinutes }: SessionConfigFormProps) {
  const router = useRouter();
  const t = useTranslations("SessionConfig");

  const initialTech = settings?.targetStack?.length
    ? TECHNOLOGIES.find((t) =>
        settings.targetStack?.some((s) => s.toLowerCase() === t.id.toLowerCase()),
      ) || TECHNOLOGIES[0]
    : TECHNOLOGIES[0];

  const [selectedTech, setSelectedTech] = useState<TechItem | null>(initialTech);
  const [difficulty, setDifficulty] = useState(settings?.defaultDifficulty || "mid");
  const [durationMinutes, setDurationMinutes] = useState(Math.min(15,maxMinutes));
  const [outputModality, setOutputModality] = useState(
    settings?.outputModality === "voice" ? "voice" : "text",
  );
  const [interviewMode, setInterviewMode] = useState(
    Object.keys(MODE_TO_CATEGORY).find(
      (key) => MODE_TO_CATEGORY[key] === (category || settings?.defaultCategories?.[0]),
    ) ?? "technical",
  );
  const [activeRoadmap, setActiveRoadmap] = useState<string | null>(null);
  const [questionCountOverride, setQuestionCountOverride] = useState<number | null>(null);
  const [feedbackMode, setFeedbackMode] = useState(settings?.feedbackMode ?? "live");
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const estimatedQuestions =
    questionCountOverride ?? plannedQuestions(MODE_TO_CATEGORY[interviewMode] ?? interviewMode, difficulty, durationMinutes);

  const applyRoadmap = (roadmap: (typeof ROADMAPS)[number]) => {
    const {
      tech,
      interviewMode: mode,
      difficulty: diff,
      durationMinutes: dur,
      questionCountOverride: qOverride,
    } = roadmap.config;
    setSelectedTech(tech ? (TECHNOLOGIES.find((t) => t.id === tech) ?? null) : null);
    setInterviewMode(mode);
    setDifficulty(diff);
    setDurationMinutes(Math.min(dur,maxMinutes));
    setActiveRoadmap(roadmap.id);
    setQuestionCountOverride(dur <= maxMinutes ? qOverride ?? null : null);
    setFeedbackMode(roadmap.config.feedbackMode ?? settings?.feedbackMode ?? "live");
    if (roadmap.config.timerEnabled !== undefined) setTimerEnabled(roadmap.config.timerEnabled);
  };

  const clearRoadmap = () => {
    setActiveRoadmap(null);
    setQuestionCountOverride(null);
  };

  const handleSubmit = async () => {
    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/training/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: MODE_TO_CATEGORY[interviewMode] ?? interviewMode,
          difficulty,
          durationMinutes,
          totalQuestions: estimatedQuestions,
          language: "en",
          outputModality,
          feedbackMode,
          timerEnabled,
          targetStack: selectedTech ? ({
            "Spring Boot + Kotlin": ["spring_boot", "kotlin"],
            "Design Patterns": ["architecture", "design-patterns"],
            "System Design": ["system_design", "system-design"],
            "CI/CD": ["cicd"],
          } as Record<string, string[]>)[selectedTech.id] ?? [selectedTech.id.toLowerCase().replace(".", "")] : [],
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to create session");
      }

      const { sessionId } = await res.json();
      router.push(`/training/session/${sessionId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setIsSubmitting(false);
    }
  };

  const fields = [
    {
      label: t("interviewMode"),
      value: interviewMode,
      options: INTERVIEW_MODES.map((m) => [m.value, t(m.labelKey)]),
      change: setInterviewMode,
    },
    {
      label: t("techArea"),
      value: selectedTech?.id ?? "",
      options: [
        ["", "Any technology"],
        ...TECHNOLOGIES.map((tech) => [tech.id, tech.id]),
      ],
      change: (v: string) => setSelectedTech(TECHNOLOGIES.find((tech) => tech.id === v) ?? null),
    },
    {
      label: t("difficultyLabel"),
      value: difficulty,
      options: DIFFICULTIES.map((d) => [d.id, t(d.id)]),
      change: setDifficulty,
    },
    {
      label: t("sessionDuration"),
      value: String(durationMinutes),
      options: DURATIONS.filter(d=>d.minutes<=maxMinutes).sort((a,b)=>a.minutes-b.minutes).map((d) => [String(d.minutes), d.label]),
      change: (v: string) => setDurationMinutes(Number(v)),
    },
    {
      label: "Answer format",
      value: outputModality,
      options: [
        ["text", "Text"],
        ["voice", "Voice"],
      ],
      change: setOutputModality,
    },
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-5 py-5">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          {"Mock Interviews"}
        </h1>
        <p className="mt-1 text-muted-foreground">
          {"Choose a preset or set up your own interview."}
        </p>
      </div>
      <Card>
        <CardHeader className="py-4">
          <CardTitle className="text-lg">{"Quick start"}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2 pb-4">
          {ROADMAPS.map((r) => (
            <Button
              key={r.id}
              variant={activeRoadmap === r.id ? "default" : "outline"}
              size="sm"
              aria-pressed={activeRoadmap === r.id}
              title={t(r.tagKey)}
              onClick={() => applyRoadmap(r)}
            >
              {t(r.labelKey)}
            </Button>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="py-4">
          <CardTitle className="text-lg">{"Interview settings"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            {fields.map((f) => (
              <label key={f.label} className="space-y-2 text-sm font-medium">
                {f.label}
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={f.value}
                  onChange={(e) => {
                    clearRoadmap();
                    f.change(e.target.value);
                  }}
                >
                  {f.options.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="divide-y border-y text-sm font-medium">
            <label className="flex items-center justify-between gap-3 py-3">
              {"Show feedback after each answer"}
              <Switch
                aria-label="Show feedback after each answer"
                checked={feedbackMode === "live"}
                onCheckedChange={(v) => {
                  clearRoadmap();
                  setFeedbackMode(v ? "live" : "silent");
                }}
              />
            </label>
            <label className="flex items-center justify-between gap-3 py-3">
              {"Show question timer"}
              <Switch
                aria-label="Show question timer"
                checked={timerEnabled}
                onCheckedChange={(v) => {
                  clearRoadmap();
                  setTimerEnabled(v);
                }}
              />
            </label>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <span className="mr-auto text-sm text-muted-foreground">
              {t("questionsUnit", {count: estimatedQuestions})}
            </span>
            <Button variant="outline" asChild>
              <Link href="/training/dashboard">{"Cancel"}</Link>
            </Button>
            <Button disabled={isSubmitting} onClick={handleSubmit}>
              {isSubmitting ? t("startingButton") : t("startInterview")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
