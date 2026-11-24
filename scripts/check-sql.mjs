import { readdir, readFile } from "node:fs/promises";
import { parse } from "pgsql-parser";
for (const folder of ["supabase/migrations", "supabase/tests/database", "tests/db"]) {
  for (const file of (await readdir(folder)).filter(file => file.endsWith(".sql")).sort()) {
    await parse(await readFile(folder + "/" + file, "utf8"));
    console.log("PostgreSQL statement syntax: " + folder + "/" + file);
  }
}
console.log("Statement parsing does not validate PL/pgSQL bodies, permissions or live behavior. Run local Supabase checks.");
