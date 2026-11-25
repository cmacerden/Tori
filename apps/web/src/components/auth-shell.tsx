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
export function AuthShell({ title, notice, children, introduction, variant = "login" }: { title: string; notice?: string; children: React.ReactNode; introduction?: React.ReactNode; variant?: "login" | "register" }) {
  const message = notice && Object.hasOwn(notices, notice) ? notices[notice] : undefined;
  if (introduction) return <main className={`auth-page auth-${variant}`}><aside className="auth-intro"><Link href="/" className="brand"><Image src="/auth/tori-face.png" alt="" width={42} height={31} />tori</Link><div className="auth-introduction"><h2>{introduction}</h2><p>A thoughtful space for teachers and students<br className="auth-desktop-break" /> to focus on what matters.</p></div><div className="auth-intro-note"><Image className="auth-owl" src="/auth/tori.png" alt="Tori the owl" width={160} height={181} /><span className="auth-pointer"><Image src="/auth/bubble-pointer.svg" alt="" width={13} height={12} /></span><div className="auth-bubble"><p>A little more peace of mind</p><p>Simple tools for a more focused exam day.</p></div></div></aside><section className="auth-content"><div className="auth-form"><h1>{title}</h1>{message && <p role="status" className={"message" + (["failed", "invalid"].includes(notice ?? "") ? " error" : "")}>{message}</p>}{children}</div></section></main>;
  return <main className="auth-shell"><Link href="/" className="brand"><Image src="/tori-face.svg" alt="Tori owl" width={40} height={29} style={{ width: 40, height: "auto" }} />Tori</Link><h1 style={{ fontSize: "2rem" }}>{title}</h1>{message && <p role="status" className={"message" + (["failed", "invalid"].includes(notice ?? "") ? " error" : "")}>{message}</p>}{children}</main>;
}
