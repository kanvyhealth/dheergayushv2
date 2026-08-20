'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUpDown,
  Building2,
  CalendarCheck,
  IndianRupee,
  Languages,
  Leaf,
  MapPin,
  SlidersHorizontal,
} from 'lucide-react';

import { countFilters, current, hrefFor, type SearchParams } from './doctor-filter-params';

type FilterOption = { value: string; label: string };

type FilterConfig = {
  name: string;
  label: string;
  icon: FilterIconName;
  options: FilterOption[];
};

type FilterIconName = 'leaf' | 'languages' | 'mapPin' | 'building' | 'rupee' | 'sort';

const FILTER_ICONS: Record<
  FilterIconName,
  React.ComponentType<{ className?: string; 'aria-hidden'?: boolean; strokeWidth?: number }>
> = {
  leaf: Leaf,
  languages: Languages,
  mapPin: MapPin,
  building: Building2,
  rupee: IndianRupee,
  sort: ArrowUpDown,
};

export function DoctorFiltersBar({
  params,
  filters,
  labels,
}: {
  params: SearchParams;
  filters: FilterConfig[];
  labels: {
    heading: string;
    any: string;
    clear: string;
    availableNow: string;
  };
}): React.ReactElement {
  const router = useRouter();
  const availableNow = current(params, 'availableNow') === 'true';
  const hasFilters = countFilters(params) > 0;

  function onSelectChange(name: string, value: string): void {
    router.push(hrefFor(params, name, value));
  }

  function onClearFilter(name: string): void {
    const next = new URLSearchParams();
    for (const [key, raw] of Object.entries(params)) {
      if (typeof raw === 'string' && raw && key !== name) next.set(key, raw);
    }
    const query = next.toString();
    router.push(query ? `/doctors?${query}` : '/doctors');
  }

  return (
    <div
      className="landing-card sticky top-[calc(var(--dg-z-sticky)+4.5rem)] overflow-hidden border-dg-border-subtle shadow-sm lg:top-24"
      data-testid="doctor-filters"
    >
      <div className="flex items-center justify-between gap-3 border-b border-dg-border-subtle bg-dg-clay-50/90 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal
            className="h-4 w-4 shrink-0 text-dg-saffron-600"
            aria-hidden="true"
            strokeWidth={1.5}
          />
          <p className="text-sm font-semibold text-dg-ink-900">{labels.heading}</p>
        </div>
        {hasFilters ? (
          <Link
            href="/doctors"
            data-testid="clear-filters"
            className="shrink-0 text-xs font-semibold text-dg-saffron-600 underline-offset-2 hover:underline"
          >
            {labels.clear}
          </Link>
        ) : null}
      </div>

      <div className="space-y-4 px-4 py-5">
        {filters.map((filter) => (
          <FilterSelect
            key={filter.name}
            name={filter.name}
            label={filter.label}
            icon={filter.icon}
            value={current(params, filter.name) ?? ''}
            anyLabel={labels.any}
            options={filter.options}
            onChange={(value) => onSelectChange(filter.name, value)}
            onClear={() => onClearFilter(filter.name)}
          />
        ))}

        <Link
          href={hrefFor(params, 'availableNow', 'true')}
          data-testid="facet-availableNow-true"
          aria-current={availableNow ? 'true' : undefined}
          className={[
            'mt-2 flex min-h-touch w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold transition',
            'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus',
            availableNow
              ? 'bg-dg-tulsi-700 text-white shadow-sm'
              : 'bg-dg-tulsi-700 text-white hover:bg-dg-tulsi-800',
          ].join(' ')}
        >
          <CalendarCheck className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
          {labels.availableNow}
        </Link>
      </div>
    </div>
  );
}

function FilterSelect({
  name,
  label,
  icon,
  value,
  anyLabel,
  options,
  onChange,
  onClear,
}: {
  name: string;
  label: string;
  icon: FilterIconName;
  value: string;
  anyLabel: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  onClear: () => void;
}): React.ReactElement {
  const id = `filter-${name}`;
  const Icon = FILTER_ICONS[icon];

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-dg-text-muted">
        {label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-dg-saffron-600">
          <Icon className="h-4 w-4" aria-hidden={true} strokeWidth={1.5} />
        </span>
        <select
          id={id}
          name={name}
          value={value}
          data-testid={`filter-${name}`}
          onChange={(event) => {
            const next = event.target.value;
            if (!next) {
              onClear();
              return;
            }
            onChange(next);
          }}
          className="w-full appearance-none rounded-lg border border-dg-border-subtle bg-white py-2.5 pl-10 pr-9 text-sm text-dg-ink-900 outline-none transition focus:border-dg-saffron-400 focus:ring-2 focus:ring-dg-saffron-100"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%233C3C3C' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`,
            backgroundRepeat: 'no-repeat',
            backgroundPosition: 'right 0.65rem center',
            backgroundSize: '1rem',
          }}
        >
          <option value="">{anyLabel}</option>
          {options.map((option) => (
            <option
              key={option.value}
              value={option.value}
              data-testid={`facet-${name}-${option.value}`}
            >
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
