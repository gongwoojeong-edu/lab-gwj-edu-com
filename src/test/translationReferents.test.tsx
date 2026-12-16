import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { WordReferentChoices } from "@/components/learning/WordReferentChoices";
import { PREVIOUS_SENTENCE_SITUATION } from "@/lib/pronounReferents";

describe("문장 밖 지시어", () => {
  it("앞문장 전체 상황은 기존 문장 밖 답으로 즉시 저장하고 재열기 시 한글로 표시한다", () => {
    const onChange = vi.fn();
    const props = { wordIndex: 0, word: "This", required: true, onPickInSentence: () => {}, onChange, previousSentence: "The scientists built a robot." };
    const { rerender } = render(<WordReferentChoices {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "문장 밖" }));
    fireEvent.click(screen.getByRole("button", { name: "앞문장 전체(상황)" }));
    const answer = { wordIndex: 0, word: "This", kind: "outside" as const, outsideText: PREVIOUS_SENTENCE_SITUATION };
    expect(onChange).toHaveBeenCalledWith(answer);
    rerender(<WordReferentChoices {...props} answer={answer} />);
    expect(screen.getByRole("status")).toHaveTextContent("This → 앞문장 전체(상황) (문장 밖)");
    expect(screen.queryByLabelText("This 문장 밖 지시어")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "scientists" }));
    expect(screen.getByLabelText("This 문장 밖 지시어")).toHaveValue("scientists");
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...answer, outsideText: "scientists" });
  });

  it.each([undefined, null, " "])("앞 문장이 없거나 불러오는 중이면 전체 상황을 선택하지 못한다: %s", previousSentence => {
    const onChange = vi.fn();
    render(<WordReferentChoices wordIndex={0} word="This" required onPickInSentence={() => {}} onChange={onChange} previousSentence={previousSentence} />);
    fireEvent.click(screen.getByRole("button", { name: "문장 밖" }));
    const button = screen.getByRole("button", { name: "앞문장 전체(상황)" });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onChange).not.toHaveBeenCalled();
  });
  it("문장 밖을 고르면 앞 문장이 보이고, 단어를 눌러 지시어로 저장할 수 있다", () => {
    const onChange = vi.fn();
    render(<WordReferentChoices wordIndex={0} word="They" required onPickInSentence={() => {}} onChange={onChange} previousSentence="The scientists built a robot." />);
    expect(screen.queryByLabelText("앞 문장")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "문장 밖" }));
    expect(screen.getByLabelText("앞 문장").textContent).toContain("scientists");
    fireEvent.click(screen.getByRole("button", { name: "The" }));
    fireEvent.click(screen.getByRole("button", { name: "scientists" }));
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(onChange).toHaveBeenCalledWith({ wordIndex: 0, word: "They", kind: "outside", outsideText: "The scientists" });
  });
});
