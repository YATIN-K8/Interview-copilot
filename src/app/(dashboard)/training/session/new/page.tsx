import { SessionConfigForm } from "@/training/components/session/SessionConfigForm";
import { practiceMinutes } from "@/lib/ai/allowances";
import { readConnection } from "@/lib/ai/personal";
import { auth } from "@/training/lib/auth";
import { prisma } from "@/training/lib/db";

export default async function NewSessionPage({searchParams}:{searchParams: Promise<{category?:string}>}) {
  const session = await auth();
  
  let settings = null;
  if (session?.user?.id) {
    settings = await prisma.userSettings.upsert({
      where: { userId: session.user.id },
      create: { userId: session.user.id },
      update: {},
    });
  }

  const maxMinutes = practiceMinutes(!!session && !!await readConnection(session.user));
  return <SessionConfigForm maxMinutes={maxMinutes} settings={settings} category={(await searchParams).category} />;
}
