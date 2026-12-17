import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/lib/authState", () => ({ getCurrentUserId: async () => "teacher-1" }));

import {
  fetchHandledWordLearningSkipRequests,
  fetchMyWordLearningSkipRequest,
  requestWordLearningSkip,
  reviewWordLearningSkipRequest,
  wordLearningSkipTargetLabel,
} from "@/lib/wordLearningSkipRequests";

describe("단어학습 스킵 요청·승인", () => {
  beforeEach(() => vi.clearAllMocks());

  it("현재 활동과 남은 발화 전체 요청을 구분해 보여 준다", () => {
    expect(wordLearningSkipTargetLabel({ word: "provide", word_set: ["provide"], stage: "speak", scope: "single" })).toBe("provide · 발화");
    expect(wordLearningSkipTargetLabel({ word: "provide", word_set: ["provide"], stage: "meaning", scope: "single" })).toBe("provide · 의미인출");
    expect(wordLearningSkipTargetLabel({ word: "provide", word_set: ["provide", "guidance"], stage: "speak", scope: "remaining" })).toBe("provide부터 남은 발화 전체 (2개)");
  });

  it("같은 활동의 대기 요청은 중복으로 만들지 않는다", async () => {
    const pending = {
      id: "request-1", user_id: "teacher-1", sentence_id: "sentence-1", activity_id: "normal", word: "provide", word_set: ["provide"],
      stage: "speak", scope: "single", status: "pending", requested_at: "2026-12-17T09:00:00Z",
      reviewed_at: null, reviewed_by: null, review_note: null,
    };
    const insertQuery = { insert: vi.fn(), select: vi.fn(), single: vi.fn().mockResolvedValue({ data: null, error: { code: "23505" } }) };
    insertQuery.insert.mockReturnValue(insertQuery); insertQuery.select.mockReturnValue(insertQuery);
    const readQuery = { select: vi.fn(), eq: vi.fn(), filter: vi.fn(), order: vi.fn(), limit: vi.fn(), abortSignal: vi.fn().mockResolvedValue({ data: [pending], error: null }) };
    readQuery.filter.mockReturnValue(readQuery); readQuery.limit.mockReturnValue(readQuery);
    readQuery.select.mockReturnValue(readQuery); readQuery.eq.mockReturnValue(readQuery); readQuery.order.mockReturnValue(readQuery);
    mocks.from.mockReturnValueOnce(insertQuery).mockReturnValueOnce(readQuery);

    await expect(requestWordLearningSkip({ sentenceId: "sentence-1", activityId: "normal", word: "provide", wordSet: ["provide"], stage: "speak", scope: "single" })).resolves.toEqual(pending);
    expect(insertQuery.insert).toHaveBeenCalledWith({ user_id: "teacher-1", sentence_id: "sentence-1", activity_id: "normal", word: "provide", word_set: ["provide"], stage: "speak", scope: "single" });
    expect(readQuery.eq).toHaveBeenCalledWith("activity_id", "normal");
    expect(readQuery.filter).toHaveBeenCalledWith("word_set", "eq", '{"provide"}');
    expect(readQuery.eq).toHaveBeenCalledWith("word", "provide");
    expect(readQuery.eq).toHaveBeenCalledWith("scope", "single");
  });

  it("단어 목록을 특수문자까지 보존한 정확한 배열 비교로 조회한다", async () => {
    const words = ['provide', 'a,b', 'say "hi"', 'path\\word'];
    const query = { select: vi.fn(), eq: vi.fn(), filter: vi.fn(), order: vi.fn(), limit: vi.fn(), abortSignal: vi.fn().mockResolvedValue({ data: [], error: null }) };
    for (const method of [query.select, query.eq, query.filter, query.order, query.limit]) method.mockReturnValue(query);
    mocks.from.mockReturnValue(query);
    await expect(fetchMyWordLearningSkipRequest({ sentenceId: "sentence-1", activityId: "normal", word: "provide", wordSet: words, stage: "speak", scope: "remaining" })).resolves.toBeNull();
    expect(query.filter).toHaveBeenCalledWith("word_set", "eq", '{' + words.map(word => JSON.stringify(word)).join(',') + '}');
    expect(query.eq).not.toHaveBeenCalledWith("word_set", expect.anything());
  });

  it("처리완료함은 승인·반려 요청을 처리 시각 최신순으로 읽는다", async () => {
    const handled = [{ id: "request-2", status: "approved" }];
    const query = { select: vi.fn(), in: vi.fn(), order: vi.fn(), limit: vi.fn().mockResolvedValue({ data: handled, error: null }) };
    query.select.mockReturnValue(query); query.in.mockReturnValue(query); query.order.mockReturnValue(query);
    mocks.from.mockReturnValue(query);

    await expect(fetchHandledWordLearningSkipRequests()).resolves.toEqual(handled);
    expect(query.in).toHaveBeenCalledWith("status", ["approved", "rejected"]);
    expect(query.order).toHaveBeenCalledWith("reviewed_at", { ascending: false });
    expect(query.limit).toHaveBeenCalledWith(100);
  });

  it("선생님 승인은 대기 요청에만 처리자와 처리 시각을 기록한다", async () => {
    const query = { update: vi.fn(), eq: vi.fn(), select: vi.fn().mockResolvedValue({ data: [{ id: "request-1" }], error: null }) };
    query.update.mockReturnValue(query); query.eq.mockReturnValue(query);
    mocks.from.mockReturnValue(query);

    await reviewWordLearningSkipRequest("request-1", "approved");
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({ status: "approved", reviewed_by: "teacher-1", reviewed_at: expect.any(String) }));
    expect(query.eq).toHaveBeenCalledWith("id", "request-1");
    expect(query.eq).toHaveBeenCalledWith("status", "pending");
  });

  it("이미 처리됐거나 권한이 없는 요청은 성공으로 표시하지 않는다", async () => {
    const query = { update: vi.fn(), eq: vi.fn(), select: vi.fn().mockResolvedValue({ data: [], error: null }) };
    query.update.mockReturnValue(query); query.eq.mockReturnValue(query);
    mocks.from.mockReturnValue(query);
    await expect(reviewWordLearningSkipRequest("request-1", "rejected")).rejects.toThrow("이미 처리됐거나");
  });
});
