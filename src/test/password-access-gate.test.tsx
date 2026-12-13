import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ path: "/", result: { data: { passwordChangeRequired: true }, isPending: false, error: null }, redirected: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => mocks.result, queryOptions: (input: unknown) => input }));
vi.mock("@tanstack/react-router", () => ({ useLocation: () => mocks.path, Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>, Navigate: (props: { to: string }) => { mocks.redirected(props.to); return null; } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { PasswordAccessGate } from "@/components/password-access-gate";

describe("Pending-password application gate", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.result.data.passwordChangeRequired = true; });
  it.each(["/", "/gerir", "/construir", "/utilizadores"])("blocks direct access to %s until the password is changed", (path) => {
    mocks.path = path;
    render(<PasswordAccessGate><p data-testid="private-content">content</p></PasswordAccessGate>);
    expect(mocks.redirected).toHaveBeenCalledWith("/alterar-password");
    expect(screen.queryByTestId("private-content")).not.toBeInTheDocument();
  });
  it("allows an existing account without a pending password change", () => {
    mocks.path = "/";
    mocks.result.data.passwordChangeRequired = false;
    render(<PasswordAccessGate><p data-testid="private-content">content</p></PasswordAccessGate>);
    expect(screen.getByTestId("private-content")).toBeInTheDocument();
    expect(mocks.redirected).not.toHaveBeenCalled();
  });
});