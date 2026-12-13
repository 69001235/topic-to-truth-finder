import { describe, expect, it } from "vitest";
import { initialPasswordChangeSchema } from "@/lib/initial-password";

describe("Initial password change validation", () => {
  const input = { currentPassword: "test-initial-password", password: "test-personal-password", confirmation: "test-personal-password" };
  it("requires a different password from the current password", () => {
    expect(initialPasswordChangeSchema.safeParse({ ...input, password: input.currentPassword, confirmation: input.currentPassword }).success).toBe(false);
  });
  it("requires confirmation to match", () => {
    expect(initialPasswordChangeSchema.safeParse({ ...input, confirmation: "another-personal-password" }).success).toBe(false);
  });
  it("accepts a confirmed personal password", () => {
    expect(initialPasswordChangeSchema.parse(input)).toEqual(input);
  });
});