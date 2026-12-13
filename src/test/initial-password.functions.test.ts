import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ identity: vi.fn(), verify: vi.fn(), pending: vi.fn(), password: vi.fn(), unblock: vi.fn(), update: vi.fn(), filter: vi.fn(), handler: undefined as undefined | ((input: any) => Promise<any>) }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { signInWithPassword: mocks.verify, updateUser: mocks.password } }) }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, inputValidator: () => builder, handler: (handler: typeof mocks.handler) => { mocks.handler = handler; return handler; } };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({ update: (data: unknown) => {
  mocks.update(data);
  return { eq: (column: string, id: string) => { mocks.filter(column, id); return { is: () => ({ select: () => ({ maybeSingle: mocks.unblock }) }) }; } };
} }) } }));
import "@/lib/initial-password.functions";

function run(password = "test-personal-password") {
  if (!mocks.handler) throw new Error("Missing handler");
  return mocks.handler({ data: { password, currentPassword: "test-current-password", confirmation: password }, context: { userId: "new-user", supabase: { auth: { getUser: mocks.identity, updateUser: mocks.password }, rpc: mocks.pending } } });
}
describe("Required first password change", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("INITIAL_USER_PASSWORD", "test-initial-password");
    vi.stubEnv("SUPABASE_URL", "https://auth.example.test");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-publishable-key");
    mocks.identity.mockResolvedValue({ data: { user: { id: "new-user", email: "new@example.test" } }, error: null });
    mocks.verify.mockResolvedValue({ data: { user: { id: "new-user" } }, error: null });
    mocks.pending.mockResolvedValue({ data: true, error: null });
    mocks.password.mockResolvedValue({ error: null });
    mocks.unblock.mockResolvedValue({ data: { user_id: "new-user" }, error: null });
  });
  it("verifies the current password before unlocking only the caller", async () => {
    expect(await run()).toEqual({ changed: true });
    expect(mocks.password).toHaveBeenCalledWith({ password: "test-personal-password", current_password: "test-current-password" });
    expect(mocks.filter).toHaveBeenCalledWith("user_id", "new-user");
    const changed = mocks.password.mock.invocationCallOrder[0];
    const unlocked = mocks.update.mock.invocationCallOrder[0];
    if (changed === undefined || unlocked === undefined) throw new Error("Missing password change or access update");
    expect(changed).toBeLessThan(unlocked);
  });
  it("does not unlock access when the current password is wrong", async () => {
    mocks.verify.mockResolvedValue({ data: { user: null }, error: { message: "invalid password" } });
    await expect(run()).rejects.toThrow("Verifique");
    expect(mocks.unblock).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("does not change existing accounts without a first-change requirement", async () => {
    mocks.pending.mockResolvedValue({ data: false, error: null });
    await expect(run()).rejects.toThrow("não tem");
    expect(mocks.password).not.toHaveBeenCalled();
  });
  it("does not accept the shared initial password as the personal password", async () => {
    await expect(run("test-initial-password")).rejects.toThrow("diferente");
    expect(mocks.password).not.toHaveBeenCalled();
  });
  it("requires a revalidated caller identity", async () => {
    mocks.identity.mockResolvedValue({ data: { user: { id: "someone-else" } }, error: null });
    await expect(run()).rejects.toThrow("sessão");
    expect(mocks.password).not.toHaveBeenCalled();
  });
});