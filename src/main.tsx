import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { hydrateSentencesFromDb } from "./lib/sentenceSource";

// DB 지문 머지(비동기) — 실패해도 정적 SENTENCES로 폴백
// 학생 화면은 각 페이지가 필요한 레벨·문장만 읽으므로 전체 적재를 생략한다.
if (!window.location.pathname.startsWith("/learn")) {
  void hydrateSentencesFromDb();
}

createRoot(document.getElementById("root")!).render(<App />);
