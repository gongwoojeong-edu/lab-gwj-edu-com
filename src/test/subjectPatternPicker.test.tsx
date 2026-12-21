import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SubjectPatternPicker } from "@/components/analyzer/SubjectPatternPicker";

describe("주어 위 문장 형식 선택", () => {
  it("1~5형식 선택을 전달하고 저장된 형식을 다시 표시한다", () => {
    const onChange = vi.fn();
    const view = render(<SubjectPatternPicker subject="She" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "She 주어 문장 형식 선택" }));
    fireEvent.click(screen.getByRole("button", { name: "5형식" }));
    expect(onChange).toHaveBeenCalledWith("5V");
    view.rerender(<SubjectPatternPicker subject="She" value="5V" onChange={onChange} />);
    expect(screen.getByRole("button", { name: "She 주어 문장 형식 선택" })).toHaveTextContent("5형식");
  });
});