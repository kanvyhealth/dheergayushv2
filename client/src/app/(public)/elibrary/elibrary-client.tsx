'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { BookOpen, ExternalLink, FileText, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { PageHeader } from '@/components/landing/page-header';
import { DocumentReader } from '@/components/elibrary/document-reader';
import {
  ELIB_CATEGORIES,
  ELIB_DOCUMENTS,
  ELIB_NIIMH_REFERENCES,
  ELIB_SOURCES,
  countByCategory,
  elibThumbUrl,
  getCategoryById,
  type ElibDocument,
} from '@/content/elibrary';

function matchesQuery(doc: ElibDocument, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    doc.title.toLowerCase().includes(q) ||
    doc.author.toLowerCase().includes(q) ||
    doc.publisher.toLowerCase().includes(q) ||
    doc.language.toLowerCase().includes(q) ||
    doc.description.toLowerCase().includes(q)
  );
}

export function ElibraryExperience({
  eyebrow,
  heading,
  intro,
}: {
  eyebrow: string;
  heading: string;
  intro: string;
}): React.ReactElement {
  const t = useTranslations('elibrary');
  const [categoryId, setCategoryId] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(ELIB_DOCUMENTS[0]?.id ?? null);

  const filteredDocs = useMemo(() => {
    return ELIB_DOCUMENTS.filter((doc) => {
      const inCategory = categoryId === 'all' || doc.category === categoryId;
      return inCategory && matchesQuery(doc, query);
    });
  }, [categoryId, query]);

  const selectedDoc = useMemo(() => {
    if (selectedId) {
      const match = filteredDocs.find((d) => d.id === selectedId);
      if (match) return match;
    }
    return filteredDocs[0] ?? null;
  }, [filteredDocs, selectedId]);

  function selectCategory(id: string): void {
    const docs = ELIB_DOCUMENTS.filter((doc) => {
      const inCategory = id === 'all' || doc.category === id;
      return inCategory && matchesQuery(doc, query);
    });
    setCategoryId(id);
    setSelectedId(docs[0]?.id ?? null);
  }

  function selectDocument(id: string): void {
    setSelectedId(id);
  }

  const activeCategory = getCategoryById(categoryId === 'all' ? selectedDoc?.category ?? 'all' : categoryId);

  return (
    <>
      <PageHeader eyebrow={eyebrow} heading={heading} intro={intro} headingTestId="elibrary-heading" />

      <div className="dg-shell space-y-8 pb-8 pt-5 md:pb-10 md:pt-6">
        <div className="relative max-w-xl">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-dg-text-muted"
            aria-hidden="true"
            strokeWidth={1.5}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedId(null);
            }}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            data-testid="elibrary-search"
            className="w-full rounded-full border border-dg-border-subtle bg-dg-surface-raised py-2.5 pl-11 pr-4 text-sm text-dg-text shadow-sm outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-dg-border-focus"
          />
        </div>

        <div className="landing-card overflow-hidden">
          <div className="grid lg:grid-cols-[14rem_1fr_17rem]">
            {/* Categories sidebar */}
            <aside
              aria-label={t('categoriesLabel')}
              className="border-b border-dg-border-subtle p-4 lg:border-b-0 lg:border-r"
            >
              <p className="mb-3 hidden text-xs font-medium uppercase tracking-[0.16em] text-dg-text-muted lg:block">
                {t('categoriesLabel')}
              </p>
              <div className="dg-scrollbar-hidden flex gap-2 overflow-x-auto pb-1 lg:max-h-[36rem] lg:flex-col lg:overflow-y-auto lg:pb-0">
                {ELIB_CATEGORIES.map((category) => {
                  const Icon = category.icon;
                  const active = category.id === categoryId;
                  return (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => selectCategory(category.id)}
                      data-testid={`elib-category-${category.id}`}
                      className={`flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-left text-sm transition-colors lg:w-full lg:rounded-lg lg:px-3 lg:py-2.5 ${
                        active
                          ? 'bg-dg-saffron-600 text-white'
                          : 'bg-dg-surface-sunken text-dg-text hover:bg-dg-clay-100 lg:bg-transparent'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={1.5} />
                      <span className="min-w-0 flex-1 truncate">{category.label}</span>
                      <span
                        className={`text-xs tabular-nums ${active ? 'text-white/80' : 'text-dg-text-muted'}`}
                      >
                        {countByCategory(category.id)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Reader */}
            <div className="border-b border-dg-border-subtle lg:border-b-0 lg:border-r">
              {selectedDoc ? (
                <DocumentReader doc={selectedDoc} embedded />
              ) : (
                <p role="status" className="px-6 py-20 text-center text-dg-text-muted">
                  {t('empty')}
                </p>
              )}
            </div>

            {/* Catalog list */}
            <aside aria-label={t('catalogLabel')} className="flex flex-col p-4 md:p-5">
              <p className="mb-1 inline-flex items-center gap-2 text-sm font-medium text-dg-text">
                <BookOpen
                  className="h-4 w-4 text-dg-saffron-600"
                  aria-hidden="true"
                  strokeWidth={1.5}
                />
                {t('catalogLabel')}
              </p>
              {activeCategory && categoryId !== 'all' && activeCategory.subtitle ? (
                <p className="mb-4 text-xs text-dg-text-muted">{activeCategory.subtitle}</p>
              ) : (
                <p className="mb-4 text-xs text-dg-text-muted">{t('readerHint')}</p>
              )}

              {filteredDocs.length === 0 ? (
                <p role="status" className="text-sm text-dg-text-muted">
                  {t('empty')}
                </p>
              ) : (
                <ul className="dg-scrollbar-hidden -mx-2 flex max-h-[32rem] flex-col gap-1 overflow-y-auto px-2">
                  {filteredDocs.map((doc) => {
                    const thumb = elibThumbUrl(doc);
                    const selected = doc.id === selectedDoc?.id;

                    return (
                      <li key={doc.id}>
                        <button
                          type="button"
                          onClick={() => selectDocument(doc.id)}
                          data-testid={`elib-doc-${doc.id}`}
                          className={`flex w-full gap-3 rounded-lg p-2 text-left transition-colors ${
                            selected
                              ? 'bg-dg-saffron-50 ring-1 ring-dg-saffron-200'
                              : 'hover:bg-dg-surface-sunken'
                          }`}
                        >
                          <div
                            className="relative h-14 w-10 shrink-0 overflow-hidden rounded-md bg-dg-ink-900"
                            style={
                              thumb ? undefined : { background: doc.thumbStyle ?? 'var(--dg-manuscript-100)' }
                            }
                          >
                            {thumb ? (
                              <Image
                                src={thumb}
                                alt=""
                                fill
                                sizes="40px"
                                className="object-cover"
                                unoptimized
                              />
                            ) : null}
                            {doc.hasPdf ? (
                              <span className="absolute bottom-0 right-0 bg-dg-saffron-600 px-1 py-0.5 text-[8px] font-medium uppercase text-white">
                                PDF
                              </span>
                            ) : null}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-xs font-medium leading-snug text-dg-text">
                              {doc.title}
                            </p>
                            <p className="mt-1 truncate text-[11px] text-dg-text-muted">{doc.author}</p>
                            <p className="mt-0.5 truncate text-[10px] text-dg-text-muted">
                              {doc.language} · {doc.pages} pp
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>
          </div>
        </div>

        {/* References — compact footer below the main workspace */}
        <div className="grid gap-8 lg:grid-cols-2">
          <section aria-labelledby="elib-niimh-heading">
            <h2
              id="elib-niimh-heading"
              className="font-display text-lg text-dg-ink-900 md:text-xl"
            >
              {t('niimhHeading')}
            </h2>
            <ul className="mt-4 space-y-2">
              {ELIB_NIIMH_REFERENCES.map((ref) => (
                <li key={ref.id}>
                  <Link
                    href={ref.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-start gap-2 rounded-lg border border-dg-border-subtle bg-dg-surface-raised p-3 text-sm transition-colors hover:border-dg-clay-300"
                  >
                    <ExternalLink
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-dg-saffron-600"
                      aria-hidden="true"
                      strokeWidth={1.5}
                    />
                    <div>
                      <p className="font-medium text-dg-text group-hover:text-dg-saffron-700">
                        {ref.title}
                      </p>
                      <p className="mt-0.5 text-xs text-dg-text-muted">{ref.note}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="elib-sources-heading">
            <h2
              id="elib-sources-heading"
              className="font-display text-lg text-dg-ink-900 md:text-xl"
            >
              {t('sourcesHeading')}
            </h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {ELIB_SOURCES.map((source) => (
                <li key={source.url}>
                  <Link
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-dg-border-subtle bg-dg-surface-raised px-3 py-1.5 text-xs text-dg-text transition-colors hover:border-dg-saffron-300 hover:text-dg-saffron-700"
                  >
                    <FileText className="h-3 w-3 text-dg-saffron-600" aria-hidden="true" />
                    {source.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
