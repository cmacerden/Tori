"use client";
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="auth-shell"><h1 style={{ fontSize: "2rem" }}>We couldn’t load your classroom.</h1><p role="alert">The service is temporarily unavailable. Please try again.</p><button className="button" onClick={reset}>Try again</button></main>;
}