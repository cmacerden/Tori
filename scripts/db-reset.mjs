import { spawnSync } from "node:child_process";
import { isLocalDatabaseUrl } from "./local-database.mjs";

// This command never forwards CLI arguments or a remote target to Supabase.
const target = process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:54322/postgres";
if (process.argv.length > 2 || !isLocalDatabaseUrl(target)) {
  console.error("Refusing reset: only the local Supabase database on port 54322 is allowed.");
  process.exit(1);
}
const binary = process.execPath;
const result = spawnSync(binary, ["node_modules/supabase/dist/supabase.js", "db", "reset", "--local"], { stdio: "inherit", shell: false });
if (result.error) console.error("Could not start local Supabase CLI. Run npm ci first.");
process.exit(result.status ?? 1);
