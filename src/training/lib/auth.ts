import { getAuthUser } from "@/lib/auth";

export async function auth() {
  const user = await getAuthUser();
  if (!user) return null;
  return { user: { id: user.id, email: user.email,
    name: user.user_metadata?.full_name || user.user_metadata?.name,
    image: user.user_metadata?.avatar_url } };
}
