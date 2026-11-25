import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { login } from "@/server/auth/actions";
export default async function Login({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  return <AuthShell title="Welcome back" introduction={<>Welcome back<br />to your classroom.</>} notice={notice}>
    <p className="auth-description">Log in to continue to your classroom.</p>
    <form action={login} className="auth-fields">
      <div><label htmlFor="email">Email</label><input id="email" name="email" type="email" placeholder="you@example.com" autoComplete="email" required maxLength={254} /></div>
      <div><label htmlFor="password">Password</label><input id="password" name="password" type="password" placeholder="Enter your password" autoComplete="current-password" required maxLength={128} /></div>
      <p className="auth-forgot"><Link href="/forgot-password">Forgot password?</Link></p>
      <button className="button">Log in</button>
    </form>
    <p className="auth-switch">New to Tori? <Link href="/register">Create an account</Link></p>
  </AuthShell>;
}
