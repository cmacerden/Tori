import { NextRequest, NextResponse } from "next/server";
import { authClient, appOrigin } from "@/server/supabase";
import { safeNext } from "@/server/auth/policy";
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (code) {
    const db = await authClient();
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(safeNext(request.nextUrl.searchParams.get("next")), appOrigin()));
  }
  return NextResponse.redirect(new URL("/login?notice=failed", appOrigin()));
}