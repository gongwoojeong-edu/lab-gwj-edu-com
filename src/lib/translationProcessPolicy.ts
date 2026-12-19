export const PROCESS_CHECK_MESSAGE = "해석을 어떻게 완성했는지 함께 확인해 볼까요? 정답 해석과 표현이 많이 비슷해서 학습 과정을 확인하려고 합니다. 비슷하다고 잘못한 것은 아니에요. 이번 해석에서 도움받은 방법을 모두 골라 주세요.";
export const PROCESS_CHECK_CHOICES = [
  "스스로 해석했어요",
  "모르는 단어의 뜻을 찾아봤어요",
  "여러 단어가 묶인 표현·숙어를 찾아봤어요",
  "문장 번역이나 해석 예시를 참고했어요",
];

export function validateProcessAnswers(answers: string[], choices: string[], note = ""): string | null {
  if (!answers.length) return "한 개 이상 선택해 주세요.";
  if (new Set(answers).size !== answers.length || answers.some(answer => !choices.includes(answer))) return "표시된 선택지에서 골라 주세요.";
  if (note.length > 1000) return "추가 설명은 1,000자 이내로 입력해 주세요.";
  return null;
}