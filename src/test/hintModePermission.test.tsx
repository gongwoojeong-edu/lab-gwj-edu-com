import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ roles: [] as string[] }));
const api = vi.hoisted(() => ({
  from: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  select: vi.fn(),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ roles: auth.roles }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: api.from },
}));

import { AdminHintToggle } from "@/components/analyzer/AdminHintToggle";
import { HintSettingsProvider } from "@/components/analyzer/HintSettingsContext";
import { updateStudentHintMode } from "@/lib/studentProfile";

function renderHintToggle() {
  return render(
    <HintSettingsProvider>
      <AdminHintToggle />
    </HintSettingsProvider>,
  );
}

describe("한글 힌트 설정 권한", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.roles = ["teacher"];
    api.select.mockResolvedValue({ data: [{ user_id: "student-1" }], error: null });
    api.eq.mockReturnValue({ select: api.select });
    api.update.mockReturnValue({ eq: api.eq });
    api.from.mockReturnValue({ update: api.update });
  });

  it.each(["teacher", "admin"])("%s 역할은 힌트 설정 스위치를 사용할 수 있다", (role) => {
    auth.roles = [role];
    renderHintToggle();
    expect(screen.getByRole("switch", { name: "학생 한글 힌트 허용" })).toBeEnabled();
  });

  it("학생 역할에는 선생님용 힌트 설정 스위치를 보여주지 않는다", () => {
    auth.roles = ["student"];
    renderHintToggle();
    expect(screen.queryByRole("switch", { name: "학생 한글 힌트 허용" })).not.toBeInTheDocument();
  });

  it("학생별 설정을 저장하고 실제 변경된 행을 확인한다", async () => {
    await updateStudentHintMode("student-1", true);
    expect(api.from).toHaveBeenCalledWith("student_profiles");
    expect(api.update).toHaveBeenCalledWith({ hint_mode_enabled: true });
    expect(api.eq).toHaveBeenCalledWith("user_id", "student-1");
    expect(api.select).toHaveBeenCalledWith("user_id");
  });

  it("저장 오류나 0행 변경을 성공으로 숨기지 않는다", async () => {
    api.select.mockResolvedValueOnce({ data: null, error: new Error("권한 없음") });
    await expect(updateStudentHintMode("student-1", false)).rejects.toThrow("권한 없음");
    api.select.mockResolvedValueOnce({ data: [], error: null });
    await expect(updateStudentHintMode("student-1", false)).rejects.toThrow("변경 권한");
  });
});
