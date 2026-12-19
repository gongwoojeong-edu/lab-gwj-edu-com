import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  unitId: "u1" as string | null,
  summary: vi.fn(), workflow: vi.fn(), print: vi.fn(), material: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({
      maybeSingle: async () => ({ data: mocks.unitId ? { unit_id: mocks.unitId } : null, error: null }),
    }) }) }),
  },
}));
vi.mock("@/lib/unitWorkbook", () => ({ summarizeUnitProgress: mocks.summary }));
vi.mock("@/lib/unitWorkflow", () => ({ fetchUnitWorkflow: mocks.workflow, registerUnitPrintRequest: mocks.print }));
vi.mock("@/lib/materialViewRequests", () => ({ registerMaterialViewRequest: mocks.material }));
import { autoRegisterUnitCompletionRequests } from "@/lib/unitCompletionRequests";

const done = { totalPassages: 2, completedCodes: ["s1", "s2"], pendingCodes: [] as string[] };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.unitId = "u1";
  mocks.summary.mockResolvedValue(done);
  mocks.workflow.mockResolvedValue(null);
  mocks.print.mockResolvedValue({});
  mocks.material.mockResolvedValue(true);
});

describe("유닛 학습 완료 시 자동 요청 등록", () => {
  it("유닛의 모든 문장을 마치면 인쇄 요청과 자료 요청을 함께 등록한다", async () => {
    const result = await autoRegisterUnitCompletionRequests("student1", "s2");
    expect(mocks.print).toHaveBeenCalledWith("student1", "u1");
    expect(mocks.material).toHaveBeenCalledWith("student1", "u1");
    expect(result).toEqual({ unitId: "u1", unitComplete: true, printRequested: true, materialRequested: true });
  });
  it("남은 문장이 있으면 아무 요청도 등록하지 않는다", async () => {
    mocks.summary.mockResolvedValue({ totalPassages: 2, completedCodes: ["s1"], pendingCodes: ["s2"] });
    const result = await autoRegisterUnitCompletionRequests("student1", "s1");
    expect(mocks.print).not.toHaveBeenCalled();
    expect(mocks.material).not.toHaveBeenCalled();
    expect(result.unitComplete).toBe(false);
  });
  it.each(["print_pending", "printed", "workbook_submitted", "completed"])(
    "이미 %s 단계인 유닛은 다시 요청하지 않는다(선생님 처리 유지)",
    async (status) => {
      mocks.workflow.mockResolvedValue({ status });
      const result = await autoRegisterUnitCompletionRequests("student1", "s2");
      expect(mocks.print).not.toHaveBeenCalled();
      expect(mocks.material).not.toHaveBeenCalled();
      expect(result.printRequested).toBe(false);
    },
  );
  it("유닛에 속하지 않은 문장은 건너뛴다", async () => {
    mocks.unitId = null;
    const result = await autoRegisterUnitCompletionRequests("student1", "x");
    expect(mocks.summary).not.toHaveBeenCalled();
    expect(result.unitId).toBeNull();
  });
  it("자료 요청이 실패해도 인쇄 요청은 시도하고 실패를 알린다", async () => {
    mocks.material.mockRejectedValue(new Error("network"));
    await expect(autoRegisterUnitCompletionRequests("student1", "s2")).rejects.toThrow("network");
    expect(mocks.print).toHaveBeenCalled();
  });
});
