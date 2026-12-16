import { approveSentenceRequest } from "@/lib/sentenceApprovals";

export interface BulkGoodApprovalTarget {
  id: string;
  sentenceId: string;
  studentUserId: string;
}

export interface BulkGoodApprovalFailure {
  id: string;
  message: string;
}

export interface BulkGoodApprovalResult {
  succeeded: string[];
  failures: BulkGoodApprovalFailure[];
}

const BULK_APPROVAL_CONCURRENCY = 3;

/** 선생님이 검토를 마친 제출만 기존 개별 승인 절차로 '잘함' 처리한다. */
export async function approveGoodRequests(
  targets: BulkGoodApprovalTarget[],
  onSuccess?: (approvalId: string) => void,
): Promise<BulkGoodApprovalResult> {
  const succeeded: string[] = [];
  const failures: BulkGoodApprovalFailure[] = [];

  for (let from = 0; from < targets.length; from += BULK_APPROVAL_CONCURRENCY) {
    await Promise.all(targets.slice(from, from + BULK_APPROVAL_CONCURRENCY).map(async (target) => {
      try {
        await approveSentenceRequest({
          approvalId: target.id,
          sentenceId: target.sentenceId,
          studentUserId: target.studentUserId,
          grade: "good",
          memo: "",
        });
        succeeded.push(target.id);
        onSuccess?.(target.id);
      } catch (error: any) {
        failures.push({ id: target.id, message: error?.message ?? String(error) });
      }
    }));
  }

  return { succeeded, failures };
}
