import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { RelearningStartSelector } from "@/components/learning/RelearningStartSelector";

describe("선생님 재학습 시작 지정", () => {
  it.each([
    ["단어부터", "pre"], ["구문분석부터", "analysis"], ["한글해석만", "translation"],
  ] as const)("%s 선택을 전송한다", (label, step) => {
    const onChange = vi.fn();
    render(<RelearningStartSelector value="analysis" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: label }));
    expect(onChange).toHaveBeenCalledWith(step);
  });
});