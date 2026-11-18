import "server-only";
import { redirect } from "next/navigation";
import { authClient, hasDatabaseConfig } from "../supabase";
import { resolveActor } from "./policy";
export async function requireActor(role?: "teacher" | "student") {
  if (!hasDatabaseConfig()) redirect("/login?notice=setup");
  const db = await authClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user || !user.email_confirmed_at) redirect("/login?notice=verify");
  const { data: profile } = await db.from("profiles").select("id,role,display_name").eq("id", user.id).maybeSingle();
  const actor = resolveActor(user, profile);
  if (!actor) redirect("/setup");
  if (role && actor.role !== role) redirect("/dashboard");
  return { actor, db };
}