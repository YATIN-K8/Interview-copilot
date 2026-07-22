"use client";

/**
 * Human Interview Layout
 * Wraps all /human-interview/* routes with the MeetingProvider context.
 * The DashboardShell (sidebar) is already provided by the parent (dashboard) layout.
 */

import { MeetingProvider } from "@/components/human-interview/MeetingProvider";

export default function HumanInterviewLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <MeetingProvider>{children}</MeetingProvider>;
}
