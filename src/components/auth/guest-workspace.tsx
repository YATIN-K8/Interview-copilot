"use client";

import { createClient } from "@/lib/supabase/client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export async function openGuestWorkspace() {
  const auth = createClient().auth;
  if ((await auth.getUser()).data.user) return;
  const local = ["127.0.0.1", "localhost"].includes(
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname,
  );
  const response = local
    ? await auth.signUp({
        email: `guest-${crypto.randomUUID()}@workspace.invalid`,
        password: crypto.randomUUID(),
      })
    : await auth.signInAnonymously();
  if (response.error || !response.data.session)
    throw new Error(
      response.error?.message || "Could not open a guest workspace.",
    );
}

let pending: Promise<void> | undefined;

export function GuestWorkspace() {
  const router = useRouter();
  const [error, setError] = useState("");
  useEffect(() => {
    pending ??= openGuestWorkspace().finally(() => { pending = undefined; });
    pending.then(() => router.refresh()).catch(reason => setError(reason.message));
  }, [router]);
  return <main className="p-8" role="status">{error || "Opening workspace…"}</main>;
}

