import { afterEach, describe, expect, it, vi } from "vitest";
import { analysisWordAtPoint } from "@/lib/analysisPointer";

describe("손가락 위치의 분석 단어 선택", () => {
  afterEach(() => vi.unstubAllGlobals());
  function setup(index = "0") {
    const container = document.createElement("div");
    const word = document.createElement("span");
    word.dataset.analysisWordIndex = index;
    const child = document.createElement("b");
    word.append(child);
    container.append(word);
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: vi.fn(() => child) });
    return container;
  }
  it("단어 안쪽을 터치해도 첫 단어 0번을 선택한다", () => {
    expect(analysisWordAtPoint(setup(), 10, 20)).toBe(0);
  });
  it("시작 단어가 아닌 손가락 아래의 단어를 선택한다", () => {
    expect(analysisWordAtPoint(setup("4"), 30, 40)).toBe(4);
    expect(document.elementFromPoint).toHaveBeenCalledWith(30, 40);
  });
  it("원문 밖으로 나간 손가락은 다른 화면의 단어를 선택하지 않는다", () => {
    setup("4");
    expect(analysisWordAtPoint(document.createElement("div"), 30, 40)).toBeNull();
  });
  it("단어 번호가 없거나 잘못되면 선택하지 않는다", () => {
    expect(analysisWordAtPoint(setup(""), 10, 20)).toBeNull();
    expect(analysisWordAtPoint(setup("oops"), 10, 20)).toBeNull();
  });
});