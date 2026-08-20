import { getTranslations } from 'next-intl/server';
import type { CurrentUser } from '@dheergayush/client-ts';

import { NotificationBell } from '@/app/(app)/notification-bell';
import { ReminderAlertListener } from '@/components/reminder-alert-listener';
import { AppNavLink } from '@/components/app-nav-link';
import { BrandLogo } from '@/components/brand-logo';
import { DoctorUserMenu } from '@/components/doctor-user-menu';
import { SiteFooter } from '@/components/site-footer';
import { isKnownSpecialisation } from '@/lib/doctor-vocabulary';

export async function AppShell({
  current,
  children,
}: {
  current: CurrentUser;
  children: React.ReactNode;
}): Promise<React.ReactElement> {
  const t = await getTranslations('nav');
  const tDoctors = await getTranslations('doctors');
  const isDoctor = current.user.role === 'doctor';
  const brandHref = isDoctor ? '/doctor' : '/home';

  const specialty =
    isDoctor && current.doctorProfile?.specialisations[0]
      ? formatSpecialisation(current.doctorProfile.specialisations[0], tDoctors)
      : null;

  const doctorNav = (
    <>
      <AppNavLink href="/doctor" label={t('doctorDashboard')} testId="nav-doctor" />
      {/*
        Patients and Earnings sit next to the dashboard rather than behind it. They are
        the two questions a practitioner opens this app to answer — "who am I seeing"
        and "what have I made" — and both were previously unreachable from anywhere.
      */}
      <AppNavLink
        href="/doctor/patients"
        label={t('patients')}
        testId="nav-patients"
        match="prefix"
      />
      <AppNavLink
        href="/doctor/earnings"
        label={t('earnings')}
        testId="nav-earnings"
        match="prefix"
      />
      <AppNavLink
        href="/doctor/availability"
        label={t('availability')}
        testId="nav-availability"
        match="prefix"
      />
      <AppNavLink
        href="/doctor/profile"
        label={t('practice')}
        testId="nav-practice"
        match="prefix"
      />
    </>
  );

  const patientNav = (
    <>
      <AppNavLink href="/home" label={t('home')} testId="nav-home" />
      <AppNavLink href="/doctors" label={t('findDoctor')} testId="nav-doctors" />
      <AppNavLink href="/store" label={t('store')} testId="nav-store" />
      <AppNavLink href="/reminders" label={t('reminders')} testId="nav-reminders" />
      <AppNavLink href="/records" label={t('records')} testId="nav-records" />
      <AppNavLink href="/profile" label={t('profile')} testId="nav-profile" match="prefix" />
    </>
  );

  return (
    <div className="flex min-h-screen flex-col bg-dg-surface">
      <header className="landing-header sticky top-0 z-[var(--dg-z-sticky)] border-b border-dg-border-subtle bg-dg-surface-raised/95 backdrop-blur-sm">
        <nav aria-label={t('primary')} className="dg-shell py-3 md:py-4">
          <div className="grid grid-cols-[auto_1fr_auto] items-center gap-4">
            <BrandLogo href={brandHref} size="sm" className="md:hidden" />
            <BrandLogo href={brandHref} size="md" className="hidden md:inline-flex" />

            <div className="hidden items-center justify-center gap-x-8 lg:flex">
              {isDoctor ? doctorNav : patientNav}
            </div>

            <div className="flex items-center justify-end gap-2 sm:gap-3">
              <NotificationBell iconOnly={isDoctor} />

              <span
                aria-hidden="true"
                className="hidden h-6 w-px bg-dg-border-subtle sm:block"
              />
              <DoctorUserMenu
                name={current.user.name}
                specialty={isDoctor ? specialty : null}
                showBasket={!isDoctor}
              />
            </div>
          </div>

          <div className="dg-scrollbar-hidden mt-3 flex gap-5 overflow-x-auto lg:hidden">
            {isDoctor ? doctorNav : patientNav}
          </div>
        </nav>
      </header>

      <div className="flex-1">{children}</div>

      {!isDoctor ? <ReminderAlertListener /> : null}
      <SiteFooter />
    </div>
  );
}


function formatSpecialisation(
  value: string,
  t: Awaited<ReturnType<typeof getTranslations<'doctors'>>>,
): string {
  if (isKnownSpecialisation(value)) {
    return t(`specialisation.${value}` as 'specialisation.panchakarma');
  }
  return value.replace(/_/g, ' ');
}
