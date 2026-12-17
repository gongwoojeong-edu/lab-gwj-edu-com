import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  fetchMyActiveInbox: vi.fn(),
  subscribeMyNotifications: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "student-1" } }) }));
vi.mock("@/lib/studentInbox", () => ({ fetchMyActiveInbox: mocks.fetchMyActiveInbox }));
vi.mock("@/lib/studentNotifications", () => ({ subscribeMyNotifications: mocks.subscribeMyNotifications }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));

import { StudentNotificationsProvider, useStudentNotifications } from "@/hooks/useStudentNotifications";

function Count() {
  const { count } = useStudentNotifications();
  return <span>{count}</span>;
}

describe("학생 알림 공유 상태", () => {
  it("배지와 재학습 배너가 한 번의 조회와 구독을 공유한다", async () => {
    mocks.fetchMyActiveInbox.mockResolvedValue({ active: [], unread: [], pendingRedos: [] });
    mocks.subscribeMyNotifications.mockReturnValue(vi.fn());
    render(<StudentNotificationsProvider><Count /><Count /></StudentNotificationsProvider>);
    await waitFor(() => expect(mocks.fetchMyActiveInbox).toHaveBeenCalledTimes(1));
    expect(mocks.subscribeMyNotifications).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText("0")).toHaveLength(2);
  });
});
