import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { login } from "@/server/auth/actions";
import { ExtensionAccount } from "@/features/attempts/extension-account";
export default async function Login({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  return <AuthShell title="Welcome back" notice={notice}><ExtensionAccount /><form action={login}><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" required maxLength={254} /><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required maxLength={128} /><button className="button">Log in</button></form><p><Link href="/forgot-password">Forgot password?</Link></p><p className="muted">New here? <Link href="/register">Create an account</Link></p></AuthShell>;
}
