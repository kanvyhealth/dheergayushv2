import { redirect } from 'next/navigation';

import { AppShell } from '@/components/app-shell';
import { loadCurrentUser } from '@/lib/session';

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.ReactElement> {
  const current = await loadCurrentUser();
  if (!current) redirect('/login');

  return <AppShell current={current}>{children}</AppShell>;
}
