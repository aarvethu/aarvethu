import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import {request} from './request';
import {mobileConfig} from './config';
import {secureStore} from '@mobile/native/secure-store';
import {queryClient} from './queryClient';

export type AuthUser = {id: string; name: string; mobile: string; email: string; role: 'student'; suspended: boolean; created_at: string};
type Grant = {user: AuthUser; access_token?: string; refresh_token?: string};
type AuthValue = {user: AuthUser | null; loading: boolean; loginWithOtp: (mobile: string, otp: string) => Promise<void>; register: (input: Record<string, unknown>) => Promise<void>; logout: () => Promise<void>};
const Context = createContext<AuthValue | null>(null);

async function keepGrant(grant: Grant) {
  if (grant.user.role !== 'student') {throw new Error('This app is for students');}
  if (mobileConfig.transport === 'gateway' && (!grant.access_token || !grant.refresh_token)) {
    throw new Error('Mobile bearer-token grant is unavailable on this gateway');
  }
  if (grant.access_token) {await secureStore.set('access_token', grant.access_token);}
  if (grant.refresh_token) {await secureStore.set('refresh_token', grant.refresh_token);}
}

export function AuthProvider({children}: {children: React.ReactNode}) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    request<{user: AuthUser}>('/auth/me').then(result => setUser(result.user)).catch(() => undefined).finally(() => setLoading(false));
  }, []);
  const loginWithOtp = useCallback(async (mobile: string, otp: string) => {
    const result = await request<Grant>('/auth/otp/verify', {method: 'POST', body: JSON.stringify({mobile, otp})});
    await keepGrant(result);
    setUser(result.user);
  }, []);
  const register = useCallback(async (input: Record<string, unknown>) => {
    const result = await request<Grant>('/auth/register', {method: 'POST', body: JSON.stringify({...input, role: 'student'})});
    await keepGrant(result);
    setUser(result.user);
  }, []);
  const logout = useCallback(async () => {
    try {await request('/auth/logout', {method: 'POST'});} finally {
      await Promise.all([secureStore.remove('access_token'), secureStore.remove('refresh_token')]);
      queryClient.clear();
      setUser(null);
    }
  }, []);
  return <Context.Provider value={{user, loading, loginWithOtp, register, logout}}>{children}</Context.Provider>;
}
export function useAuth() {const value = useContext(Context); if (!value) {throw new Error('useAuth must be inside AuthProvider');} return value;}
