import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mocks = vi.hoisted(() => ({ precheck: vi.fn(), save: vi.fn(), translation: vi.fn() }));
vi.mock("@/lib/pronounReferentStore", () => ({
  precheckReferents: mocks.precheck,
  saveReferents: mocks.save,
  fetchPreviousSentence: vi.fn().mockResolvedValue("The scientists built a robot."),
  fetchRequiredReferentIndices: vi.fn().mockResolvedValue([]),
  fetchReferents: vi.fn().mockResolvedValue([{ wordIndex: 0, word: "They", kind: "outside", outsideText: "the students" }]),
  saveReferentAnswer: vi.fn(), deleteReferentAnswer: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "test-student" } } }) } } }));
vi.mock("@/integrations/supabase/storage", () => ({ fetchTranslation: vi.fn(), upsertTranslation: mocks.translation }));
vi.mock("@/lib/translationAnalysis", () => ({ fetchOwnCompletedAnalysis: vi.fn().mockResolvedValue({}), buildTranslationAnalysisLabels: vi.fn().mockReturnValue({}) }));
vi.mock("@/components/learning/UnknownWordActivity", () => ({ UnknownWordActivity: () => null }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
import { TranslationStep } from "@/components/learning/TranslationStep";

describe("학생 지시어 정답 공개", () => {
  beforeEach(() => { mocks.precheck.mockReset(); mocks.save.mockReset(); mocks.translation.mockReset(); });
  it("두 번 재선택 후 오답이면 정답을 보여 주고 자동 제출하지 않는다", async () => {
    mocks.precheck.mockImplementation(async (_sentence, _answers, retries) => ({ wrong: [0], corrections: retries >= 2 ? [{ wordIndex: 0, answer: "the scientists" }] : [] }));
    const onSubmitted = vi.fn();
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TranslationStep sentenceId="s1" englishSentence="They worked." tokens={[]} onSubmitted={onSubmitted} />
    </QueryClientProvider>);
    fireEvent.change(screen.getByLabelText("한글해석 입력"), { target: { value: "그들은 일했다." } });
    const submit = screen.getByRole("button", { name: /^해석 제출$/ });
    await waitFor(() => expect(submit).toBeEnabled());
    for (let n = 1; n <= 2; n++) {
      fireEvent.click(submit);
      await waitFor(() => expect(mocks.precheck).toHaveBeenCalledTimes(n));
      await waitFor(() => expect(submit).toBeEnabled());
      expect(screen.queryByRole("region", { name: "지시어 정답" })).toBeNull();
    }
    fireEvent.click(submit);
    expect(await screen.findByRole("region", { name: "지시어 정답" })).toHaveTextContent("They → the scientists");
    expect(mocks.translation).not.toHaveBeenCalled();
    expect(onSubmitted).not.toHaveBeenCalled();
    fireEvent.click(submit);
    await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith("그들은 일했다."));
    expect(mocks.translation).toHaveBeenCalledTimes(1);
  });
});