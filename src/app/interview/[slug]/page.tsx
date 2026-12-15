import { redirect } from "next/navigation";

export default async function InterviewSlugRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = (await searchParams)
    ? "?" + new URLSearchParams(await searchParams as Record<string, string>).toString()
    : "";
  redirect(`/i/${(await params).slug}${query}`);
}
