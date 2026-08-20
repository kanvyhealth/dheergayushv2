'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ExternalLink, FileDown } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { elibEmbedUrl, type ElibDocument } from '@/content/elibrary';

export function DocumentReader({
  doc,
  embedded = false,
}: {
  doc: ElibDocument;
  embedded?: boolean;
}): React.ReactElement {
  const t = useTranslations('elibrary');
  const [loaded, setLoaded] = useState(false);
  const embedUrl = elibEmbedUrl(doc);

  const content = (
    <>
      <div className="relative aspect-[4/3] w-full bg-dg-ink-900 lg:aspect-video">
        {!loaded && embedUrl ? (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-dg-manuscript-200">
            {t('readerLoading')}
          </div>
        ) : null}
        {embedUrl ? (
          <iframe
            key={doc.id}
            title={doc.title}
            src={embedUrl}
            className="absolute inset-0 h-full w-full"
            sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
            onLoad={() => setLoaded(true)}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-dg-manuscript-200">
            {t('readerUnavailable')}
          </div>
        )}
      </div>

      <div className={`border-t border-dg-border-subtle ${embedded ? 'p-4 md:p-5' : 'p-5 md:p-6'}`}>
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-dg-saffron-700">
          {doc.standard ?? doc.sourceLabel}
        </p>
        <h2 className="font-display mt-2 text-lg leading-snug text-dg-ink-900 md:text-xl">
          {doc.title}
        </h2>
        <dl className="mt-3 grid gap-1.5 text-sm text-dg-text-muted sm:grid-cols-2">
          <div>
            <dt className="sr-only">{t('author')}</dt>
            <dd>{doc.author}</dd>
          </div>
          <div>
            <dt className="sr-only">{t('publisher')}</dt>
            <dd>
              {doc.publisher} · {doc.year}
            </dd>
          </div>
          <div>
            <dt className="sr-only">{t('language')}</dt>
            <dd>{doc.language}</dd>
          </div>
          <div>
            <dt className="sr-only">{t('pages')}</dt>
            <dd>{doc.pages}</dd>
          </div>
        </dl>
        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-dg-text-muted">
          {doc.description}
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href={doc.readUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="landing-outline-btn min-h-touch px-4 text-xs"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={1.5} />
            {t('openExternal')}
          </Link>
          {doc.downloadUrl ? (
            <Link
              href={doc.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="landing-solid-btn min-h-touch px-4 text-xs"
            >
              <FileDown className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={1.5} />
              {t('downloadPdf')}
            </Link>
          ) : null}
        </div>
      </div>
    </>
  );

  if (embedded) {
    return (
      <section id="elibrary-reader" aria-label={t('readerLabel')} data-testid="elibrary-reader">
        {content}
      </section>
    );
  }

  return (
    <section
      id="elibrary-reader"
      aria-label={t('readerLabel')}
      className="landing-card overflow-hidden"
      data-testid="elibrary-reader"
    >
      {content}
    </section>
  );
}
