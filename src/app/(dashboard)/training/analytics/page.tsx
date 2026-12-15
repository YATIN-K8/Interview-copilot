import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/training/lib/auth";
import { getAnalyticsData } from "@/training/lib/analytics";
import { AnalyticsClient } from "@/training/components/analytics/AnalyticsClient";
import { AnalyticsKPIs } from "@/training/components/analytics/AnalyticsKPIs";
import { AnalyticsSkeleton } from "@/training/components/analytics/AnalyticsSkeleton";
import { AnalyticsRange } from "@/training/types/analytics";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const { range } = await searchParams;
  const validatedRange = (range as AnalyticsRange) || "10s";

  return (
    <div className="flex flex-col bg-background text-foreground">
      
      <main className="mx-auto w-full max-w-7xl flex-1 py-6">
        <Suspense fallback={<AnalyticsSkeleton />}>
          <AnalyticsDataFetcher userId={session.user.id} range={validatedRange} />
        </Suspense>
      </main>
    </div>
  );
}

async function AnalyticsDataFetcher({
  userId,
  range,
}: {
  userId: string;
  range: AnalyticsRange;
}) {
  const data = await getAnalyticsData(userId, range);

  return (
    <AnalyticsClient data={data}>
      <AnalyticsKPIs data={data} />
    </AnalyticsClient>
  );
}
