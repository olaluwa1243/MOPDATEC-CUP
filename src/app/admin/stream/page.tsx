'use client';

import AdminShell from '@/components/AdminShell';
import StreamManager from '@/components/StreamManager';

export default function AdminStreamPage() {
  return (
    <AdminShell title="Live Watch">
      <StreamManager />
    </AdminShell>
  );
}
