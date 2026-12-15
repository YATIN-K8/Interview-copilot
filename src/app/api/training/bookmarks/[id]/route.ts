import { NextResponse } from "next/server";
import { auth } from "@/training/lib/auth";
import { prisma } from "@/training/lib/db";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const bookmark = await prisma.bookmark.findUnique({ where: { id } });

  if (!bookmark) {
    return NextResponse.json({ error: "Bookmark not found" }, { status: 404 });
  }
  if (bookmark.userId !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.bookmark.delete({ where: { id } });

  return new NextResponse(null, { status: 204 });
}
