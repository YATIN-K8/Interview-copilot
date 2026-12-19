import { notFound, redirect } from "next/navigation";
import { auth } from "@/training/lib/auth";
import { nativeView } from "@/training/lib/coding/native.mjs";
import { problems } from "@/training/lib/coding/problems.mjs";
import type { Challenge } from "@/training/lib/coding/types";
import { CodingRoom } from "@/training/components/coding/CodingRoom";

export default async function CodingPage() {
  const session = await auth();
  if (!session) redirect("/login");
  if (!(process.env.JUDGE0_TLS || process.env.JUDGE0_LOCAL_TOKEN)) notFound();
  const challenges = problems.map(
    ({
      schema,
      title,
      level,
      topic,
      fn,
      params,
      description,
      detail,
      hint,
      constraints,
      examples,
    }) => ({
      native: nativeView(fn) as Challenge["native"],
      schema,
      title,
      level,
      topic,
      fn,
      params,
      description,
      detail,
      hint,
      constraints,
      examples: examples as Challenge["examples"],
    }),
  );
  return (
    <CodingRoom
      key={session.user.id}
      userId={session.user.id}
      challenges={challenges}
    />
  );
}
