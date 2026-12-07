'use client';

import AdminShell from '@/components/AdminShell';
import BetsAdminList from '@/components/BetsAdminList';

export default function AdminBetsPage() {
  return (
    <AdminShell title="All Bets">
      <BetsAdminList />
    </AdminShell>
  );
}
