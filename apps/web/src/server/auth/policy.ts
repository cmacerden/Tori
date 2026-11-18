import { z } from "zod";
export type Actor = { id: string; role: "teacher" | "student"; name: string };
const identitySchema = z.object({ id: z.string(), email_confirmed_at: z.string().min(1) });
const profileSchema = z.object({ id: z.string(), role: z.enum(["teacher", "student"]), display_name: z.string().min(1) });
export function resolveActor(user: unknown, profile: unknown, lookupFailed = false): Actor | null {
  if (lookupFailed) throw new Error("Profile lookup unavailable");
  const identity = identitySchema.safeParse(user);
  const stored = profileSchema.safeParse(profile);
  if (!identity.success || !stored.success || identity.data.id !== stored.data.id) return null;
  return { id: stored.data.id, role: stored.data.role, name: stored.data.display_name };
}
export function safeNext(value: string | null): string {
  if (!value || !/^\/(?!\/)/.test(value) || /[\\\x00-\x20]|%/i.test(value)) return "/dashboard";
  return value;
}