import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AnalysisLabeledText } from "@/components/learning/AnalysisLabeledText";

describe("승인 화면 학생 분석 표시", () => {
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

    expect(screen.getByRole("group", { name: "원문 및 학생 분석" })).toHaveTextContent("Shegiveshimbooks.");
    expect(screen.queryByText("S")).not.toBeInTheDocument();
    expect(screen.queryByText("V")).not.toBeInTheDocument();
  });
});
