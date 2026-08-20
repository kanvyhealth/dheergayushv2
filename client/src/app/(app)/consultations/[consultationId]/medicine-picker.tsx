'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Check, Loader2, PackageSearch, X } from 'lucide-react';
import type { Product } from '@dheergayush/client-ts';

import { searchMedicinesAction } from '../../store-actions';

/** How long to wait after the last keystroke before asking the server. */
const DEBOUNCE_MS = 250;

/** Below this, the catalogue would return most of itself. */
const MIN_QUERY = 2;

export interface PickedMedicine {
  productId: string | null;
  name: string;
  form: string | null;
}

/**
 * Finding a medicine in the catalogue while writing a prescription.
 *
 * The point of this component is the **link**, not the convenience. A prescribed
 * medicine that carries a `productId` can be priced, stocked and bought by the patient
 * in two taps; one typed by hand cannot, and until now every prescription on the
 * platform was typed by hand. `prescriptions.medicines[].productId` has existed since
 * phase 7 and nothing ever set it.
 *
 * **Free text stays possible, deliberately.** A Vaidya prescribes what the patient
 * needs, and a platform that could only prescribe what it sells would be a shop with a
 * doctor attached — the schema comment on `productId` says exactly that. So the input
 * is a plain text field that happens to offer catalogue matches; typing something we do
 * not stock is a first-class outcome, not an error state.
 *
 * Searching goes through the existing public catalogue endpoint and its text index.
 * There is no second medicine database.
 */
export function MedicinePicker({
  value,
  onPick,
  index,
}: {
  value: PickedMedicine;
  onPick: (picked: PickedMedicine) => void;
  index: number;
}): React.ReactElement {
  const t = useTranslations('clinical');

  const [query, setQuery] = React.useState(value.name);
  const [results, setResults] = React.useState<Product[]>([]);
  const [open, setOpen] = React.useState(false);
  const [searching, setSearching] = React.useState(false);

  /**
   * Whether the practitioner has typed in this box since it was rendered.
   *
   * Without it there is nothing to search *for*: a prescription loaded from the server
   * arrives with its name already in `value`, and firing a catalogue search on mount
   * would drop a dropdown over a form nobody had touched.
   */
  const [typed, setTyped] = React.useState(false);

  const inputId = `medicine-name-${index}`;
  const listId = `medicine-results-${index}`;

  // Keeps the box in step when the parent resets the form after issuing.
  React.useEffect(() => {
    setQuery(value.name);
  }, [value.name]);

  React.useEffect(() => {
    const trimmed = query.trim();

    /*
      Search only what the practitioner is actually typing.

      This used to skip when `trimmed === value.name`, meaning "already linked and
      unchanged" — but `onChange` calls `onPick` with the new text on every keystroke,
      so `value.name` tracks the box exactly and the condition was true *every time*.
      The effect returned immediately, `results` stayed empty, and the dropdown could
      never open: the whole catalogue picker was dead in the browser while the API
      behind it answered perfectly. Found in browser QA, not by a unit test, because
      every part in isolation was correct.

      The real question is whether this row is already linked to a product whose name
      is still in the box — that is the case with nothing to search for.
    */
    const linkedAndUnchanged = value.productId !== null && trimmed === value.name;

    if (!typed || trimmed.length < MIN_QUERY || linkedAndUnchanged) {
      setResults([]);
      return;
    }

    let cancelled = false;
    setSearching(true);

    const timer = setTimeout(() => {
      void (async () => {
        try {
          const result = await searchMedicinesAction(trimmed);
          if (cancelled) return;

          if (result.ok) {
            setResults(result.data.data.slice(0, 6));
            setOpen(true);
          }
        } finally {
          if (!cancelled) setSearching(false);
        }
      })();
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      setSearching(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, typed]);

  function choose(product: Product): void {
    onPick({ productId: product.id, name: product.name, form: product.form ?? null });
    setQuery(product.name);
    setOpen(false);
    setResults([]);
  }

  function unlink(): void {
    onPick({ productId: null, name: query, form: null });
  }

  return (
    <div className="relative">
      <label htmlFor={inputId} className="text-sm font-medium text-dg-text">
        {t('medicineName')}
      </label>

      <div className="relative mt-1">
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          value={query}
          data-testid="medicine-name"
          placeholder={t('medicineNamePlaceholder')}
          onChange={(event) => {
            setTyped(true);
            setQuery(event.target.value);
            // Editing the text breaks the catalogue link — the name no longer names
            // the product it was linked to, and a stale id would put the wrong medicine
            // in the patient's basket.
            onPick({ productId: null, name: event.target.value, form: null });
          }}
          onFocus={() => results.length > 0 && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          className="h-11 w-full rounded-md border border-dg-border-strong bg-dg-surface-raised px-3 pe-20 text-base text-dg-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus"
        />

        <span className="absolute end-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
          {searching ? (
            <Loader2
              className="h-4 w-4 animate-spin text-dg-text-muted"
              aria-hidden="true"
              strokeWidth={1.5}
            />
          ) : null}
          {value.productId ? (
            <button
              type="button"
              onClick={unlink}
              data-testid="medicine-unlink"
              title={t('unlinkMedicine')}
              className="inline-flex items-center gap-1 rounded-full bg-dg-tulsi-50 px-2 py-0.5 text-xs text-dg-tulsi-700"
            >
              <Check className="h-3 w-3" aria-hidden="true" strokeWidth={2.5} />
              {t('inCatalogue')}
              <X className="h-3 w-3" aria-hidden="true" strokeWidth={2} />
            </button>
          ) : null}
        </span>
      </div>

      {value.productId ? (
        <p className="mt-1 text-xs text-dg-tulsi-700" data-testid="medicine-linked">
          {t('linkedHelp')}
        </p>
      ) : query.trim().length >= MIN_QUERY ? (
        <p className="mt-1 text-xs text-dg-text-muted" data-testid="medicine-unlinked">
          {t('unlinkedHelp')}
        </p>
      ) : null}

      {open && results.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          data-testid="medicine-results"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-dg-border-subtle bg-white shadow-lg"
        >
          {results.map((product) => (
            <li key={product.id} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(product)}
                data-testid="medicine-result"
                className="flex w-full items-start gap-3 px-3 py-2 text-start hover:bg-dg-clay-50"
              >
                <PackageSearch
                  className="mt-0.5 h-4 w-4 shrink-0 text-dg-saffron-600"
                  aria-hidden="true"
                  strokeWidth={1.5}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-dg-ink-900">
                    {product.name}
                  </span>
                  <span className="block text-xs text-dg-text-muted">
                    {product.brand}
                    {product.form ? ` · ${product.form}` : ''} · ₹
                    {(product.price / 100).toFixed(0)}
                    {product.stock > 0 ? '' : ` · ${t('outOfStock')}`}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
