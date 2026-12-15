import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

const PUBLIC_PREFIXES = [
  "/login",
  "/register",
  "/signup",
  "/api/auth",
  "/api/health",
  "/api/locale",
  "/api/interviewer",
  "/api/v1",
  "/api/trpc",
  "/api/voice",
  "/api/session",
  "/auth",
  "/i/",
  "/interview",
  "/human-interview/join",
  "/meet/",
  "/docs",
  "/privacy",
  "/terms",
  "/opengraph-image",
  "/robots.txt",
  "/sitemap.xml",
  "/_next",
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const legacyLaunch = pathname.match(/^\/interviews\/([^/]+)\/prep\/?$/);
  if (legacyLaunch) {
    return NextResponse.redirect(
      new URL(`/interviews/${legacyLaunch[1]}/edit?launch=ai`, request.url),
    );
  }

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  const isAuthPage =
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/signup");

  const isPublic =
    PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    pathname.includes(".");

  if (isPublic) {
    if (token && isAuthPage) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return NextResponse.next();
  }

  if (!token) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
