import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: (table: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      or: () => query,
      order: async () => ({ error: null, data: table === "student_profiles"
        ? ["gwjs001", "gwjs002", "gwjs003", "gwjs004", "gwjs005"].map((student_no, i) => ({
          student_no, user_id: student_no, display_name: ["이주은", "홍지아", "조수완", "류지원", "박휘준"][i],
          actual_grade: "중1", teacher_id: "teacher900", orbit_class_name: null,
        })) : [] }),
    };
    return query;
  } },
}));

import { fetchMemberRoster } from "@/lib/memberRoster";

describe("TimeToTop searchable roster", () => {
  it("includes all five classless students with their assigned teacher", async () => {
    const roster = await fetchMemberRoster();
    expect(roster.map((row) => row.name).sort()).toEqual(["이주은", "홍지아", "조수완", "류지원", "박휘준"].sort());
    expect(roster.every((row) => row.teacherId === "teacher900" && row.englishClass === null)).toBe(true);
    expect(roster.map((row) => row.loginId).sort()).toEqual(["s001", "s002", "s003", "s004", "s005"]);
  });
});