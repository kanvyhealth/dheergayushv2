import { getTranslations } from 'next-intl/server';

import {
  CITIES,
  FEE_TIERS,
  LANGUAGES,
  SORTS,
  SPECIALISATIONS,
  STATES,
  type SearchParams,
} from './doctor-filter-params';
import { DoctorFiltersBar } from './doctor-filters-bar';

export async function DoctorFilters({
  params,
}: {
  params: SearchParams;
}): Promise<React.ReactElement> {
  const t = await getTranslations('doctors');

  return (
    <DoctorFiltersBar
      params={params}
      labels={{
        heading: t('filters.heading'),
        any: t('filters.any'),
        clear: t('filters.resetAll'),
        availableNow: t('filters.availableNow'),
      }}
      filters={[
        {
          name: 'specialisation',
          label: t('filters.specialisation'),
          icon: 'leaf',
          options: SPECIALISATIONS.map((value) => ({
            value,
            label: t(`specialisation.${value}`),
          })),
        },
        {
          name: 'language',
          label: t('filters.language'),
          icon: 'languages',
          options: LANGUAGES.map((value) => ({ value, label: t(`language.${value}`) })),
        },
        {
          name: 'state',
          label: t('filters.state'),
          icon: 'mapPin',
          options: STATES.map((value) => ({ value, label: value })),
        },
        {
          name: 'city',
          label: t('filters.city'),
          icon: 'building',
          options: CITIES.map((value) => ({ value, label: value })),
        },
        {
          name: 'feeTier',
          label: t('filters.fee'),
          icon: 'rupee',
          options: FEE_TIERS.map((value) => ({
            value,
            label: t(`filters.feeTier.${value}`),
          })),
        },
        {
          name: 'sort',
          label: t('filters.sort'),
          icon: 'sort',
          options: SORTS.map((value) => ({ value, label: t(`filters.sortOption.${value}`) })),
        },
      ]}
    />
  );
}
