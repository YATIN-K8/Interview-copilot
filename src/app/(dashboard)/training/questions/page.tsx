import { problems } from "@/training/lib/coding/problems.mjs";
import { redirect } from "next/navigation";
import { auth } from "@/training/lib/auth";
import { prisma } from "@/training/lib/db";
import { QuestionLibrary } from "@/training/components/QuestionLibrary";

function queryCatalog() {
  return prisma.questionBank.findMany({
    where: { isActive: true, language: "en" },
    orderBy: { questionText: "asc" },
    select: {
      id: true,
      questionText: true,
      category: true,
      difficulty: true,
      tags: true,
      language: true,
    },
  });
}

// Only public catalog fields are shared. Re-check the active list after three
// seconds. Failed reads are never reused. Access and saved items remain per user.
const editors = new Map(problems.map((p) => [p.sourceId, p.fn]));
async function loadCatalog() {
  const questions = await queryCatalog();
  const items = (process.env.JUDGE0_TLS || process.env.JUDGE0_LOCAL_TOKEN)
    ? questions.map((q) => ({ ...q, codingKey: editors.get(q.id) }))
    : questions;
  return { items, ids: new Set(questions.map((q) => q.id)) };
}

let catalog: ReturnType<typeof loadCatalog> | undefined;
let expiresAt = 0;
function readCatalog() {
  if (!catalog || Date.now() >= expiresAt) {
    expiresAt = Infinity;
    catalog = loadCatalog().finally(() => { expiresAt = Date.now() + 3000; })
      .catch((error) => {
        catalog = undefined;
        throw error;
      });
  }
  return catalog;
}

export default async function Questions() {
  const session = await auth();
  if (!session) redirect("/login");
  const [{ items, ids }, settings] = await Promise.all([
    readCatalog(),
    prisma.userSettings.findUnique({ where: { userId: session.user.id }, select: { savedQuestions: true, outputModality: true } }),
  ]);
  return (
    <QuestionLibrary
      questions={items}
      saved={settings?.savedQuestions.filter((id) => ids.has(id)) ?? []}
      voice={settings?.outputModality === "voice"}
    />
  );
}
