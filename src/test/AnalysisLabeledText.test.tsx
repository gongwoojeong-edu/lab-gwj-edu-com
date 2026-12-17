import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AnalysisLabeledText } from "@/components/learning/AnalysisLabeledText";

describe("승인 화면 학생 분석 표시", () => {
  it("원문 복사는 분석 라벨 없이 단어 사이 공백을 유지한다", () => {
    render(<AnalysisLabeledText english="Sometimes I lie, but it never works." answers={{ "w1::1": { pos: "명사", element: "S" }, "w2::2": { pos: "동사" } }} />);
    const group = screen.getByRole("group", { name: "원문 및 학생 분석" });
    const range = document.createRange();
    range.selectNodeContents(group);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    const setData = vi.fn();
    fireEvent.copy(group, { clipboardData: { setData } });
    expect(setData).toHaveBeenCalledWith("text/plain", "Sometimes I lie, but it never works.");
    window.getSelection()!.removeAllRanges();
  });

  it("원문 일부만 고르면 선택한 부분만 복사한다", () => {
    render(<AnalysisLabeledText english="Sometimes I lie, but it never works." />);
    const range = document.createRange();
    range.setStart(screen.getByText("never").firstChild!, 0);
    range.setEnd(screen.getByText("works.").firstChild!, 6);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    const setData = vi.fn();
    fireEvent.copy(screen.getByRole("group", { name: "원문 및 학생 분석" }), { clipboardData: { setData } });
    expect(setData).toHaveBeenCalledWith("text/plain", "never works.");
    window.getSelection()!.removeAllRanges();
  });
  it("저장된 토큰이 없어도 학생이 고른 문장성분을 올바른 원문 단어 위에 표시한다", () => {
    render(
      <AnalysisLabeledText
        english="She gives him books."
        tokens={null}
        answers={{
          "w0::0": { pos: "명사", form: "명사", element: "S", role: "주어" },
          "w1::1": { pos: "동사" },
          "w2::2": { pos: "명사", form: "명사", element: "O", role: "간접목적어" },
          "w3::3": { pos: "명사", form: "명사", element: "O", role: "직접목적어" },
        }}
      />,
    );

    expect(screen.getByText("She")).toBeInTheDocument();
    expect(screen.getByText("gives")).toBeInTheDocument();
    expect(screen.getByText("him")).toBeInTheDocument();
    expect(screen.getByText("books.")).toBeInTheDocument();
    expect(screen.getByText("S")).toBeInTheDocument();
    expect(screen.getByText("V")).toBeInTheDocument();
    expect(screen.getByText("I.O")).toBeInTheDocument();
    expect(screen.getByText("D.O")).toBeInTheDocument();
  });

  it("분석 답안이 없으면 원문은 그대로 보이고 성분 라벨은 만들지 않는다", () => {
    render(<AnalysisLabeledText english="She gives him books." answers={{}} />);

    expect(screen.getByRole("group", { name: "원문 및 학생 분석" })).toHaveTextContent("She gives him books.");
    expect(screen.queryByText("S")).not.toBeInTheDocument();
    expect(screen.queryByText("V")).not.toBeInTheDocument();
  });
});
