import { redirect } from "next/navigation";
import { getAuthUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function RootPage() {
  const user = await getAuthUser();
  redirect(user ? "/dashboard" : "/login");
}
