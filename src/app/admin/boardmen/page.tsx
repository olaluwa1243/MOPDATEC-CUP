'use client';

import AdminShell from '@/components/AdminShell';
import BoardmenManager from '@/components/BoardmenManager';

export default function AdminBoardmenPage() {
  return (
    <AdminShell title="Boardmen">
      <BoardmenManager />
    </AdminShell>
  );
}
