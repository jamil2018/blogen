import { afterEach, expect, it, vi } from "vitest";
import { signIn, signUp } from "../../src/actions/auth";
import { GET } from "../../src/app/auth/callback/route";
import { safeNext } from "../../src/lib/auth-redirect";

const db = vi.hoisted(() => ({
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  limit: vi.fn(),
  maybeSingle: vi.fn(),
  auth: {
    admin: { getUserById: vi.fn() },
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    exchangeCodeForSession: vi.fn(),
  },
}));
vi.mock("../../src/lib/supabase/server", () => ({ createClient: () => db }));
vi.mock("../../src/lib/supabase/admin", () => ({ createAdminClient: () => db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it("uses the unique profile's auth email and preserves password whitespace", async () => {
  db.limit.mockResolvedValue({ data: [{ id: "id" }] });
  db.auth.admin.getUserById.mockResolvedValue({ data: { user: { email: "a@example.org" } } });
  db.auth.signInWithPassword.mockResolvedValue({ data: { user: { id: "id" } } });
  db.maybeSingle.mockResolvedValue({ data: { is_admin: true } });
  expect(await signIn({ identifier: " Alice ", password: " test " })).toEqual({ isAdmin: true });
  expect(db.eq).toHaveBeenCalledWith("name", "Alice");
  expect(db.auth.signInWithPassword).toHaveBeenCalledWith({ email: "a@example.org", password: " test " });
});

it("does not guess between duplicate names or disclose missing names", async () => {
  db.limit.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: [{}, {}] });
  const input = { identifier: "Alex", password: "test" };
  const missing = await signIn(input);
  expect(missing).toHaveProperty("error");
  expect(await signIn(input)).toEqual(missing);
  expect(db.auth.signInWithPassword).not.toHaveBeenCalled();
});

it("returns readable email errors without throwing a production server error", async () => {
  db.auth.signInWithPassword.mockResolvedValue({ error: { code: "email_not_confirmed" } });
  expect(await signIn({ identifier: "a@example.org", password: "test" })).toEqual({
    error: "Confirm your email before signing in.",
  });
  expect(db.auth.admin.getUserById).not.toHaveBeenCalled();
});

it("uses the deployed origin for confirmation and OAuth callbacks behind a proxy", async () => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://blogen-eight.vercel.app");
  db.auth.signUp.mockResolvedValue({ data: { user: {} } });
  await signUp({ name: "Alex", email: "a@example.org", password: "test" });
  expect(db.auth.signUp.mock.calls[0][0].options.emailRedirectTo)
    .toBe("https://blogen-eight.vercel.app/auth/callback");
  db.auth.exchangeCodeForSession.mockResolvedValue({ data: { user: { id: "id" } } });
  db.maybeSingle.mockResolvedValue({ data: { is_admin: false } });
  const response = await GET(new Request("http://localhost/auth/callback?code=test&next=/library"));
  expect(response.headers.get("location")).toBe("https://blogen-eight.vercel.app/library");
});

it.each(["//external.test", "/\\external.test", "/\t/external.test", "https://external.test"])(
  "rejects unsafe return paths %s", (path) => expect(safeNext(path)).toBe("/user/dashboard")
);
