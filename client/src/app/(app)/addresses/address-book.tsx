'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Badge, Button, Card, CardBody, CardHeader, CardTitle, Input } from '@dheergayush/ui';
import type { Address, AddressInput } from '@dheergayush/client-ts';

import {
  createAddressAction,
  deleteAddressAction,
  setDefaultAddressAction,
} from './actions';

const PINCODE_PATTERN = /^\d{6}$/;

/**
 * The address book.
 *
 * "Exactly one default" is deliberately *not* computed here. The API's schema hook
 * settles it on every write, and this list just renders whatever came back — so a
 * Flutter client, an admin tool and this screen cannot disagree about the rule
 * (CLAUDE.md rule 1). The e2e spec asserts the invariant against the rendered list
 * precisely because the client is the wrong place to enforce it.
 */
export function AddressBook({
  addresses,
  embedded = false,
}: {
  addresses: Address[];
  embedded?: boolean;
}): React.ReactElement {
  const t = useTranslations('addresses');
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function mutate(id: string, call: () => Promise<{ ok: boolean }>): Promise<void> {
    setError(null);
    setBusyId(id);
    try {
      const result = await call();
      if (!result.ok) {
        setError(t('errors.saveFailed'));
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <ul className={`flex flex-col gap-4 ${embedded ? '' : 'mt-8'}`} data-testid="address-list">
        {addresses.length === 0 ? (
          <li className="text-sm text-dg-text-muted" data-testid="address-empty">
            {t('empty')}
          </li>
        ) : null}

        {addresses.map((address) => (
          <li key={address.id}>
            <Card data-testid="address-card" data-default={address.isDefault}>
              <CardBody>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-dg-text">
                      {address.label}{' '}
                      {address.isDefault ? (
                        <span data-testid="default-badge">
                          <Badge tone="success">{t('defaultBadge')}</Badge>
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-1 text-sm text-dg-text-muted">
                      {[address.line1, address.line2, address.city, address.state]
                        .filter(Boolean)
                        .join(', ')}{' '}
                      — {address.pincode}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    {address.isDefault ? null : (
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={busyId === address.id}
                        data-testid={`make-default-${address.label}`}
                        onClick={() =>
                          void mutate(address.id, () => setDefaultAddressAction(address))
                        }
                      >
                        {t('makeDefault')}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={busyId === address.id}
                      data-testid={`delete-${address.label}`}
                      onClick={() =>
                        void mutate(address.id, () => deleteAddressAction(address.id))
                      }
                    >
                      {t('delete')}
                    </Button>
                  </div>
                </div>
              </CardBody>
            </Card>
          </li>
        ))}
      </ul>

      {error ? (
        <p role="alert" data-testid="address-error" className="mt-4 text-sm font-medium text-dg-danger">
          {error}
        </p>
      ) : null}

      <NewAddressForm embedded={embedded} onSaved={() => router.refresh()} onError={setError} />
    </>
  );
}

function NewAddressForm({
  embedded = false,
  onSaved,
  onError,
}: {
  embedded?: boolean;
  onSaved: () => void;
  onError: (message: string | null) => void;
}): React.ReactElement {
  const t = useTranslations('addresses');
  const [form, setForm] = React.useState<AddressInput>(emptyAddress());
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  function field(key: keyof AddressInput) {
    return (event: React.ChangeEvent<HTMLInputElement>): void => {
      setForm((current) => ({ ...current, [key]: event.target.value }));
    };
  }

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    onError(null);
    setFieldError(null);

    if (!PINCODE_PATTERN.test(form.pincode)) {
      setFieldError(t('errors.pincode'));
      return;
    }

    setPending(true);
    try {
      const result = await createAddressAction({ ...form, line2: form.line2 || null });
      if (!result.ok) {
        onError(t('errors.saveFailed'));
        return;
      }
      setForm(emptyAddress());
      onSaved();
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className={embedded ? 'mt-6 border-dg-border-subtle shadow-none' : 'mt-8'}>
      <CardHeader>
        <CardTitle as="h2">{t('addHeading')}</CardTitle>
      </CardHeader>
      <CardBody>
        <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
          <Input
            label={t('labelLabel')}
            description={t('labelHelp')}
            required
            value={form.label}
            data-testid="address-label"
            onChange={field('label')}
          />
          <Input
            label={t('line1Label')}
            required
            autoComplete="address-line1"
            value={form.line1}
            data-testid="address-line1"
            onChange={field('line1')}
          />
          <Input
            label={t('line2Label')}
            autoComplete="address-line2"
            value={form.line2 ?? ''}
            data-testid="address-line2"
            onChange={field('line2')}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label={t('cityLabel')}
              required
              autoComplete="address-level2"
              value={form.city}
              data-testid="address-city"
              onChange={field('city')}
            />
            <Input
              label={t('stateLabel')}
              required
              autoComplete="address-level1"
              value={form.state}
              data-testid="address-state"
              onChange={field('state')}
            />
            <Input
              label={t('pincodeLabel')}
              required
              inputMode="numeric"
              maxLength={6}
              autoComplete="postal-code"
              value={form.pincode}
              error={fieldError ?? undefined}
              data-testid="address-pincode"
              onChange={field('pincode')}
            />
          </div>

          <div>
            <Button type="submit" loading={pending} data-testid="address-save">
              {t('add')}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

function emptyAddress(): AddressInput {
  return { label: '', line1: '', line2: '', city: '', state: '', pincode: '' };
}
