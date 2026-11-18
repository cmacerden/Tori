import { AuthShell } from "@/components/auth-shell";
import { resetPassword } from "@/server/auth/actions";
import { authClient, hasDatabaseConfig } from "@/server/supabase";
import { redirect } from "next/navigation";
export default async function Reset({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if (!hasDatabaseConfig()) redirect("/login?notice=setup");
  const db = await authClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user?.email_confirmed_at) redirect("/login");
  const { notice } = await searchParams;
  return <AuthShell title="Choose a new password" notice={notice}><form action={resetPassword}><label htmlFor="password">New password</label><input id="password" name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /><button className="button">Update password</button></form></AuthShell>;
}
export const dynamic = "force-dynamic";
