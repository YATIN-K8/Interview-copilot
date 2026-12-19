import { getAuthUser } from "@/lib/auth";
import { managed, readinessResponse } from "@/lib/compute";
import { reserveUsage } from "@/lib/usage-admission";

export const maxDuration = 150;
export async function POST(req: Request) {
  const s = new URL(req.url).searchParams.get("service");
  if ((s !== "judge" && s !== "meet") || !managed(s))
    return new Response(null, { status: 204 });
  if (req.headers.get("origin") !== "https://intcopilot.vercel.app")
    return new Response(null, { status: 403 });
  const user = await getAuthUser();
  if (
    !user?.id ||
    (s === "meet" &&
      (!user.email ||
        user.email.toLowerCase() !==
          process.env.MEET_PILOT_OWNER_EMAIL?.trim().toLowerCase()))
  )
    return new Response(null, { status: 403 });
  if (await reserveUsage("warm:" + s + ":" + user.id, "api", 5))
    return new Response(null, { status: 429 });
  return readinessResponse(s);
}
