import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { WordReferentChoices } from "@/components/learning/WordReferentChoices";

describe("문장 밖 지시어", () => {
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
