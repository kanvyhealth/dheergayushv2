import type { ReactNode } from 'react';

import { PageHeader } from '@/components/landing/page-header';
import { ORGANISATION } from '@/lib/site';

export function LegalPage({
  heading,
  intro,
  headingTestId,
  children,
}: {
  heading: string;
  intro: string;
  headingTestId: string;
  children: ReactNode;
}): React.ReactElement {
  return (
    <main id="main">
      <PageHeader eyebrow={ORGANISATION.legalName} heading={heading} intro={intro} headingTestId={headingTestId} />
      <div className="dg-shell-narrow space-y-5 py-10 text-sm leading-relaxed text-dg-text md:py-12">
        {children}
        <address className="not-italic text-dg-text-muted">
          {ORGANISATION.legalName}
          <br />
          {ORGANISATION.registeredAddress}
          <br />
          {ORGANISATION.supportEmail} · {ORGANISATION.supportPhone}
        </address>
      </div>
    </main>
  );
}
