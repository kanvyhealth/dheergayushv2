import { getTranslations } from 'next-intl/server';
import type { DoctorList, DoctorSort } from '@dheergayush/client-ts';

import { PageHeader } from '@/components/landing/page-header';
import { serverApi } from '@/lib/api';
import { countFilters } from './doctor-filter-params';
import { DoctorFilters } from './doctor-filters';
import { DoctorPagination, parsePage } from './doctor-pagination';
import { DoctorResults } from './doctor-results';

export const revalidate = 60;

type SearchParams = Record<string, string | string[] | undefined>;

const PAGE_LIMIT = 12;
const SORTS: readonly DoctorSort[] = ['rating', 'fee_asc', 'fee_desc', 'experience'];

function first(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  return typeof value === 'string' && value ? value : undefined;
}

function feeRange(tier: string | undefined): { minFee?: number; maxFee?: number } {
  switch (tier) {
    case 'under500':
      return { maxFee: 49_900 };
    case '500-800':
      return { minFee: 50_000, maxFee: 79_900 };
    case 'over800':
      return { minFee: 80_000 };
    default:
      return {};
  }
}

function parseSort(value: string | undefined): DoctorSort | undefined {
  return value !== undefined && (SORTS as readonly string[]).includes(value)
    ? (value as DoctorSort)
    : undefined;
}

async function loadDoctors(params: SearchParams, page: number): Promise<DoctorList | null> {
  const fee = feeRange(first(params, 'feeTier'));
  const sort = parseSort(first(params, 'sort'));

  try {
    return await serverApi({ timeoutMs: 4_000 }).listPublicDoctors(
      {
        page,
        limit: PAGE_LIMIT,
        ...(first(params, 'specialisation') ? { specialisation: first(params, 'specialisation') } : {}),
        ...(first(params, 'language') ? { language: first(params, 'language') } : {}),
        ...(first(params, 'state') ? { state: first(params, 'state') } : {}),
        ...(first(params, 'city') ? { city: first(params, 'city') } : {}),
        ...(fee.minFee !== undefined ? { minFee: fee.minFee } : {}),
        ...(fee.maxFee !== undefined ? { maxFee: fee.maxFee } : {}),
        ...(first(params, 'availableNow') === 'true' ? { availableNow: true } : {}),
        ...(sort ? { sort } : {}),
      },
      { init: { next: { revalidate: 60, tags: ['public-doctors'] } } },
    );
  } catch {
    return null;
  }
}

export default async function DoctorsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<React.ReactElement> {
  const t = await getTranslations('doctors');
  const params = await searchParams;
  const page = parsePage(params);
  const list = await loadDoctors(params, page);

  return (
    <main id="main">
      <PageHeader eyebrow={t('eyebrow')} heading={t('heading')} intro={t('intro')} />

      <div className="dg-shell py-6 md:py-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
          <aside className="w-full shrink-0 lg:w-[17.5rem] xl:w-80">
            <DoctorFilters params={params} />
          </aside>

          <div className="min-w-0 flex-1">
            {list === null ? (
              <p role="alert" data-testid="doctors-unreachable" className="text-dg-text-muted">
                {t('unreachable')}
              </p>
            ) : (
              <>
                <DoctorResults initial={list} activeFilters={countFilters(params)} />
                <DoctorPagination
                  params={params}
                  page={page}
                  limit={PAGE_LIMIT}
                  total={list.meta.total}
                  labels={{
                    previous: t('pagination.previous'),
                    next: t('pagination.next'),
                  }}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
