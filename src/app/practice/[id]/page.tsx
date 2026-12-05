import FocusedPrepPage from "@/app/(dashboard)/interviews/[id]/prep/page";
import { getAuthUser } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function PracticeAliasPage() {
  const user = await getAuthUser();

  if (!user) {
    redirect("/login");
  }

  return <FocusedPrepPage />;
}
