import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi, beforeEach } from "vitest";
const api = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: api }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
import { ProcessCheckResponse } from "@/components/student/TranslationProcessCheckAlert";
import { answerProcessCheck, sendProcessCheck, type TranslationProcessCheck } from "@/lib/translationProcessChecks";
import { PROCESS_CHECK_CHOICES, PROCESS_CHECK_MESSAGE, validateProcessAnswers } from "@/lib/translationProcessPolicy";
const check: TranslationProcessCheck = { id: "check-1", approval_id: "approval-1", user_id: "student-1", teacher_id: "teacher-1", student_name: "시험 학생", sentence_id: "sentence-1", english: "We learn together.", message: PROCESS_CHECK_MESSAGE, choices: PROCESS_CHECK_CHOICES, answers: null, student_note: null, answered_at: null, created_at: "2026-12-19T03:00:00Z" };
beforeEach(() => { vi.clearAllMocks(); api.rpc.mockResolvedValue({ error: null }); });
describe("해석 과정 확인", () => {
  it("단어 검색과 표현 검색을 복수 선택할 수 있다", () => {
    expect(validateProcessAnswers(PROCESS_CHECK_CHOICES.slice(1, 3), PROCESS_CHECK_CHOICES)).toBeNull();
  });
  it("선택 없음과 표시되지 않은 선택지는 제출하지 못한다", async () => {
    await expect(answerProcessCheck(check, [], "")).rejects.toThrow("한 개 이상");
    await expect(answerProcessCheck(check, ["다른 선택"], "")).rejects.toThrow("표시된 선택지");
    expect(api.rpc).not.toHaveBeenCalled();
  });
  it("중복 선택과 1000자를 넘는 추가 설명을 막는다", () => {
    expect(validateProcessAnswers([PROCESS_CHECK_CHOICES[0], PROCESS_CHECK_CHOICES[0]], PROCESS_CHECK_CHOICES)).not.toBeNull();
    expect(validateProcessAnswers([PROCESS_CHECK_CHOICES[0]], PROCESS_CHECK_CHOICES, "가".repeat(1001))).not.toBeNull();
  });
  it("요청과 응답은 전용 저장만 호출하고 승인·진도를 변경하지 않는다", async () => {
    await sendProcessCheck(check.approval_id, check.message);
    await answerProcessCheck(check, PROCESS_CHECK_CHOICES.slice(1, 3), "단어와 숙어를 찾아봤어요");
    expect(api.rpc.mock.calls).toEqual([
      ["send_translation_process_check", { p_approval_id: check.approval_id, p_message: check.message, p_choices: PROCESS_CHECK_CHOICES }],
      ["answer_translation_process_check", { p_id: check.id, p_answers: PROCESS_CHECK_CHOICES.slice(1, 3), p_note: "단어와 숙어를 찾아봤어요" }],
    ]);
  });
  it("복수 선택 응답을 보내고 저장 성공 후에만 완료한다", async () => {
    const done = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><ProcessCheckResponse check={check} onDone={done} /></QueryClientProvider>);
    expect(screen.getByRole("button", { name: "답변 보내기" })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: PROCESS_CHECK_CHOICES[1] }));
    fireEvent.click(screen.getByRole("checkbox", { name: PROCESS_CHECK_CHOICES[2] }));
    api.rpc.mockResolvedValueOnce({ error: new Error("저장 실패") });
    fireEvent.click(screen.getByRole("button", { name: "답변 보내기" }));
    await screen.findByRole("alert");
    expect(done).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox", { name: PROCESS_CHECK_CHOICES[1] })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "답변 보내기" }));
    await waitFor(() => expect(done).toHaveBeenCalledOnce());
    expect(api.rpc).toHaveBeenLastCalledWith("answer_translation_process_check", { p_id: check.id, p_answers: PROCESS_CHECK_CHOICES.slice(1, 3), p_note: "" });
  });
});