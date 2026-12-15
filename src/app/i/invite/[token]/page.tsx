import { redirect } from "next/navigation";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  redirect(`/i/invite/${encodeURIComponent((await params).token)}/session`);
}
