import { build } from "esbuild";
import { readFile, mkdir, copyFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url);
const extension = new URL("apps/extension/", root);
const manifest = JSON.parse(await readFile(new URL("manifest.json", extension), "utf8"));
const defaultOrigin = "http://127.0.0.1:3000";
const origin = process.env.TORI_EXTENSION_ORIGIN ?? defaultOrigin;
const parsedOrigin = new URL(origin);
assert.equal(parsedOrigin.origin, origin, "TORI_EXTENSION_ORIGIN must be a bare http(s) origin.");
assert(["http:", "https:"].includes(parsedOrigin.protocol), "TORI_EXTENSION_ORIGIN must use http or https.");
const id = [...createHash("sha256").update(Buffer.from(manifest.key, "base64")).digest("hex").slice(0, 32)]
  .map(value => String.fromCharCode(97 + parseInt(value, 16))).join("");
assert.equal(id, "micnaegjnmkjgfgfamcnbhiakoibppba", "The supported unpacked ID must stay stable.");
assert.deepEqual(manifest.permissions, ["storage", "notifications"]);
assert.deepEqual(manifest.host_permissions, [`${defaultOrigin}/*`]);
assert.deepEqual(manifest.content_scripts[0].matches, manifest.host_permissions);
manifest.host_permissions = [`${origin}/*`];
manifest.content_scripts[0].matches = manifest.host_permissions;
assert.equal(manifest.content_scripts[0].all_frames, false);
assert.equal(manifest.version, JSON.parse(await readFile(new URL("package.json", extension), "utf8")).version);
assert.equal(manifest.externally_connectable, undefined);
assert.deepEqual(manifest.action.default_icon, manifest.icons);
for (const size of [16, 32, 48, 128]) {
  const file = manifest.icons?.[size];
  assert.equal(file, `icons/icon-${size}.png`);
  const png = await readFile(new URL(file, extension));
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", "Chrome icons must be PNG files.");
  assert.equal(png.readUInt32BE(16), size, "Icon width must match the manifest.");
  assert.equal(png.readUInt32BE(20), size, "Icon height must match the manifest.");
}
const result = await build({
  absWorkingDir: fileURLToPath(root),
  entryPoints: {
    background: "apps/extension/src/background/index.ts",
    content: "apps/extension/src/content/index.ts",
    popup: "apps/extension/src/popup/index.ts",
  },
  bundle: true, platform: "browser", format: "iife", target: "chrome120", minify: true,
  define: { __TORI_ORIGIN__: JSON.stringify(origin) },
  outdir: "apps/extension/dist", metafile: true, write: false,
});
assert(!Object.keys(result.metafile.inputs).some(path => /apps\/web\/src\/server|supabase-js|supabase\/ssr/.test(path)), "Privileged dependencies must not enter the extension.");
await mkdir(new URL("dist/icons/", extension), { recursive: true });
for (const output of result.outputFiles) await writeFile(output.path, output.contents);
await writeFile(new URL("dist/manifest.json", extension), JSON.stringify(manifest, null, 2) + "\n");
for (const file of ["popup.html", "popup.css"]) {
  await copyFile(new URL(file, extension), new URL("dist/" + file, extension));
}
await copyFile(new URL("apps/web/public/tori-face.svg", root), new URL("dist/tori-face.svg", extension));
for (const file of Object.values(manifest.icons)) {
  await copyFile(new URL(file, extension), new URL("dist/" + file, extension));
}
console.log(`Built apps/extension/dist. Public extension ID: ${id}`);
