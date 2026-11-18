import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { register } from "@/server/auth/actions";
export default async function Register({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  return <AuthShell title="Create your account" notice={notice}><p className="muted">Verify your email before joining a class or starting an exam.</p><form action={register}><label htmlFor="name">Full name</label><input id="name" name="name" autoComplete="name" required maxLength={120} /><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" required maxLength={254} /><label htmlFor="password">Password</label><input id="password" name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /><label htmlFor="role">I am a</label><select id="role" name="role"><option value="student">Student</option><option value="teacher">Teacher</option></select><button className="button">Create account</button></form><p className="muted">Already registered? <Link href="/login">Log in</Link></p></AuthShell>;
}