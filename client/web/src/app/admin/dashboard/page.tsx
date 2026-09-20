 // Super Admin dashboard — home route for admins (top-bar homeMap:
 // admin → /admin/dashboard). Renders the AdminArea console (reference
 // AdminArea L1409–1497). Admin-role only.
 'use client';
 import { Suspense } from 'react';
 import { ConsoleRouteLoading } from '@/components/console-route-loading';
 import { AdminArea } from '@/features/admin/admin-area';
 
 export default function AdminDashboardPage() {
   return <Suspense fallback={<ConsoleRouteLoading />}><AdminArea /></Suspense>;
 }
