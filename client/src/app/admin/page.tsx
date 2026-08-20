import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import {
  AlertTriangle,
  ClipboardList,
  Megaphone,
  Package,
  Stethoscope,
} from 'lucide-react';
import type { AdminDashboard, CurrentUser } from '@dheergayush/client-ts';

import { PageHeader, Panel, Pill, Stat, StatGrid } from '@/components/ui/primitives';
import { homePathForRole } from '@/lib/routes';
import { ApiError, userApi, withFreshSession } from '@/lib/session';
import { rupees } from './format';

export const dynamic = 'force-dynamic';

async function loadAdmin(): Promise<{ dashboard: AdminDashboard; user: CurrentUser['user'] }> {
  const api = await userApi();
  if (!api) redirect('/login?next=/admin');

  let user: CurrentUser['user'];
  try {
    user = (await api.getCurrentUser({ init: { cache: 'no-store' } })).user;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      redirect('/login?next=/admin');
    }
    throw error;
  }

  if (user.role !== 'admin') {
    redirect(homePathForRole(user.role));
  }

  const dashboard = await withFreshSession((client) =>
    client.getAdminDashboard({ init: { cache: 'no-store' } }),
  );

  return { dashboard, user };
}

export default async function AdminDashboardPage(): Promise<React.ReactElement> {
  const t = await getTranslations('adminDashboard');
  const { dashboard, user } = await loadAdmin();

  const shortcuts = [
    {
      href: '/admin/banners',
      label: t('shortcutBanners'),
      hint: t('shortcutBannersHint'),
      icon: Megaphone,
      testId: 'shortcut-banners',
    },
    {
      href: '/admin/doctors?status=pending',
      label: t('shortcutDoctors'),
      hint: t('shortcutDoctorsHint'),
      icon: Stethoscope,
      testId: 'shortcut-doctors',
    },
    {
      href: '/admin/products?lowStock=true',
      label: t('shortcutInventory'),
      hint: t('shortcutInventoryHint'),
      icon: Package,
      testId: 'shortcut-inventory',
    },
    {
      href: '/admin/orders',
      label: t('shortcutOrders'),
      hint: t('shortcutOrdersHint'),
      icon: ClipboardList,
      testId: 'shortcut-orders',
    },
  ] as const;

  return (
    <main id="main" className="dg-shell space-y-6 py-6 md:py-8">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('heading', { name: user.name })}
        description={t('intro')}
        testId="admin-home-heading"
      />

      <section>
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-dg-ink-900">{t('todayHeading')}</h2>
            <p className="mt-0.5 text-xs text-dg-text-muted">{t('todayIntro')}</p>
          </div>
        </div>
        <StatGrid>
          <Stat
            label={t('consultationsToday')}
            value={String(dashboard.consultationsToday)}
            testId="tile-consultations"
          />
          <Stat
            label={t('ordersToday')}
            value={String(dashboard.ordersToday)}
            testId="tile-orders"
          />
          <Stat
            label={t('revenueToday')}
            value={rupees(dashboard.revenueToday)}
            testId="tile-revenue"
            tone="success"
          />
          <Stat
            label={t('attentionHeading')}
            value={String(
              dashboard.pendingVerifications +
                dashboard.lowStockCount +
                (dashboard.stuckConsultations ?? 0),
            )}
            hint={t('attentionHint')}
            tone={
              dashboard.pendingVerifications + dashboard.lowStockCount + (dashboard.stuckConsultations ?? 0) >
              0
                ? 'warning'
                : 'success'
            }
          />
        </StatGrid>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,1fr)]">
        <Panel title={t('attentionHeading')} description={t('attentionIntro')}>
          <ul className="divide-y divide-dg-border-subtle">
            <AttentionRow
              href="/admin/doctors?status=pending"
              label={t('pendingVerifications')}
              value={dashboard.pendingVerifications}
              testId="tile-verifications"
              waitingLabel={t('waiting')}
              clearLabel={t('clear')}
            />
            <AttentionRow
              href="/admin/products?lowStock=true"
              label={t('lowStock')}
              value={dashboard.lowStockCount}
              testId="tile-low-stock"
              waitingLabel={t('waiting')}
              clearLabel={t('clear')}
            />
            <AttentionRow
              href="/admin/consultations?stuck=true"
              label={t('stuckCalls')}
              value={dashboard.stuckConsultations ?? 0}
              testId="tile-stuck"
              alarming
              lookNowLabel={t('lookNow')}
              clearLabel={t('clear')}
            />
          </ul>
        </Panel>

        <Panel title={t('shortcutsHeading')}>
          <div className="grid gap-2">
            {shortcuts.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                data-testid={item.testId}
                className="flex items-start gap-3 rounded-xl border border-dg-border-subtle px-3 py-3 transition hover:border-dg-saffron-200 hover:bg-dg-clay-50"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-dg-saffron-50">
                  <item.icon className="h-4 w-4 text-dg-saffron-700" aria-hidden="true" strokeWidth={1.5} />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-dg-ink-900">{item.label}</span>
                  <span className="mt-0.5 block text-xs text-dg-text-muted">{item.hint}</span>
                </span>
              </Link>
            ))}
          </div>
        </Panel>
      </div>
    </main>
  );
}

function AttentionRow({
  href,
  label,
  value,
  testId,
  alarming = false,
  lookNowLabel = 'Look now',
  waitingLabel = 'Waiting',
  clearLabel = 'Clear',
}: {
  href: string;
  label: string;
  value: number;
  testId: string;
  alarming?: boolean;
  lookNowLabel?: string;
  waitingLabel?: string;
  clearLabel?: string;
}): React.ReactElement {
  return (
    <li className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <Link href={href} className="min-w-0 text-sm font-medium text-dg-ink-900 hover:underline">
        {alarming && value > 0 ? (
          <AlertTriangle className="me-1.5 inline h-3.5 w-3.5 text-dg-saffron-600" aria-hidden="true" />
        ) : null}
        {label}
      </Link>
      <div className="flex shrink-0 items-center gap-2">
        <span className="font-display text-xl text-dg-ink-900" data-testid={testId}>
          {value}
        </span>
        {value > 0 ? (
          <Pill tone={alarming ? 'warning' : 'neutral'}>{alarming ? lookNowLabel : waitingLabel}</Pill>
        ) : (
          <Pill tone="success">{clearLabel}</Pill>
        )}
      </div>
    </li>
  );
}

export type { AdminDashboard };
