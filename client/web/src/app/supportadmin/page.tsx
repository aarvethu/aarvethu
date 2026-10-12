// /supportadmin — isolated Support portal entry (user-directed 2026-10-11;
// OTP-only 2026-10-12). Unlinked and noindex'd; staff never use the public
// /login and never use a password. On success the support console is at
// /support/dashboard.
'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { StaffLogin } from '@/components/staff-login';
import { InlineLoader } from '@/components/ui/full-screen-loader';

export default function SupportAdminPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && user?.role === 'support') router.replace('/support/dashboard');
  }, [loading, user, router]);

  if (loading) return <InlineLoader />;
  if (user?.role === 'support') return null;

  return (
    <StaffLogin
      title="Support"
      subtitle="Sign in to the support console."
      expectedRole="support"
      home="/support/dashboard"
    />
  );
}
