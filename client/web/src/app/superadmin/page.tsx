// /superadmin — isolated Super-Admin portal entry (user-directed 2026-10-11;
// OTP-only 2026-10-12). Unlinked and noindex'd; staff never use the public
// /login and never use a password. On success the admin console is at
// /admin/dashboard.
'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { StaffLogin } from '@/components/staff-login';
import { InlineLoader } from '@/components/ui/full-screen-loader';

export default function SuperAdminPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && user?.role === 'admin') router.replace('/admin/dashboard');
  }, [loading, user, router]);

  if (loading) return <InlineLoader />;
  if (user?.role === 'admin') return null;

  return (
    <StaffLogin
      title="Super Admin"
      subtitle="Sign in to the administration console."
      expectedRole="admin"
      home="/admin/dashboard"
    />
  );
}
