import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useProcessCheckRealtime(userId?: string) {
  const client = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void client.invalidateQueries({ queryKey: ["translation-process-check"] }), 150);
    };
    let subscribed = false;
    const channel = supabase.channel(`process-check-${userId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "translation_process_checks", filter: `user_id=eq.${userId}` }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "translation_process_checks", filter: `user_id=eq.${userId}` }, refresh)
      .subscribe(status => {
        if (status !== "SUBSCRIBED") return;
        const states = client.getQueriesData({ queryKey: ["translation-process-check"] });
        const stale = states.some(([key]) => Date.now() - (client.getQueryState(key)?.dataUpdatedAt ?? 0) > 10_000);
        if (subscribed || stale) refresh();
        subscribed = true;
      });
    return () => { clearTimeout(timer); void supabase.removeChannel(channel); };
  }, [client, userId]);
}