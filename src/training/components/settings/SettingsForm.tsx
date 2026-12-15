"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useState } from "react";
import Image from "next/image";
import { useTranslations } from "use-intl";
import { clsx } from "clsx";
import {
  Save,
  Check,
  User,
  Eye,
  EyeOff,
  Layers,
  Sparkles,
  Zap,
  AlertTriangle,
  RotateCcw
} from "lucide-react";

interface SettingsData {
  uiLanguage: string;
  questionLanguage: string;
  defaultDifficulty: string;
  defaultCategories: string[];
  targetStack: string[];
  outputModality: string;
  voiceSpeed: number;
  feedbackMode: string;
}

const CATEGORIES = [
  { value: "technical", label: "Technical" },
  { value: "coding", label: "Coding" },
  { value: "system_design", label: "System Design" },
  { value: "behavioral", label: "Behavioral" },
];

const STACK_OPTIONS = [
  { value: "angular", label: "Angular" },
  { value: "spring_boot", label: "Spring Boot" },
  { value: "postgresql", label: "PostgreSQL" },
  { value: "typescript", label: "TypeScript" },
  { value: "node.js", label: "Node.js" },
  { value: "react", label: "React" },
  { value: "next.js", label: "Next.js" },
  { value: "java", label: "Java" },
  { value: "docker", label: "Docker/K8s" },
  { value: "aws", label: "AWS" },
  { value: "python", label: "Python/Django" },
  { value: "go", label: "Go" },
  { value: "rust", label: "Rust" },
  { value: "flutter", label: "Flutter" },
  { value: "swift", label: "Swift/iOS" },
  { value: "kotlin", label: "Kotlin/Android" },
];

const DIFFICULTIES = [
  { value: "junior", label: "Junior" },
  { value: "mid", label: "Mid" },
  { value: "senior", label: "Senior" },
];



export function SettingsForm({
  initialSettings,
  userName,
  userImage,
  totalSessions,
  avgScore,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  initialSettings: any;
  userName: string;
  userImage: string | null;
  totalSessions: number;
  avgScore: number;
}) {
  const t = useTranslations("Settings");
  const [settings, setSettings] = useState<SettingsData>({
    ...initialSettings,
    feedbackMode: initialSettings.feedbackMode ?? "live",
    outputModality: initialSettings.outputModality ?? "text",
  });
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [persisted, setPersisted] = useState(settings);
  const dirty = JSON.stringify(settings) !== JSON.stringify(persisted);
  const [saved, setSaved] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [resetting, setResetting] = useState(false);

  const toggleArrayItem = (
    field: "defaultCategories" | "targetStack",
    value: string
  ) => {
    setSettings((prev) => {
      const arr = prev[field];
      const next = arr.includes(value)
        ? arr.filter((v) => v !== value)
        : [...arr, value];
      if (next.length === 0) return prev;
      return { ...prev, [field]: next };
    });
  };

  const handleSave = async () => {
    setSaveFailed(false);
    setSaving(true);
    setSaved(false);
    try {
      const result = await fetch("/api/training/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (!result.ok) throw new Error("Unable to save preferences");
      setPersisted(settings);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (error) {
      setSaveFailed(true);
      console.error("Error saving settings:", error);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const res = await fetch("/api/training/settings/reset", { method: "POST" });
      if (res.ok) {
        window.location.reload();
      } else {
        alert("Failed to reset stats");
      }
    } catch (error) {
      console.error("Error resetting stats:", error);
    } finally {
      setResetting(false);
      setResetConfirm(false);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 relative pb-2">
      {/* 1. Profile Card */}
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border bg-card p-5 md:col-span-12">
        <div className="relative">
          <div className="w-14 h-14 rounded-full bg-muted border-2 border-primary/30 flex items-center justify-center p-1.5 shadow-[0_0_15px_rgba(210,187,255,0.1)]">
            <div className="w-full h-full rounded-full bg-zinc-800 flex items-center justify-center overflow-hidden">
               {userImage ? (
                 <Image
                   unoptimized src={userImage}
                   alt={userName}
                   width={96}
                   height={96}
                   className="object-cover rounded-full"
                 />
               ) : (
                 <User className="w-6 h-6 text-muted-foreground" />
               )}
            </div>
          </div>
          <div className="absolute -bottom-1 -right-1 bg-primary text-primary-foreground rounded-full p-1">
            <Sparkles className="w-4 h-4 fill-current" />
          </div>
        </div>
        <h3 className="min-w-0 text-lg font-semibold tracking-tight">{userName}</h3>
        
        <div className="flex w-full justify-around gap-4 sm:ml-auto sm:w-auto sm:gap-8">
          <div className="flex flex-col items-center">
            <span className="text-foreground text-xl font-bold font-mono">{totalSessions}</span>
            <span className="text-xs text-muted-foreground">{t("sessionsCount")}</span>
          </div>
          <div className="h-10 w-[1px] bg-muted/30 mx-2" />
          <div className="flex flex-col items-center">
            <span className="text-primary text-xl font-bold font-mono">{Math.round(avgScore)}%</span>
            <span className="text-xs text-muted-foreground">{t("avgScore")}</span>
          </div>
        </div>
      </div>

      {/* 3. Feedback Mode */}
      <div className="md:col-span-12 bg-card/70 rounded-xl border border-border p-4 sm:p-6">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
            <Eye className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-foreground">{t("feedbackMode")}</h3>
            <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">{t("feedbackModeSub")}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <button
            onClick={() => setSettings(s => ({ ...s, feedbackMode: "live" }))}
            className={clsx(
              "flex items-start gap-4 p-5 rounded-xl border transition-all text-left",
              settings.feedbackMode === "live"
                ? "bg-primary/10 border-primary/50 shadow-[0_0_20px_rgba(210,187,255,0.1)]"
                : "bg-muted/30 border-border/50 hover:border-border hover:bg-muted"
            )}
          >
            <div className={clsx(
              "w-10 h-10 rounded-full flex items-center justify-center shrink-0",
              settings.feedbackMode === "live" ? "bg-primary/20" : "bg-muted"
            )}>
              <Eye className={clsx("h-5 w-5", settings.feedbackMode === "live" ? "text-primary" : "text-muted-foreground")} />
            </div>
            <div className="flex-1">
              <span className={clsx(
                "block text-sm font-bold mb-1",
                settings.feedbackMode === "live" ? "text-foreground" : "text-muted-foreground"
              )}>{t("feedbackLive")}</span>
              <span className="block text-xs text-foreground/80 leading-relaxed">{t("feedbackLiveDesc")}</span>
            </div>
            {settings.feedbackMode === "live" && <Check className="h-4 w-4 text-primary shrink-0 mt-0.5 stroke-[3]" />}
          </button>

          <button
            onClick={() => setSettings(s => ({ ...s, feedbackMode: "silent" }))}
            className={clsx(
              "flex items-start gap-4 p-5 rounded-xl border transition-all text-left",
              settings.feedbackMode === "silent"
                ? "bg-primary/10 border-primary/50 shadow-[0_0_20px_rgba(210,187,255,0.1)]"
                : "bg-muted/30 border-border/50 hover:border-border hover:bg-muted"
            )}
          >
            <div className={clsx(
              "w-10 h-10 rounded-full flex items-center justify-center shrink-0",
              settings.feedbackMode === "silent" ? "bg-primary/20" : "bg-muted"
            )}>
              <EyeOff className={clsx("h-5 w-5", settings.feedbackMode === "silent" ? "text-primary" : "text-muted-foreground")} />
            </div>
            <div className="flex-1">
              <span className={clsx(
                "block text-sm font-bold mb-1",
                settings.feedbackMode === "silent" ? "text-foreground" : "text-muted-foreground"
              )}>{t("feedbackSilent")}</span>
              <span className="block text-xs text-foreground/80 leading-relaxed">{t("feedbackSilentDesc")}</span>
            </div>
            {settings.feedbackMode === "silent" && <Check className="h-4 w-4 text-primary shrink-0 mt-0.5 stroke-[3]" />}
          </button>
        </div>
      </div>

      {/* 4. Technical Stack */}
      <div className="md:col-span-12 bg-card/70 rounded-xl border border-border p-6 flex flex-col group hover:bg-muted/50 transition-all duration-300 shadow-lg">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-lg bg-secondary/10 flex items-center justify-center border border-secondary/20">
            <Layers className="w-5 h-5 text-muted-foreground" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-foreground tracking-tight">{t("sectionStack")}</h3>
            <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">{t("sectionStackSub")}</p>
          </div>
        </div>

        <div className="flex-1">
          <p className="text-sm text-muted-foreground mb-8 leading-relaxed max-w-2xl">Choose the languages, frameworks and tools you use to personalize your practice interviews.</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {STACK_OPTIONS.map((tech) => (
              <button
                key={tech.value}
                onClick={() => toggleArrayItem("targetStack", tech.value)}
                className={clsx(
                  "px-4 py-2.5 rounded-lg font-mono text-[10px] transition-all border flex items-center justify-between group/tech uppercase",
                  settings.targetStack.includes(tech.value)
                    ? "bg-primary text-primary-foreground border-primary shadow-glow font-black"
                    : "bg-background/60 border-border/50 text-muted-foreground hover:border-border"
                )}
              >
                {tech.label}
                {settings.targetStack.includes(tech.value) && <Check className="w-3 h-3 stroke-[3]" />}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 5. Session Defaults */}
      <div className="md:col-span-12 bg-card/70 rounded-xl border border-border p-6 flex flex-col group hover:bg-muted/50 transition-all duration-300 shadow-lg">
        <div className="flex items-center gap-3 mb-10">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/20">
            <Zap className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-foreground tracking-tight">{t("sectionDefaults")}</h3>
            <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">{t("sectionDefaultsSub")}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-7">
          <div className="md:col-span-12">
            <h4 className="text-[11px] font-bold text-primary opacity-80 mb-6 uppercase tracking-[0.3em] flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary shadow-glow" />
              {t("sectionDifficulty")}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.value}
                  onClick={() => setSettings(s => ({ ...s, defaultDifficulty: d.value }))}
                  className={clsx(
                    "w-full px-6 py-4 rounded-xl font-bold text-sm transition-all border flex items-center justify-between group/diff",
                    settings.defaultDifficulty === d.value
                      ? "bg-primary border-primary text-primary-foreground shadow-xl scale-[1.02]"
                      : "bg-background/60 border-border/50 text-muted-foreground hover:bg-background hover:border-border"
                  )}
                >
                  <span className="flex flex-col items-start gap-1">
                    
                    {d.label}
                  </span>
                  <div className={clsx(
                    "w-5 h-5 rounded-full border flex items-center justify-center transition-all",
                    settings.defaultDifficulty === d.value ? "bg-white text-primary border-white" : "border-border"
                  )}>
                    {settings.defaultDifficulty === d.value && <Check className="w-3 h-3 stroke-[4]" />}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-12">
            <h4 className="text-[11px] font-bold text-primary opacity-80 mb-6 uppercase tracking-[0.3em] flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary shadow-glow" />
              {t("outputModality")}
            </h4>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <button
                onClick={() => setSettings(s => ({ ...s, outputModality: "text" }))}
                className={clsx(
                  "gap-2 px-4 py-4 rounded-xl text-sm font-semibold transition-all border flex items-center justify-between group/mod",
                  settings.outputModality === "text"
                    ? "bg-muted/30 border-primary/50 text-foreground shadow-[0_0_20px_rgba(249,115,22,0.05)]"
                    : "bg-background/60 border-border/50 text-muted-foreground hover:bg-background hover:border-border"
                )}
              >
                Text Only
                <div className={clsx(
                  "w-6 h-6 rounded-lg border transition-all flex items-center justify-center",
                  settings.outputModality === "text"
                    ? "bg-primary border-primary"
                    : "bg-background border-border"
                )}>
                  {settings.outputModality === "text" && <Check className="w-3.5 h-3.5 text-foreground stroke-[3]" />}
                </div>
              </button>

              <button
                onClick={() => setSettings(s => ({ ...s, outputModality: "voice" }))}
                className={clsx(
                  "px-6 py-5 rounded-xl text-sm font-black transition-all border flex items-center justify-between group/mod",
                  settings.outputModality === "voice"
                    ? "bg-muted/30 border-primary/50 text-foreground shadow-[0_0_20px_rgba(249,115,22,0.05)]"
                    : "bg-background/60 border-border/50 text-muted-foreground hover:bg-background hover:border-border"
                )}
              >
                Voice Only
                <div className={clsx(
                  "w-6 h-6 rounded-lg border transition-all flex items-center justify-center",
                  settings.outputModality === "voice"
                    ? "bg-primary border-primary"
                    : "bg-background border-border"
                )}>
                  {settings.outputModality === "voice" && <Check className="w-3.5 h-3.5 text-foreground stroke-[3]" />}
                </div>
              </button>
            </div>
          </div>

          <div className="md:col-span-12">
             <h4 className="text-[11px] font-bold text-primary opacity-80 mb-6 uppercase tracking-[0.3em] flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary shadow-glow" />
              {t("sectionCategories")}
            </h4>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {CATEGORIES.map((c) => (
                <button
                  key={c.value}
                  onClick={() => toggleArrayItem("defaultCategories", c.value)}
                  className={clsx(
                    "px-6 py-5 rounded-xl text-sm font-black transition-all border flex items-center justify-between group/cat",
                    settings.defaultCategories.includes(c.value)
                      ? "bg-muted/30 border-primary/50 text-foreground shadow-[0_0_20px_rgba(249,115,22,0.05)]"
                      : "bg-background/60 border-border/50 text-muted-foreground hover:bg-background hover:border-border"
                  )}
                >
                  {c.label}
                  <div className={clsx(
                    "w-6 h-6 rounded-lg border transition-all flex items-center justify-center",
                    settings.defaultCategories.includes(c.value)
                      ? "bg-primary border-primary rotate-0"
                      : "bg-background border-border -rotate-12"
                  )}>
                    {settings.defaultCategories.includes(c.value) && <Check className="w-3.5 h-3.5 text-foreground stroke-[3]" />}
                  </div>
                </button>
              ))}
            </div>
            <div className="mt-8 p-4 rounded-xl bg-primary/5 border border-primary/10">
               <p className="text-sm text-muted-foreground leading-relaxed">
                 {t("sectionCategoriesNote")}
               </p>
            </div>
          </div>
        </div>
      </div>

      {/* 6. Danger Zone */}
      <div className="md:col-span-12 mt-12 pt-12 border-t border-red-500/20">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-red-500/10 flex items-center justify-center border border-red-500/20">
            <AlertTriangle className="w-5 h-5 text-red-700 dark:text-red-400" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-red-700 dark:text-red-400 tracking-tight">Danger zone</h3>
            <p className="text-[10px] text-red-700 dark:text-red-400 font-mono uppercase tracking-widest">Irreversible actions</p>
          </div>
        </div>

        <div className="bg-red-500/5 rounded-xl border border-red-500/10 p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <h4 className="text-sm font-bold text-foreground mb-1">Reset practice data</h4>
            <p className="text-xs text-foreground/80 leading-relaxed">This permanently removes your practice sessions, answers, bookmarks and saved questions.</p>
          </div>
          
          <button
            onClick={() => setResetConfirm(true)}
            className="whitespace-nowrap px-6 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 text-xs font-bold transition-all hover:bg-red-500 hover:text-white"
          >
            Reset practice
          </button>
        </div>
      </div>

      {/* Reset Confirmation Modal */}
      <AlertDialog.Root open={resetConfirm} onOpenChange={(open) => { if (!resetting) setResetConfirm(open); }}>
        <AlertDialog.Portal>
          <AlertDialog.Backdrop className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm" />
          <AlertDialog.Popup className="fixed left-1/2 top-1/2 z-[101] max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border bg-card p-5 shadow-2xl sm:p-8">
            <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-6">
              <AlertTriangle className="w-8 h-8 text-red-700 dark:text-red-400" />
            </div>
            <AlertDialog.Title className="text-xl font-bold text-foreground text-center mb-2">Delete all practice data?</AlertDialog.Title>
            <AlertDialog.Description className="text-sm text-muted-foreground text-center mb-8">This cannot be undone. Your hiring interviews are unaffected.</AlertDialog.Description>
            <div className="flex flex-col gap-3 sm:flex-row">
              <AlertDialog.Close disabled={resetting}
                className="flex-1 rounded-xl border border-border px-4 py-3 text-sm font-bold text-muted-foreground transition-all hover:bg-muted"
              >
                Cancel
              </AlertDialog.Close>
              <button
                onClick={handleReset}
                disabled={resetting}
                className="flex-1 rounded-xl bg-red-700 px-4 py-3 text-sm font-bold text-white transition-all hover:bg-red-600 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {resetting ? (
                  <div className="w-4 h-4 border-2 border-border border-t-white rounded-full animate-spin" />
                ) : (
                  <RotateCcw className="w-4 h-4" />
                )}
                Delete practice data
              </button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Portal>
      </AlertDialog.Root>

      <div className={clsx("z-10 bg-background py-3 md:col-span-12", (dirty || saving || saveFailed) && "sticky bottom-0")}>
        <div className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3">
          <span role="status" className="text-sm text-muted-foreground">{saveFailed ? "Could not save. Try again." : saving ? "Saving…" : dirty ? "Unsaved changes" : "Preferences saved"}</span>
          <button
            onClick={handleSave}
            disabled={saving || !dirty}
            className={clsx(
              "flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-60 active:scale-95",
              saved && !dirty
                ? "bg-emerald-500 text-white ring-8 ring-emerald-500/10"
                : "bg-primary text-primary-foreground hover:bg-royal-hover",
              saving && "opacity-50 cursor-not-allowed"
            )}
          >
            {saved && !dirty ? (
              <>
                <Check className="h-4 w-4 stroke-[4]" />
                {t("savedButton")}
              </>
            ) : (
              <>
                {saving ? (
                   <div className="w-4 h-4 border-2 border-[#25005a]/30 border-t-[#25005a] rounded-full animate-spin" />
                ) : (
                   <Save className="h-4 w-4 stroke-[3]" />
                )}
                {saving ? t("savingButton") : t("saveButton")}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
