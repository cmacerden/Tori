import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { register } from "@/server/auth/actions";
export default async function Register({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  return <AuthShell title="Create your account" introduction={<>A calmer way to<br />begin.</>} notice={notice} variant="register">
    <p className="auth-description">Join your classroom on Tori.</p>
    <form action={register} className="auth-fields">
      <div><label htmlFor="name">Full name</label><input id="name" name="name" placeholder="Your full name" autoComplete="name" required maxLength={120} /></div>
      <div><label htmlFor="email">Email</label><input id="email" name="email" type="email" placeholder="you@example.com" autoComplete="email" required maxLength={254} /></div>
      <div><label htmlFor="password">Password</label><input id="password" name="password" type="password" placeholder="At least 12 characters" minLength={12} maxLength={128} autoComplete="new-password" required aria-describedby="password-hint" /><span id="password-hint" className="auth-sr-only">At least 12 characters.</span></div>
      <div><label htmlFor="role">I am a</label><select id="role" name="role"><option value="student">Student</option><option value="teacher">Teacher</option></select></div>
      <p className="auth-verification">Please verify your email before joining a class.</p>
      <button className="button">Create account</button>
    </form>
    <p className="auth-switch">Already have an account? <Link href="/login">Log in</Link></p>
  </AuthShell>;
}
