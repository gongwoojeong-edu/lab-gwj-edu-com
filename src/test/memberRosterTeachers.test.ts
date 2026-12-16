import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ profiles: [] as any[], staff: [] as any[], staffError: null as any, filter: "" }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: (table: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      or: (filter: string) => { state.filter = filter; return query; },
      order: async () => ({
        data: table === "student_profiles" ? state.profiles : state.staff,
        error: table === "student_profiles" ? null : state.staffError,
      }),
    };
    return query;
  } },
}));
import { fetchMemberRoster, filterRosterForTeacherView } from "@/lib/memberRoster";

beforeEach(() => { state.profiles = []; state.staff = []; state.staffError = null; state.filter = ""; });

describe("teacher accounts in the student roster", () => {
  it("includes learning-only teacher profiles even without active enrollment", async () => {
    state.profiles = [{ user_id: "test-teacher", student_no: "gwjt011", display_name: "시험 선생님", orbit_enrollment_active: false }];
    const rows = await fetchMemberRoster();
    expect(state.filter).toBe("orbit_enrollment_active.eq.true,student_no.ilike.gwjt%");
    expect(rows).toMatchObject([{ kind: "teacher", loginId: "011", name: "시험 선생님" }]);
    expect(filterRosterForTeacherView(rows, "other-teacher", true)).toEqual(rows);
  });

  it("shows the staff-cache account only once when the same profile exists", async () => {
    state.profiles = [{ user_id: "teacher509", student_no: "gwjt509", display_name: "학습 이름" }];
    state.staff = [{ id: "staff509", employee_no: "gwjt509", auth_user_id: "teacher509", name: "선생님 이름", subjects: ["영어"], rank: 2 }];
    expect(await fetchMemberRoster()).toMatchObject([{ key: "teacher:staff509", name: "선생님 이름", teacherRank: 2 }]);
    expect(await fetchMemberRoster()).toHaveLength(1);
  });

  it("deduplicates by login number even when staff and profile auth links differ", async () => {
    state.profiles = [{ user_id: "profile", student_no: "gwjt509" }];
    state.staff = [{ id: "staff", employee_no: "gwjt509", auth_user_id: "staff-auth", name: "선생님", subjects: ["영어"] }];
    expect(await fetchMemberRoster()).toHaveLength(1);
  });

  it("surfaces staff lookup failures instead of returning a silently incomplete list", async () => {
    state.staffError = { message: "선생님 목록 연결 실패" };
    await expect(fetchMemberRoster()).rejects.toEqual(state.staffError);
  });
});