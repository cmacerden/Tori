"use server";
import { endSession } from "./session";
import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { loginSchema, passwordSchema, registrationSchema, profileSetupSchema } from "@tori/contracts";
import { authClient, appOrigin, hasDatabaseConfig } from "../supabase";
function configured() { if (!hasDatabaseConfig()) redirect("/login?notice=setup"); }
function fields(form: FormData) { return Object.fromEntries(form); }
export async function register(form: FormData) {
  configured();
  const parsed = registrationSchema.safeParse(fields(form));
  if (!parsed.success) redirect("/register?notice=invalid");
  const { name, email, password, role } = parsed.data;
  const db = await authClient();
  const { error } = await db.auth.signUp({ email, password, options: { data: { display_name: name, requested_role: role }, emailRedirectTo: appOrigin() + "/auth/callback" } });
  if (error) redirect("/register?notice=failed");
  redirect("/login?notice=sent");
}
export async function login(form: FormData) {
  configured();
  const parsed = loginSchema.safeParse(fields(form));
  if (!parsed.success) redirect("/login?notice=invalid");
  const db = await authClient();
  const { error } = await db.auth.signInWithPassword(parsed.data);
  if (error) redirect("/login?notice=failed");
  redirect("/dashboard");
}
export async function logout() {
  const db = await authClient();
  const ended = await endSession(db.auth);
  redirect(ended.error ? "/login?notice=local-logout" : "/login");
}
export async function requestReset(form: FormData) {
  configured();
  const parsed = loginSchema.shape.email.safeParse(form.get("email"));
  if (!parsed.success) redirect("/forgot-password?notice=invalid");
  // A recovery link may be opened in a different browser from the request.
  // Implicit recovery returns tokens in the fragment, avoiding a PKCE verifier
  // tied to the requesting browser. The callback stores the session in cookies.
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false },
  });
  await db.auth.resetPasswordForEmail(parsed.data, { redirectTo: appOrigin() + "/auth/callback?next=/reset-password" });
  redirect("/forgot-password?notice=reset");
}
export async function resetPassword(form: FormData) {
  configured();
  const parsed = passwordSchema.safeParse(form.get("password"));
  if (!parsed.success) redirect("/reset-password?notice=invalid");
  const db = await authClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user?.email_confirmed_at) redirect("/login");
  const { error } = await db.auth.updateUser({ password: parsed.data });
  if (error) redirect("/reset-password?notice=failed");
  const ended = await endSession(db.auth);
  redirect(ended.error ? "/login?notice=local-logout" : "/login?notice=updated");
}
export async function setupProfile(form: FormData) {
  configured();
  const parsed = profileSetupSchema.safeParse(fields(form));
  if (!parsed.success) redirect("/setup?notice=invalid");
  const db = await authClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user?.email_confirmed_at) redirect("/login?notice=verify");
  const { error } = await db.rpc("setup_profile", { selected_role: parsed.data.role, selected_name: parsed.data.name });
  if (error) redirect("/setup?notice=failed");
  redirect("/dashboard");
}
