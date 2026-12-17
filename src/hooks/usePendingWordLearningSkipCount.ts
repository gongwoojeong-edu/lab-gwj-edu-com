import { useEffect, useState } from "react";
import {
  fetchPendingWordLearningSkipRequests,
  subscribeToWordLearningSkipRequests,
} from "@/lib/wordLearningSkipRequests";

/** 요청확인 배지와 목록이 같은 단어학습 스킵 대기 건수를 사용하도록 한다. */
export const usePendingWordLearningSkipCount = (): number => {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      try {
        const rows = await fetchPendingWordLearningSkipRequests();
        if (mounted) setCount(rows.length);
      } catch {
        if (mounted) setCount(0);
      }
    };
    void refresh();
    const unsubscribe = subscribeToWordLearningSkipRequests(() => void refresh());
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  return count;
};
