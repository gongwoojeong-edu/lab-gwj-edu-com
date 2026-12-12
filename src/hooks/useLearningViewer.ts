import { useAuth } from "@/hooks/useAuth";
import { useStaff } from "@/lib/staff-context";

export function useLearningViewer() {
  const { user, roles, loading } = useAuth();
  const { effectiveTeacherAuthUserId } = useStaff();
  return {
    viewerId: roles.includes("admin") ? effectiveTeacherAuthUserId : (user?.id ?? null),
    isAdmin: roles.includes("admin"),
    ready: !loading && !!user && (roles.includes("admin") || roles.includes("teacher")),
  };
}