import { redirect } from "next/navigation";

export default function InterviewSlugRedirect({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const query = searchParams
    ? "?" + new URLSearchParams(searchParams as Record<string, string>).toString()
    : "";
  redirect(`/i/${params.slug}${query}`);
}
