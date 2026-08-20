import { Card, CardBody, CardHeader, CardTitle } from '@dheergayush/ui';

import { withFreshSession } from '@/lib/session';
import { ORGANISATION } from '@/lib/site';
import { SettingsForm } from './settings-form';

export const dynamic = 'force-dynamic';

export default async function AdminSettingsPage(): Promise<React.ReactElement> {
  const settings = await withFreshSession((api) =>
    api.getAdminSettings({ init: { cache: 'no-store' } }),
  );

  return (
    <main id="main" className="dg-shell-narrow py-10">
      <h1 className="font-display text-3xl text-dg-text">Settings</h1>
      <p className="mt-2 text-sm text-dg-text-muted">
        Business decisions, not deployment configuration. Changing anything here takes
        effect within a minute and needs no deploy.
      </p>

      <div className="mt-8">
        <SettingsForm settings={settings} />
      </div>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle as="h2">Emergency disclaimer</CardTitle>
        </CardHeader>
        <CardBody>
          {/*
            Shown, not editable, and the reason is on the page rather than only in a
            comment. Somebody who came here to change it deserves to be told why they
            cannot, or they will go looking for another way.
          */}
          <p className="text-dg-text" data-testid="emergency-disclaimer">
            {settings.emergencyDisclaimer}
          </p>
          <p className="mt-3 text-sm text-dg-text-muted">
            Not editable here. This is regulatory copy under the Telemedicine Practice
            Guidelines 2020 and it is translated with the rest of the interface, so
            changing it is a reviewed code change rather than a text box.
          </p>
        </CardBody>
      </Card>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle as="h2">Registered office</CardTitle>
        </CardHeader>
        <CardBody>
          <p className="font-medium text-dg-text">{ORGANISATION.legalName}</p>
          <p className="mt-2 text-sm text-dg-text-muted">{ORGANISATION.registeredAddress}</p>
          <p className="mt-3 text-sm text-dg-text-muted">
            Shown on invoices and the public footer. Support phone and email above are
            the contacts patients see.
          </p>
        </CardBody>
      </Card>
    </main>
  );
}
