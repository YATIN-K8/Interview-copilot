import { getAuthUser } from "@/lib/auth";
import {
  verifiedOwner,
  readConnection,
  saveConnection,
} from "@/lib/ai/personal";
import { personalProvider } from "@/lib/ai/personal-provider";
import { personalSchema, gateways, endpoint } from "@/lib/ai/personal-security";
import { reserveUsage } from "@/lib/usage-admission";

export const dynamic = "force-dynamic";
function reply(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
async function read(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) return null;
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 4096) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    return null;
  }
}
async function handle(req: Request) {
  try {
    const user = await getAuthUser();
    if (!user) return reply({ error: "Sign in to manage connections." }, 401);
    if (!process.env.AI_CONNECTION_KEY)
      return reply(
        { error: "Personal AI is not configured on this server." },
        503,
      );
    if (!(await verifiedOwner(user)))
      return reply(
        { error: "Sign in with a verified account to connect a provider." },
        403,
      );
    if (req.method !== "GET") {
      const origin = new URL(process.env.NEXTAUTH_URL || req.url).origin;
      if (
        req.headers.get("origin") !== origin ||
        req.headers.get("x-antifirm-settings") !== "1" ||
        (origin.startsWith("http:") &&
          !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
      )
        return reply({ error: "Invalid request origin." }, 403);
      if (await reserveUsage("ai-settings:" + user.id, "api"))
        return reply({ error: "Try again in a minute." }, 429);
      if (req.method === "DELETE") {
        await saveConnection(user.id, null);
        return reply({ disconnected: true });
      }
      if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
        return reply({ error: "JSON required." }, 415);
      const parsed = personalSchema.safeParse(await read(req));
      if (!parsed.success)
        return reply({ error: "Check the model, key and provider." }, 400);
      const c = parsed.data;
      try {
        endpoint(c);
      } catch {
        return reply({ error: "Gateway not approved." }, 400);
      }
      if (await reserveUsage(user.id, "connectionTests"))
        return reply(
          { error: "Too many connection tests. Try again shortly." },
          429,
        );
      try {
        await personalProvider(c).generateResponse({
          messages: [{ role: "user", content: "Reply with OK." }],
          maxTokens: 128,
          temperature: 0.1,
        });
      } catch {
        return reply(
          {
            error:
              "Connection failed. Check the key, model and provider access. Your previous settings are unchanged.",
          },
          422,
        );
      }
      await saveConnection(user.id, c);
    }
    const current = await readConnection(user);
    return reply({
      gateways: gateways(),
      connection: current
        ? {
            provider: current.provider,
            model: current.model,
            gateway: current.gateway,
            live: current.live,
            speech: current.speech,
          }
        : null,
    });
  } catch {
    return reply({ error: "AI connection settings unavailable." }, 503);
  }
}
export { handle as GET, handle as PUT, handle as DELETE };
