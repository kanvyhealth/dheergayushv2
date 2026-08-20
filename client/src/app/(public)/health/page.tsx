import type { HealthReport } from '@dheergayush/client-ts';
import { Badge, Card, CardBody, CardHeader, CardTitle } from '@dheergayush/ui';
import { getTranslations } from 'next-intl/server';

import { ApiError, NetworkError, serverApi } from '@/lib/api';

// Server-rendered on every request. `force-dynamic` because Next would otherwise
// pre-render this at build time and serve a status frozen at deploy.
export const dynamic = 'force-dynamic';

type LoadResult = { ok: true; report: HealthReport } | { ok: false; reason: string };

function isHealthReport(value: unknown): value is HealthReport {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate['status'] === 'string' && typeof candidate['mongo'] === 'string';
}

/**
 * `GET /health` answers 503 with the *same* report body when a dependency is down —
 * saying *which* one is the entire point of a status page. The generated client
 * throws on any non-2xx, so the report is recovered from the error's payload rather
 * than thrown away. A truly unreachable API has no report to show, and that is a
 * normal state to render here rather than a crash.
 */
async function loadReport(): Promise<LoadResult> {
  try {
    const report = await serverApi({ timeoutMs: 5_000 }).getHealth({
      init: { cache: 'no-store' },
    });
    return { ok: true, report };
  } catch (error) {
    if (error instanceof ApiError) {
      if (isHealthReport(error.payload)) return { ok: true, report: error.payload };
      // The code, not the message — the message is free to change, the code is not.
      return { ok: false, reason: error.code };
    }
    if (error instanceof NetworkError) return { ok: false, reason: error.message };
    throw error;
  }
}

function StatusRow({
  label,
  value,
  testId,
}: {
  label: string;
  value: string;
  testId: string;
}): React.ReactElement {
  const healthy = value === 'connected' || value === 'ok';

  return (
    <div className="flex items-center justify-between border-b border-dg-border-subtle py-3 last:border-b-0">
      <span className="text-sm font-medium text-dg-text">{label}</span>
      {/*
        `data-status` as well as the text: the phase-1 e2e check reads the raw HTML to
        prove the page is server-rendered rather than hydrated on the client.
      */}
      <span data-testid={testId} data-status={value}>
        <Badge tone={healthy ? 'success' : 'danger'}>{value}</Badge>
      </span>
    </div>
  );
}

export default async function HealthPage(): Promise<React.ReactElement> {
  const t = await getTranslations('health');
  const result = await loadReport();

  return (
    <main id="main" className="dg-shell py-16">
      <h1 className="font-display text-3xl text-dg-text">{t('heading')}</h1>
      <p className="mt-2 text-sm text-dg-text-muted">{t('subheading')}</p>

      {result.ok ? (
        <Card className="mt-8" data-testid="health-report">
          <CardBody>
            <StatusRow label={t('overall')} value={result.report.status} testId="health-status" />
            <StatusRow label={t('mongo')} value={result.report.mongo} testId="health-mongo" />
            <StatusRow label={t('redis')} value={result.report.redis} testId="health-redis" />
            <StatusRow label={t('version')} value={result.report.version} testId="health-version" />
          </CardBody>
        </Card>
      ) : (
        <Card className="mt-8" data-testid="health-unreachable">
          <CardHeader>
            <CardTitle as="h2">{t('unreachable')}</CardTitle>
            <p className="text-sm text-dg-text-muted">{result.reason}</p>
          </CardHeader>
          <CardBody>
            <p className="text-sm text-dg-text-muted">{t('unreachableHelp')}</p>
          </CardBody>
        </Card>
      )}
    </main>
  );
}
