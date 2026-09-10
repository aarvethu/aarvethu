 // Super Admin dashboard — home route for admins (top-bar homeMap:
 // admin → /admin/dashboard). Renders the AdminArea console (reference
 // AdminArea L1409–1497). Admin-role only.
 'use client';
 import { RoleGate } from '@/components/need-login';
 import { AdminArea } from '@/features/admin/admin-area';
 
 export default function AdminDashboardPage() {
   return (
     <RoleGate role="admin">
       <AdminArea />
     </RoleGate>
   );
 }

(End of file - total 14 lines)