import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
// Unit tests execute server code outside Next; only the environment marker is replaced.
// Production builds still enforce the real server-only import boundary.
export default defineConfig({ resolve: { alias: { "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)) } }, test: { include: ["tests/unit/**/*.test.{ts,mjs}"], environment: "node" } });
