import { describe, it, expect } from "vitest";
import { isLocalDatabaseUrl } from "../../scripts/local-database.mjs";
describe("database reset boundary", () => {
  it.each(["postgresql://postgres:password@db.example.com:54322/postgres", "postgres://postgres:password@127.0.0.1.evil.test:54322/postgres", "https://127.0.0.1:54322", "postgresql://localhost:5432/postgres", "not a url", ""])("refuses nonlocal or non-Supabase targets: %s", (url) => {
    expect(isLocalDatabaseUrl(url)).toBe(false);
  });
  it.each(["postgresql://postgres:local@127.0.0.1:54322/postgres", "postgresql://postgres:local@localhost:54322/postgres", "postgresql://postgres:local@[::1]:54322/postgres"])("accepts explicit local Supabase targets: %s", (url) => {
    expect(isLocalDatabaseUrl(url)).toBe(true);
  });
});
