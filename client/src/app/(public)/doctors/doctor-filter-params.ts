import { DOCTOR_LANGUAGES, DOCTOR_SPECIALISATIONS } from '@/lib/doctor-vocabulary';

/*
  Re-exported rather than redeclared. The filter, the practitioner's profile form and
  the registration form all render these, and a language offered on one and missing
  from another is a doctor nobody can find by the language they speak.
*/
export const SPECIALISATIONS = DOCTOR_SPECIALISATIONS;
export const LANGUAGES = DOCTOR_LANGUAGES;
export const STATES = ['Kerala'] as const;
export const CITIES = ['Kochi', 'Thiruvananthapuram', 'Kozhikode'] as const;
export const FEE_TIERS = ['under500', '500-800', 'over800'] as const;
export const SORTS = ['rating', 'fee_asc', 'fee_desc', 'experience'] as const;

export const FILTER_KEYS = [
  'specialisation',
  'language',
  'state',
  'city',
  'feeTier',
  'sort',
  'availableNow',
] as const;

export type SearchParams = Record<string, string | string[] | undefined>;

export function current(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  return typeof value === 'string' && value ? value : undefined;
}

/** Toggles one facet, preserving the others. Selecting the active value clears it. */
export function hrefFor(params: SearchParams, key: string, value: string): string {
  const next = new URLSearchParams();

  for (const [name, raw] of Object.entries(params)) {
    if (typeof raw === 'string' && raw && name !== key) next.set(name, raw);
  }

  if (current(params, key) !== value) next.set(key, value);

  const query = next.toString();
  return query ? `/doctors?${query}` : '/doctors';
}

/** Removes a single active filter, keeping the rest. */
export function hrefWithout(params: SearchParams, key: string): string {
  const next = new URLSearchParams();

  for (const [name, raw] of Object.entries(params)) {
    if (typeof raw === 'string' && raw && name !== key) next.set(name, raw);
  }

  const query = next.toString();
  return query ? `/doctors?${query}` : '/doctors';
}

export function countFilters(params: SearchParams): number {
  return FILTER_KEYS.filter((key) => current(params, key)).length;
}
