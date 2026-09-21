 // need-login.tsx — role gate for protected routes (mirrors reference line 680 dispatch).
 // Shows a "please log in" gate for anonymous/non-matching-role visitors. The
 // anonymous "Log in" CTA captures the current route (pathname + search) as an
 // internal pending-redirect intent (auth-redirect.ts) and navigates to /login,
 // so the user returns exactly where they were headed after signing in.
 'use client';
 import { useRouter, usePathname } from 'next/navigation';
 import { useAuth } from '@/lib/auth-context';
 import { Btn, Card } from '@/components/ui';
 import { T, C } from '@/lib/tokens';
 import { setPendingRedirect } from '@/lib/auth-redirect';
 
 const roleHome: Record<string, string> = {
   student: '/dashboard',
   guide: '/guide/dashboard',
   college: '/college/dashboard',
   admin: '/admin/dashboard',
   support: '/support/dashboard',
 };

type RequiredRole = 'student' | 'guide' | 'college' | 'support' | 'admin' | null;

// The readable CSRF cookie is a session-presence heuristic only. It lets
// student/college reads start beside /auth/me; the server remains authoritative.
export function hasSessionCookie(): boolean {
  return typeof document !== 'undefined' && /(?:^|;\s*)aarvethu_csrf=/.test(document.cookie);
}

export function useRoleGate(role: RequiredRole = null) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  if (loading) {
    return {
      ready: false,
      checking: true,
      user,
      gateNode: <div className="max-w-md mx-auto text-center py-20 px-5"><p className="text-sm" style={{ color: C.faint }}>Loading…</p></div>,
    };
  }

  if (!user) {
    const goLogin = () => {
      const current = pathname + (window.location.search || '');
      setPendingRedirect(current);
      router.push('/login');
    };
    return {
      ready: false,
      checking: false,
      user,
      gateNode: (
        <div className="max-w-md mx-auto text-center py-20 px-5">
          <Card className="p-6">
            <p className="font-bold text-lg mb-2" style={{ color: T.midnight }}>Please log in to continue</p>
            <p className="text-sm mb-4" style={{ color: C.body }}>This area is available to signed-in users.</p>
            <Btn onClick={goLogin}>Log in</Btn>
          </Card>
        </div>
      ),
    };
  }

  if (role && user.role !== role) {
    const goHome = () => router.push(roleHome[user.role] || '/');
    return {
      ready: false,
      checking: false,
      user,
      gateNode: (
        <div className="max-w-md mx-auto text-center py-20 px-5">
          <Card className="p-6">
            <p className="font-bold text-lg mb-2" style={{ color: T.midnight }}>This area is for {role === 'student' ? 'students' : `${role}s`}</p>
            <p className="text-sm mb-4" style={{ color: C.body }}>Your current account ({user.role}) does not have access to this page.</p>
            <Btn onClick={goHome}>Go to my dashboard</Btn>
          </Card>
        </div>
      ),
    };
  }

  return { ready: true, checking: false, user, gateNode: null };
}
 
 // role: the role required to view the route. null means "any logged-in user".
 export function RoleGate({
   role,
   children,
 }: {
   role?: RequiredRole;
   children: React.ReactNode;
 }) {
   const gate = useRoleGate(role ?? null);
   return gate.ready ? <>{children}</> : gate.gateNode;
 }
