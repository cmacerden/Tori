import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { authClient, hasDatabaseConfig } from "@/server/supabase";
import { setupProfile } from "@/server/auth/actions";
import { roleSchema } from "@tori/contracts";
export default async function Setup({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if (!hasDatabaseConfig()) redirect("/login?notice=setup");
  const db = await authClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user?.email_confirmed_at) redirect("/login?notice=verify");
  const { data: profile, error: profileError } = await db.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (profileError) throw new Error("Profile lookup unavailable");
  if (profile) redirect("/dashboard");
  const { notice } = await searchParams;
  const requested = roleSchema.safeParse(user.user_metadata.requested_role);
  const name = typeof user.user_metadata.display_name === "string" ? user.user_metadata.display_name.slice(0, 120) : "";
  return <AuthShell title="Make yourself at home" notice={notice}><p>Confirm your account role. You can’t change it after setup.</p><form action={setupProfile}><label htmlFor="name">Full name</label><input id="name" name="name" defaultValue={name} required maxLength={120} /><label htmlFor="role">I am a</label><select id="role" name="role" defaultValue={requested.success ? requested.data : "student"}><option value="student">Student</option><option value="teacher">Teacher</option></select><button className="button">Continue to my classroom</button></form></AuthShell>;
}
export const dynamic = "force-dynamic";
