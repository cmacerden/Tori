"use client";

import { useEffect } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { safeNext } from "@/server/auth/policy";

export default function AuthCallback() {
  useEffect(() => {
    async function complete() {
      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");
      const fragment = new URLSearchParams(url.hash.slice(1));
      const accessToken = fragment.get("access_token");
      const refreshToken = fragment.get("refresh_token");
      const destination = safeNext(url.searchParams.get("next"));
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (!supabaseUrl || !key) return window.location.replace("/login?notice=setup");
      const db = createBrowserClient(supabaseUrl, key, { auth: { detectSessionInUrl: false } });
      if (accessToken && refreshToken && fragment.get("type") === "recovery") {
        window.history.replaceState(null, "", url.pathname);
        const { error } = await db.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        return window.location.replace(error ? "/login?notice=failed" : "/reset-password");
      }
      if (code) {
        window.history.replaceState(null, "", url.pathname);
        const { error } = await db.auth.exchangeCodeForSession(code);
        return window.location.replace(error ? "/login?notice=failed" : destination);
      }
      window.location.replace("/login?notice=failed");
    }
    void complete();
  }, []);
  return <main><p role="status">Finishing sign in…</p></main>;
}
