import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ single: vi.fn(), update: vi.fn(), eq: vi.fn(), select: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
import { setManualCopySuspicion } from "@/lib/manualCopySuspicion";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.from.mockReturnValue({ update: mocks.update });
  mocks.update.mockReturnValue({ eq: mocks.eq });
  mocks.eq.mockReturnValue({ select: mocks.select });
  mocks.select.mockReturnValue({ single: mocks.single });
});

describe("복붙 의심 수동 저장", () => {
  it.each([true, false])("수동 지정 %s는 선택한 승인 요청의 표시만 바꾼다", async marked => {
    mocks.single.mockResolvedValue({ data: { id: "approval-a", manual_copy_suspect: marked }, error: null });
    expect(await setManualCopySuspicion("approval-a", marked)).toBe(marked);
    expect(mocks.from).toHaveBeenCalledWith("sentence_approvals");
    expect(mocks.update).toHaveBeenCalledWith({ manual_copy_suspect: marked });
    expect(mocks.eq).toHaveBeenCalledWith("id", "approval-a");
  });
  it("권한·네트워크 오류는 저장 성공으로 처리하지 않는다", async () => {
    const error = { message: "permission denied", code: "42501" };
    mocks.single.mockResolvedValue({ data: null, error });
    await expect(setManualCopySuspicion("approval-a", true)).rejects.toThrow("permission denied");
  });
  it("저장 대상이 없으면 실패로 알린다", async () => {
    mocks.single.mockResolvedValue({ data: null, error: null });
    await expect(setManualCopySuspicion("approval-a", true)).rejects.toThrow("수동 지정이 저장되지 않았습니다.");
  });
});