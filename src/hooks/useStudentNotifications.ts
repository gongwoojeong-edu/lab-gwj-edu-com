import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { subscribeMyNotifications, type StudentNotification } from "@/lib/studentNotifications";
import { fetchMyActiveInbox } from "@/lib/studentInbox";
import { toast } from "@/hooks/use-toast";

interface StudentNotificationsValue {
  active: StudentNotification[];
  unread: StudentNotification[];
  pendingRedos: StudentNotification[];
  count: number;
  reload: () => Promise<void>;
  error: boolean;
}

const StudentNotificationsContext = createContext<StudentNotificationsValue | null>(null);

/** 알림 배지와 재학습 배너가 같은 조회·구독을 공유한다. */
export function StudentNotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [active, setActive] = useState<StudentNotification[]>([]);
  const [unread, setUnread] = useState<StudentNotification[]>([]);
  const [pendingRedos, setPendingRedos] = useState<StudentNotification[]>([]);
  const [error, setError] = useState(false);
  const activeUser = useRef(user?.id);
  activeUser.current = user?.id;
  const requestVersion = useRef(0);
  const failed = useRef(false);

  const reload = useCallback(async () => {
    const uid = user?.id;
    if (!uid) return;
    const version = ++requestVersion.current;
    try {
      const inbox = await fetchMyActiveInbox();
      if (activeUser.current !== uid || version !== requestVersion.current) return;
      setActive(inbox.active);
      setUnread(inbox.unread);
      setPendingRedos(inbox.pendingRedos);
      setError(false);
      failed.current = false;
    } catch {
      if (activeUser.current !== uid || version !== requestVersion.current) return;
      setError(true);
      if (!failed.current) toast({ title: "알림을 불러오지 못했어요", description: "다시 불러오기를 눌러 주세요.", variant: "destructive" });
      failed.current = true;
    }
  }, [user?.id]);

  useEffect(() => {
    setActive([]);
    setUnread([]);
    setPendingRedos([]);
    setError(false);
    failed.current = false;
    if (!user?.id) return;
    void reload();
    const stop = subscribeMyNotifications(user.id, () => void reload());
    return () => { requestVersion.current++; stop(); };
  }, [user?.id, reload]);

  return createElement(StudentNotificationsContext.Provider, {
    value: { active, unread, pendingRedos, count: active.length, reload, error },
    children,
  });
}

export function useStudentNotifications(): StudentNotificationsValue {
  const value = useContext(StudentNotificationsContext);
  if (!value) throw new Error("useStudentNotifications must be used within StudentNotificationsProvider");
  return value;
}
