import Image from "next/image";
import Link from "next/link";
const notices: Record<string, string> = {
  setup: "Local database setup is pending. Follow docs/development.md to connect Supabase.",
  verify: "Verify your email before continuing.",
  sent: "Check your email to verify your account, then return to log in.",
  invalid: "Check your details. Passwords need at least 12 characters.",
  failed: "We couldn’t complete that request. Check your details and try again.",
  reset: "If that account exists, a reset link has been sent.",
  "local-logout": "You are logged out on this device. The service could not confirm token revocation; try again when it reconnects.",
  updated: "Password updated. Log in with your new password.",
};
export function AuthShell({ title, notice, children }: { title: string; notice?: string; children: React.ReactNode }) {
  const message = notice && Object.hasOwn(notices, notice) ? notices[notice] : undefined;
  return <main className="auth-shell"><Link href="/" className="brand"><Image src="/tori-face.svg" alt="Tori owl" width={40} height={29} style={{ width: 40, height: "auto" }} />Tori</Link><h1 style={{ fontSize: "2rem" }}>{title}</h1>{message && <p role="status" className={"message" + (["failed", "invalid"].includes(notice ?? "") ? " error" : "")}>{message}</p>}{children}</main>;
}