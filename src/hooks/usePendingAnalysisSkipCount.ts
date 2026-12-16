import { useEffect, useState } from "react";
import {
  fetchPendingAnalysisSkipRequests,
  subscribeToAnalysisSkipRequests,
} from "@/lib/analysisSkipRequests";

/** 요청확인 배지와 목록이 같은 분석 스킵 대기 건수를 사용하도록 한다. */
export const usePendingAnalysisSkipCount = (): number => {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      try {
        const rows = await fetchPendingAnalysisSkipRequests();
        if (mounted) setCount(rows.length);
      } catch {
        if (mounted) setCount(0);
      }
    };
    void refresh();
    const unsubscribe = subscribeToAnalysisSkipRequests(() => void refresh());
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  return count;
};
