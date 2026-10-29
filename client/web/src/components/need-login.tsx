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
  import { roleHome } from '@/lib/roles';
  import { hasSessionCookie } from '@/lib/session-cookie';
  import { InlineLoader } from '@/components/ui/full-screen-loader';

// Re-exported for existing callers; the implementation lives in lib/ so
// foundational modules (auth-context) do not import session logic from a
// presentational component.
export { hasSessionCookie };

type RequiredRole = 'student' | 'guide' | 'college' | 'support' | 'admin' | null;

export function useRoleGate(role: RequiredRole = null) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  // Mandatory student mobile-verification gate (commented out, user-directed
  // 2026-10-29): the client no longer proactively redirects a fresh student to
  // /verify-mobile. The Go server still enforces the gate with 428 on gated
  // routes, and the MOBILE_REQUIRED_EVENT listener in auth-context still flags
  // a tripped gate — /verify-mobile stays reachable and functional, it is just
  // no longer forced from every console route.
  //
  // const needsMobile =
  //   !!user && user.role === 'student' && !!user.needs_mobile_verification;
  // useEffect(() => {
  //   if (!loading && needsMobile && pathname !== '/verify-mobile') {
  //     router.replace('/verify-mobile');
  //   }
  // }, [loading, needsMobile, pathname, router]);

  if (loading) {
    return {
      ready: false,
      checking: true,
      user,
      gateNode: <InlineLoader />,
    };
  }

  // Gate disabled (user-directed 2026-10-29) — see the commented block above.
  // if (needsMobile && pathname !== '/verify-mobile') {
  //   return { ready: false, checking: true, user, gateNode: <InlineLoader /> };
  // }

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
