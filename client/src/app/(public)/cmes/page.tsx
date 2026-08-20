import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';

import { CmesExperience } from './cmes-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('cmes');
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
  };
}

type SearchParams = Record<string, string | string[] | undefined>;

function first(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  return typeof value === 'string' && value ? value : undefined;
}

export default async function CmesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<React.ReactElement> {
  const t = await getTranslations('cmes');
  const params = await searchParams;

  return (
    <main id="main">
      <Suspense>
        <CmesExperience
          eyebrow={t('eyebrow')}
          heading={t('heading')}
          intro={t('intro')}
          initialParams={{
            topic: first(params, 'topic'),
            v: first(params, 'v'),
          }}
        />
      </Suspense>
    </main>
  );
}
