import { beforeEach, describe, expect, it, vi } from "vitest";

const { approveSentenceRequest } = vi.hoisted(() => ({ approveSentenceRequest: vi.fn() }));
vi.mock("@/lib/sentenceApprovals", () => ({ approveSentenceRequest }));

import { approveGoodRequests } from "@/lib/bulkGoodApprovals";

const targets = [
  { id: "a1", sentenceId: "s1", studentUserId: "u1" },
  { id: "a2", sentenceId: "s2", studentUserId: "u2" },
  { id: "a3", sentenceId: "s3", studentUserId: "u3" },
  { id: "a4", sentenceId: "s4", studentUserId: "u4" },
];

describe("대체로 양호 복수 승인", () => {
  beforeEach(() => {
    approveSentenceRequest.mockReset();
  });

  it("선택한 모든 제출을 기존 승인 절차로 잘함 처리한다", async () => {
    approveSentenceRequest.mockResolvedValue(undefined);
    const succeededNow: string[] = [];

    const result = await approveGoodRequests(targets, (id) => succeededNow.push(id));

    expect(approveSentenceRequest).toHaveBeenCalledTimes(4);
    targets.forEach((target) => {
      expect(approveSentenceRequest).toHaveBeenCalledWith({
        approvalId: target.id,
        sentenceId: target.sentenceId,
        studentUserId: target.studentUserId,
        grade: "good",
        memo: "",
      });
    });
    expect(result.failures).toEqual([]);
    expect(new Set(result.succeeded)).toEqual(new Set(targets.map((target) => target.id)));
    expect(new Set(succeededNow)).toEqual(new Set(result.succeeded));
  });

  it("일부 저장이 실패해도 성공한 건은 완료하고 실패한 건만 알린다", async () => {
    approveSentenceRequest.mockImplementation(({ approvalId }: { approvalId: string }) =>
      approvalId === "a2" ? Promise.reject(new Error("일시 오류")) : Promise.resolve());

    const result = await approveGoodRequests(targets);

    expect(new Set(result.succeeded)).toEqual(new Set(["a1", "a3", "a4"]));
    expect(result.failures).toEqual([{ id: "a2", message: "일시 오류" }]);
  });
});
