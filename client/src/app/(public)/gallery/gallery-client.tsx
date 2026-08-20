'use client';

import {
  Badge,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  CardTitle,
  Dialog,
  Input,
  Select,
  Spinner,
  Table,
  ToastViewport,
  type ToastMessage,
} from '@dheergayush/ui';
import { useFormatter, useTranslations } from 'next-intl';
import * as React from 'react';

interface ConsultationRow {
  id: string;
  doctor: string;
  status: string;
  tone: 'neutral' | 'success' | 'danger';
  /** Paise. Money is an integer everywhere (CLAUDE.md rule 5). */
  fee: number;
}

/**
 * The gallery body.
 *
 * A client component because Dialog and Toast are stateful, but it still
 * server-renders on first load like every other page — which matters, because this is
 * the page the phase-2 Playwright run measures fonts, contrast and focus on. Those
 * have to be measured on the real app, not on a Storybook that ships to nobody.
 */
export function GalleryBody(): React.ReactElement {
  const t = useTranslations();
  const format = useFormatter();

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [toasts, setToasts] = React.useState<ToastMessage[]>([]);

  // Paise to rupees at the edge, never in the data. `en-IN` gives the lakh grouping
  // an Indian patient expects: ₹1,20,000 rather than ₹120,000.
  const formatFee = (paise: number): string =>
    format.number(paise / 100, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

  const rows: ConsultationRow[] = [
    { id: '1', doctor: 'Dr Anjali Nair', status: t('components.badge.success'), tone: 'success', fee: 49_900 },
    { id: '2', doctor: 'Dr Ramesh Varma', status: t('components.badge.neutral'), tone: 'neutral', fee: 79_900 },
    { id: '3', doctor: 'Dr Meera Pillai', status: t('components.badge.danger'), tone: 'danger', fee: 0 },
  ];

  return (
    <>
      <section aria-labelledby="buttons-heading" className="mt-12">
        <h2 id="buttons-heading" className="font-display text-2xl text-dg-text">
          {t('gallery.buttonsHeading')}
        </h2>
        <p className="mt-2 text-sm text-dg-text-muted">{t('gallery.buttonsIntro')}</p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="primary">{t('components.button.primary')}</Button>
          <Button variant="secondary">{t('components.button.secondary')}</Button>
          <Button variant="ghost">{t('components.button.ghost')}</Button>
          <Button variant="danger">{t('components.button.danger')}</Button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button size="sm">{t('components.button.small')}</Button>
          <Button size="md">{t('components.button.medium')}</Button>
          <Button size="lg">{t('components.button.large')}</Button>
          <Button loading loadingLabel={t('common.loading')}>
            {t('components.button.loading')}
          </Button>
          <Button disabled>{t('components.button.disabled')}</Button>
        </div>
      </section>

      <section aria-labelledby="forms-heading" className="mt-12">
        <h2 id="forms-heading" className="font-display text-2xl text-dg-text">
          {t('gallery.formsHeading')}
        </h2>
        <p className="mt-2 text-sm text-dg-text-muted">{t('gallery.formsIntro')}</p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Input
            label={t('components.field.fullNameLabel')}
            description={t('components.field.fullNameDescription')}
            defaultValue="Anjali Nair"
          />
          <Input
            label={t('components.field.phoneLabel')}
            description={t('components.field.phoneDescription')}
            placeholder={t('components.field.phonePlaceholder')}
            error={t('components.field.phoneError')}
            inputMode="tel"
          />
          <Select
            label={t('components.field.languageLabel')}
            description={t('components.field.languageDescription')}
            defaultValue="en"
          >
            <option value="en">{t('components.field.languageEnglish')}</option>
            <option value="hi">{t('components.field.languageHindi')}</option>
            <option value="ml">{t('components.field.languageMalayalam')}</option>
          </Select>
        </div>
      </section>

      <section aria-labelledby="badges-heading" className="mt-12">
        <h2 id="badges-heading" className="font-display text-2xl text-dg-text">
          {t('gallery.badgesHeading')}
        </h2>
        <p className="mt-2 text-sm text-dg-text-muted">{t('gallery.badgesIntro')}</p>

        <div className="mt-4 flex flex-wrap gap-3">
          <Badge tone="neutral">{t('components.badge.neutral')}</Badge>
          <Badge tone="success">{t('components.badge.success')}</Badge>
          <Badge tone="warning">{t('components.badge.warning')}</Badge>
          <Badge tone="danger">{t('components.badge.danger')}</Badge>
          <Badge tone="brand">{t('components.badge.brand')}</Badge>
        </div>
      </section>

      <section aria-labelledby="cards-heading" className="mt-12">
        <h2 id="cards-heading" className="font-display text-2xl text-dg-text">
          {t('gallery.cardsHeading')}
        </h2>

        <Card className="mt-4 max-w-md">
          <CardHeader>
            <CardTitle as="h3">{t('components.card.title')}</CardTitle>
            {/*
              The AYUSH registration number is on the card by design: it must be
              visible to the patient before the consultation (Telemedicine Practice
              Guidelines 2020, spec Section 8).
            */}
            <p className="text-sm text-dg-text-muted">{t('components.card.subtitle')}</p>
          </CardHeader>
          <CardBody>
            <p className="text-dg-text">{t('components.card.body')}</p>
          </CardBody>
          <CardFooter>
            <Badge tone="success">{t('components.badge.success')}</Badge>
            <Button className="ml-auto" size="sm">
              {t('components.card.action')}
            </Button>
          </CardFooter>
        </Card>
      </section>

      <section aria-labelledby="table-heading" className="mt-12">
        <h2 id="table-heading" className="font-display text-2xl text-dg-text">
          {t('gallery.tableHeading')}
        </h2>

        <div className="mt-4">
          <Table<ConsultationRow>
            caption={t('components.table.caption')}
            rows={rows}
            rowKey={(row) => row.id}
            emptyMessage={t('components.table.empty')}
            columns={[
              {
                key: 'doctor',
                header: t('components.table.columnDoctor'),
                render: (row) => row.doctor,
              },
              {
                key: 'status',
                header: t('components.table.columnStatus'),
                render: (row) => <Badge tone={row.tone}>{row.status}</Badge>,
              },
              {
                key: 'fee',
                header: t('components.table.columnFee'),
                align: 'end',
                render: (row) => formatFee(row.fee),
              },
            ]}
          />
        </div>
      </section>

      <section aria-labelledby="dialog-heading" className="mt-12">
        <h2 id="dialog-heading" className="font-display text-2xl text-dg-text">
          {t('gallery.dialogHeading')}
        </h2>

        <div className="mt-4">
          <Button variant="ghost" data-testid="open-dialog" onClick={() => setDialogOpen(true)}>
            {t('components.dialog.trigger')}
          </Button>
        </div>

        <Dialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          title={t('components.dialog.title')}
          description={t('components.dialog.description')}
          footer={
            <Button data-testid="dialog-acknowledge" onClick={() => setDialogOpen(false)}>
              {t('components.dialog.acknowledge')}
            </Button>
          }
        >
          <p className="text-dg-text">{t('components.dialog.body')}</p>
        </Dialog>
      </section>

      <section aria-labelledby="toast-heading" className="mt-12">
        <h2 id="toast-heading" className="font-display text-2xl text-dg-text">
          {t('gallery.toastHeading')}
        </h2>

        <div className="mt-4">
          <Button
            variant="ghost"
            data-testid="show-toasts"
            onClick={() =>
              setToasts([
                {
                  id: 'info',
                  tone: 'info',
                  title: t('components.toast.infoTitle'),
                  body: t('components.toast.infoBody'),
                },
                {
                  id: 'success',
                  tone: 'success',
                  title: t('components.toast.successTitle'),
                  body: t('components.toast.successBody'),
                },
                {
                  id: 'danger',
                  tone: 'danger',
                  title: t('components.toast.dangerTitle'),
                  body: t('components.toast.dangerBody'),
                },
              ])
            }
          >
            {t('components.toast.trigger')}
          </Button>
        </div>

        <ToastViewport
          toasts={toasts}
          onDismiss={(id) => setToasts((current) => current.filter((toast) => toast.id !== id))}
        />
      </section>

      <section aria-labelledby="spinner-heading" className="mt-12">
        <h2 id="spinner-heading" className="font-display text-2xl text-dg-text">
          {t('gallery.spinnerHeading')}
        </h2>

        <div className="mt-4 flex items-center gap-6 text-dg-text">
          <Spinner size="sm" label={t('components.spinner.label')} />
          <Spinner size="md" label={t('components.spinner.label')} />
          <Spinner size="lg" label={t('components.spinner.label')} />
        </div>
      </section>
    </>
  );
}
