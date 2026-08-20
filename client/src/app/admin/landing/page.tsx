import { LayoutTemplate } from 'lucide-react';
import type { LandingSectionList } from '@dheergayush/client-ts';

import { PageHeader, Panel } from '@/components/ui/primitives';
import { withFreshSession } from '@/lib/session';
import { SectionEditor } from './section-editor';

export const dynamic = 'force-dynamic';

/** What each configurable surface is, in the admin's terms. */
const SECTION_INFO: Record<string, { title: string; description: string }> = {
  hero: {
    title: 'Hero',
    description: 'The first thing a visitor sees. Media, headline, subheading and the main button.',
  },
  about: {
    title: 'About (Our approach)',
    description:
      'The “ancestral wisdom” panel. Upload a poster here to replace the mortar illustration on the left.',
  },
  essential_consult: {
    title: 'Card — consultations',
    description: 'The first of the three cards under "The essentials".',
  },
  essential_prescription: {
    title: 'Card — prescriptions',
    description: 'The second of the three cards.',
  },
  essential_medicines: {
    title: 'Card — medicines',
    description: 'The third of the three cards.',
  },
  closing: {
    title: 'Closing panel',
    description: 'The final call to action at the bottom of the page.',
  },
};

/**
 * Landing-page content.
 *
 * An **override layer**, not a replacement. Every string on the landing page still has
 * a built-in default in the message files; leaving a field blank here means "use that
 * default". So the CMS changes what somebody wants changed, and translating the site
 * later remains a translation job rather than re-entering every heading in each
 * language.
 *
 * Only these six surfaces are configurable, and deliberately so. Making every element
 * editable would produce a page nobody can reason about and an admin screen nobody can
 * navigate; these are the ones with business value behind them — the hero, the section
 * imagery, and the calls to action.
 */
export default async function AdminLandingPage(): Promise<React.ReactElement> {
  const sections = (await withFreshSession((api) =>
    api.adminListLandingSections({ init: { cache: 'no-store' } }),
  )) as LandingSectionList;

  return (
    <main id="main" className="dg-shell space-y-5 py-6 md:space-y-6 md:py-8">
      <PageHeader
        icon={LayoutTemplate}
        eyebrow="Public site"
        title="Landing page"
        description="Override the imagery and copy on the home page. Anything left blank falls back to the built-in wording."
        testId="landing-heading"
      />

      <div className="grid gap-4">
        {sections.data.map((section) => {
          const info = SECTION_INFO[section.key] ?? {
            title: section.key,
            description: '',
          };

          return (
            <Panel
              key={section.key}
              title={info.title}
              description={info.description}
              testId={`landing-section-${section.key}`}
            >
              <SectionEditor section={section} />
            </Panel>
          );
        })}
      </div>
    </main>
  );
}
