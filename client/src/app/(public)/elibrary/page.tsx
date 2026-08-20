import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';

import { ElibraryExperience } from './elibrary-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('elibrary');
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
  };
}

export default async function ElibraryPage(): Promise<React.ReactElement> {
  const t = await getTranslations('elibrary');

  return (
    <main id="main">
      <Suspense>
        <ElibraryExperience eyebrow={t('eyebrow')} heading={t('heading')} intro={t('intro')} />
      </Suspense>
    </main>
  );
}
