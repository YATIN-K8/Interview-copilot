import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/training/lib/auth";
import { prisma } from "@/training/lib/db";
import { SettingsForm } from "@/training/components/settings/SettingsForm";
import { getTranslations } from "@/training/locale";
import { getGlobalStats } from "@/training/lib/analytics";

export default async function SettingsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  const t = await getTranslations("Settings");

  const [settings, globalStats] = await Promise.all([
    prisma.userSettings.upsert({
      where: { userId: session.user.id },
      create: { userId: session.user.id },
      update: {},
    }),
    getGlobalStats(session.user.id),
  ]);

  const { totalSessions, avgScore } = globalStats;

  return (
    <main className="bg-background text-foreground">
      <div className="mx-auto max-w-5xl py-6">
        <Link className="mb-4 inline-block text-sm text-link hover:underline" href="/account">← Account Settings</Link>
        <header className="mb-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight mb-2">
              Practice preferences
            </h1>
            <p className="text-muted-foreground text-base max-w-xl">
              {t("subtitle")}
            </p>
          </div>
        </header>

        <SettingsForm
          userName={session.user.name || "Developer"}
          userImage={session.user.image || null}
          totalSessions={totalSessions}
          avgScore={avgScore}
          initialSettings={{
            feedbackMode: settings.feedbackMode,
            uiLanguage: "en",
            questionLanguage: "en",
            defaultDifficulty: settings.defaultDifficulty,
            defaultCategories: settings.defaultCategories,
            targetStack: settings.targetStack,
            outputModality: settings.outputModality,
            voiceSpeed: settings.voiceSpeed,
          }}
        />
      </div>
    </main>
  );
}
