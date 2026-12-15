import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router, protectedProcedure, filterAccessibleProjectIds } from "../trpc";
import { supabaseAdmin } from "@/lib/supabase/admin";

const periodEnum = z.enum([
  "current",
  "last7",
  "last30",
  "last90",
  "thisMonth",
]);

type Period = z.infer<typeof periodEnum>;

const filterInput = z.object({
  organizationId: z.string().optional(),
  period: periodEnum.optional(),
  projectId: z.string().optional(),
  tzOffset: z.number().int().min(-840).max(840).optional(),
});

async function resolveOrgId(userId: string, orgId?: string) {
  let query = supabaseAdmin.from("organization_members").select("workspaceId").eq("userId", userId);
  if (orgId) query = query.eq("workspaceId", orgId);
  const { data, error } = await query.limit(1).maybeSingle();
  if (error) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  if (orgId && !data) throw new TRPCError({ code: "FORBIDDEN" });
  return data?.workspaceId ?? undefined;
}

function resolveCalendarPeriod(period: Period | undefined): { start: Date; end: Date } {
  const now = new Date();
  switch (period) {
    case "last7": {
      const s = new Date(now);
      s.setDate(s.getDate() - 7);
      return { start: s, end: now };
    }
    case "last30": {
      const s = new Date(now);
      s.setDate(s.getDate() - 30);
      return { start: s, end: now };
    }
    case "last90": {
      const s = new Date(now);
      s.setDate(s.getDate() - 90);
      return { start: s, end: now };
    }
    case "thisMonth":
    default: {
      return {
        start: new Date(now.getFullYear(), now.getMonth(), 1),
        end: now,
      };
    }
  }
}

async function getProjectIds(userId: string, orgId: string, projectId?: string) {
  let query = supabaseAdmin.from("projects").select("id").eq("organizationId", orgId);
  if (projectId) query = query.eq("id", projectId);
  const { data, error } = await query;
  if (error) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const ids = await filterAccessibleProjectIds(supabaseAdmin, (data ?? []).map(p => p.id), userId);
  if (projectId && !ids.length) throw new TRPCError({ code: "FORBIDDEN" });
  return ids;
}

export const usageRouter = router({
  summary: protectedProcedure
    .input(filterInput)
    .query(async ({ ctx, input }) => {
      const userId = ctx.user.id;
      const orgId = await resolveOrgId(userId, input.organizationId);

      const range = resolveCalendarPeriod(input.period);

      const { data, error } = await supabaseAdmin.rpc("workspace_usage", {
        actor: userId, target_org: orgId ?? null, target_project: input.projectId ?? null,
        period_start: range.start.toISOString(), period_end: range.end.toISOString(),
        offset_minutes: input.tzOffset ?? 0,
      });
      if (error) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      if (!data) throw new TRPCError({ code: "FORBIDDEN" });
      const usage = data as {
        templates: { used: number }; sessionTime: { usedSeconds: number }; seats: { used: number };
        daily: { date: string; aiTokens: number; sessionMinutes: number; templates: number }[];
      };
      return { ...usage, periodStart: range.start.toISOString(), periodEnd: range.end.toISOString() };
    }),

  tokenTransactions: protectedProcedure
    .input(filterInput)
    .query(async () => {
      return [];
    }),

  sessionTransactions: protectedProcedure
    .input(filterInput)
    .query(async ({ ctx, input }) => {
      const userId = ctx.user.id;
      const orgId = await resolveOrgId(userId, input.organizationId);
      if (!orgId) return [];

      const range = resolveCalendarPeriod(input.period);

      const pIds = await getProjectIds(userId, orgId, input.projectId);
      if (pIds.length === 0) return [];

      const { data: sessions, error } = await supabaseAdmin
        .from("sessions")
        .select("id, interview:interviews!inner(title,projectId), participantName, participantEmail, totalDurationSeconds, status, createdAt")
        .in("interview.projectId", pIds)
        .gte("createdAt", range.start.toISOString())
        .lte("createdAt", range.end.toISOString())
        .order("createdAt", { ascending: false })
        .limit(200);

      if (error) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      return (sessions ?? []).map((s) => ({
        id: s.id as string,
        interviewTitle: (s.interview as unknown as { title: string }).title ?? "Unknown",
        participant: (s.participantName as string) || (s.participantEmail as string) || "Anonymous",
        durationSeconds: (s.totalDurationSeconds as number) ?? 0,
        status: s.status as string,
        createdAt: s.createdAt as string,
      }));
    }),

  templateTransactions: protectedProcedure
    .input(filterInput)
    .query(async ({ ctx, input }) => {
      const userId = ctx.user.id;
      const orgId = await resolveOrgId(userId, input.organizationId);
      if (!orgId) return [];

      const range = resolveCalendarPeriod(input.period);

      const pIds = await getProjectIds(userId, orgId, input.projectId);
      if (pIds.length === 0) return [];

      const { data: interviews, error } = await supabaseAdmin
        .from("interviews")
        .select("id, title, project:projects(name), sessions(count), chatEnabled, voiceEnabled, videoEnabled, createdAt")
        .in("projectId", pIds)
        .gte("createdAt", range.start.toISOString())
        .lte("createdAt", range.end.toISOString())
        .order("createdAt", { ascending: false })
        .limit(200);

      if (error) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      return (interviews ?? []).map((iv) => {
        const channels: string[] = [];
        if (iv.chatEnabled) channels.push("Chat");
        if (iv.voiceEnabled) channels.push("Voice");
        if (iv.videoEnabled) channels.push("Video");
        return {
          id: iv.id as string,
          title: iv.title as string,
          projectName: (iv.project as unknown as { name: string } | null)?.name ?? "Unknown",
          channels: channels.length > 0 ? channels : ["Chat"],
          sessionCount: iv.sessions?.[0]?.count ?? 0,
          createdAt: iv.createdAt as string,
        };
      });
    }),
});
