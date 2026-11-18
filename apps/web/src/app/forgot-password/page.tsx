import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { requestReset } from "@/server/auth/actions";
export default async function Forgot({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  return <AuthShell title="Reset your password" notice={notice}><p>We’ll send a link to your account email.</p><form action={requestReset}><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" required /><button className="button">Send reset link</button></form><p><Link href="/login">Back to log in</Link></p></AuthShell>;
}