"use client";
// Slice 0: authenticated session from GET /api/auth/me, mapped to the portal
// Session shape. Uses the shared api-client transport (cookies, CSRF, retries).
import { api } from "@/lib/api-client";
import type { Role, Session } from "@/domain/types";

interface MeUser {
  id: string;
  email: string;
  mobile: string;
  role: string;
  name: string;
  student_id?: string;
  college_id?: string;
  suspended?: boolean;
}

export type PortalRole = "guest" | Role;

const ROLES: readonly PortalRole[] = [
  "guest", "student", "guide", "college", "support", "admin", "career", "learning",
];

export interface HttpSession {
  role: PortalRole;
  session: Session;
  user: MeUser | null;
}

export const GUEST_SESSION: Session = {
  role: "guest",
  studentId: "",
  guideId: "",
  collegeId: "",
  staffName: "",
  hubPartner: "",
};

export function mapMeToSession(user: MeUser): Session {
  const role: PortalRole = (ROLES as readonly string[]).includes(user.role)
    ? (user.role as PortalRole)
    : "guest";
  return {
    role,
    studentId: user.student_id ?? "",
    guideId: role === "guide" ? user.id : "",
    collegeId: user.college_id ?? "",
    staffName: role === "admin" || role === "support" ? user.name : "",
    hubPartner: role === "career" || role === "learning" ? user.name : "",
  };
}

/** Resolves the live session. Returns guest on 401/403 (never throws for signed-out). */
export async function fetchSession(): Promise<HttpSession> {
  try {
    const res = await api<{ user: MeUser }>("/auth/me");
    const session = mapMeToSession(res.user);
    return { role: session.role, session, user: res.user };
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 401 || status === 403) {
      return { role: "guest", session: GUEST_SESSION, user: null };
    }
    throw e;
  }
}
