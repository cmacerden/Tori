import { afterEach, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  getUser: vi.fn(), rpc: vi.fn(),
}));
vi.mock("../../apps/web/src/server/supabase", () => ({
  appOrigin: () => "http://127.0.0.1:3000",
  authClient: async () => ({ auth: { getUser: auth.getUser }, rpc: auth.rpc }),
}));
import { POST } from "../../apps/web/src/app/api/monitoring/pairing/route";

const extensionId = "micnaegjnmkjgfgfamcnbhiakoibppba";
const request = (origin = "http://127.0.0.1:3000") => new Request(`${origin}/api/monitoring/pairing`, {
  method: "POST", headers: { origin, "content-type": "application/json" },
  body: JSON.stringify({
    classId: "a0410000-0000-4000-8000-000000000011",
    activityId: "a0410000-0000-4000-8000-000000000021",
  }),
});
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

it("identifies missing extension configuration without exposing credentials", async () => {
  vi.stubEnv("TORI_EXTENSION_ID", "");
  const response = await POST(request());
  expect(response.status).toBe(403);
  expect((await response.json()).error).toContain("Configure TORI_EXTENSION_ID");
  expect(auth.getUser).not.toHaveBeenCalled();
});

it("rejects a foreign origin before checking identity", async () => {
  vi.stubEnv("TORI_EXTENSION_ID", extensionId);
  const response = await POST(request("https://foreign.example"));
  expect(response.status).toBe(403);
  expect((await response.json()).error).toContain("origin rejected");
  expect(auth.getUser).not.toHaveBeenCalled();
});

it("distinguishes verified-login failure from database denial", async () => {
  vi.stubEnv("TORI_EXTENSION_ID", extensionId);
  auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
  expect((await (await POST(request())).json()).error).toContain("verified student login");
  expect(auth.rpc).not.toHaveBeenCalled();
  auth.getUser.mockResolvedValue({ data: { user: { email_confirmed_at: "2026-11-25" } }, error: null });
  auth.rpc.mockResolvedValue({ data: null, error: { message: "SECRET_DATABASE_DETAIL" } });
  const response = await POST(request());
  expect(response.status).toBe(403);
  const body = await response.json();
  expect(body.error).toContain("denied by the database");
  expect(JSON.stringify(body)).not.toContain("SECRET_DATABASE_DETAIL");
  expect(response.headers.get("cache-control")).toBe("no-store");
});
