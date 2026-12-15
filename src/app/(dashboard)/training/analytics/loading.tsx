import { AnalyticsSkeleton } from "@/training/components/analytics/AnalyticsSkeleton";
import { DashboardTopbar } from "@/training/components/DashboardTopbar";

export default function AnalyticsLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <DashboardTopbar searchPlaceholder="" />
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8 md:px-8">
        <AnalyticsSkeleton />
      </main>
    </div>
  );
}
