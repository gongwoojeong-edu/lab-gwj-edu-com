import { describe, expect, it } from "vitest";
import { buildLoginId, loginIdToAuthEmail } from "./gwj-login-id";

describe("student login IDs", () => {
  it.each(["gwjs001", "gwjs002", "gwjs003", "gwjs004", "gwjs005"])(
    "preserves TimeToTop ID %s",
    (id) => {
      expect(buildLoginId("student", id)).toBe(id);
      expect(loginIdToAuthEmail(buildLoginId("student", id) ?? "")).toBe(`${id}@gwj.local`);
    },
  );
  it("keeps four-digit student login compatible", () => {
    expect(buildLoginId("student", "0305")).toBe("gwj0305");
    expect(buildLoginId("student", "gwj0305")).toBe("gwj0305");
  });
  it("accepts suffix and case-insensitive full IDs", () => {
    expect(buildLoginId("student", "s001")).toBe("gwjs001");
    expect(buildLoginId("student", " GWJS005 ")).toBe("gwjs005");
  });
  it.each(["005", "gwjs0005", "gwjt900", "abc0305", "03055"])(
    "rejects malformed student ID %s without converting it to another account",
    (id) => expect(buildLoginId("student", id)).toBeNull(),
  );
  it("preserves teacher number login", () => {
    expect(buildLoginId("teacher", "900")).toBe("gwjt900");
  });
});