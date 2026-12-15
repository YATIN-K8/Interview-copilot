import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { createHmac } from "crypto";

// Mints a short-lived HS256 token for backend services, identifying the
// signed-in NextAuth user. Backends verify it with the same API_TOKEN_SECRET.

const b64url = (input: Buffer | string) =>
  Buffer.from(input).toString("base64url");

export async function GET(request: NextRequest) {
  const secret = process.env.API_TOKEN_SECRET;
  if (!secret || secret.trim().length < 32 || secret.startsWith("change-me")) {
    return NextResponse.json(
      { error: "API_TOKEN_SECRET not configured" },
      { status: 503 },
    );
  }

  const session = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });
  const email = session?.email;
  const uid = (session?.id as string | undefined) ?? undefined;
  if (!email || !uid) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  }

  const now = Math.floor(Date.now() / 1000);
  const ttl = 15 * 60; // 15 minutes
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(
    JSON.stringify({ sub: email, uid, iat: now, exp: now + ttl }),
  );
  const signature = createHmac("sha256", secret)
    .update(`${header}.${payload}`)
    .digest("base64url");

  return NextResponse.json(
    {
      token: `${header}.${payload}.${signature}`,
      expiresAt: (now + ttl) * 1000,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
