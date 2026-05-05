import { Link, useParams } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { useIncidentDetail } from '@/hooks/useIncidentDetail';
import { SeverityBadge, StatusBadge } from '@/components/incidents/IncidentBadge';
import { SignalList } from '@/components/incidents/SignalList';
import { StatusTransition } from '@/components/incidents/StatusTransition';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { formatDateTime, formatMTTR } from '@/utils/time';

export function IncidentDetailPage() {
  const { id } = useParams({ from: '/incidents/$id/' as const });
  const { data, isLoading, isError, error } = useIncidentDetail(id ?? '');

  return (
    <Layout>
      <Link
        to="/dashboard"
        className="mb-4 inline-flex items-center gap-2 text-sm text-gray-300 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> Back to dashboard
      </Link>

      {isLoading ? (
        <div className="flex items-center gap-2 text-gray-400">
          <LoadingSpinner /> Loading incident…
        </div>
      ) : isError || !data ? (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          {(error as Error)?.message ?? 'Failed to load'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-1">
            <div className="rounded-lg border border-gray-700 bg-gray-800 p-4">
              <SeverityBadge severity={data.workItem.severity} large />
              <h2 className="mt-3 font-mono text-2xl font-bold text-gray-100">
                {data.workItem.componentId}
              </h2>
              <dl className="mt-4 space-y-2 text-sm">
                <Row label="Type" value={data.workItem.componentType} />
                <Row
                  label="Status"
                  value={<StatusBadge status={data.workItem.status} />}
                />
                <Row label="Signals" value={data.workItem.signalCount} />
                <Row label="Started" value={formatDateTime(data.workItem.startTime)} />
                <Row label="MTTR" value={formatMTTR(data.workItem.mttr)} />
              </dl>
            </div>

            <StatusTransition workItem={data.workItem} />

            {data.workItem.rca ? (
              <div className="rounded-lg border border-gray-700 bg-gray-800 p-4 text-sm">
                <h3 className="mb-2 text-sm font-semibold text-gray-100">
                  Root Cause Analysis
                </h3>
                <Row label="Category" value={data.workItem.rca.rootCauseCategory} />
                <Row
                  label="Window"
                  value={`${formatDateTime(data.workItem.rca.incidentStart)} → ${formatDateTime(
                    data.workItem.rca.incidentEnd,
                  )}`}
                />
                <p className="mt-3 text-xs uppercase text-gray-400">Root Cause</p>
                <p className="text-gray-200">{data.workItem.rca.rootCauseDescription}</p>
                <p className="mt-3 text-xs uppercase text-gray-400">Fix Applied</p>
                <p className="text-gray-200">{data.workItem.rca.fixApplied}</p>
                <p className="mt-3 text-xs uppercase text-gray-400">Prevention</p>
                <p className="text-gray-200">{data.workItem.rca.preventionSteps}</p>
              </div>
            ) : data.workItem.status === 'RESOLVED' ? (
              <Link
                to="/incidents/$id/rca"
                params={{ id: data.workItem.id }}
                className="block w-full rounded-md bg-blue-600 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-blue-500"
              >
                Submit RCA to Close
              </Link>
            ) : (
              <div className="rounded-lg border border-yellow-500/40 bg-yellow-500/10 p-3 text-sm text-yellow-300">
                RCA required before closing.
              </div>
            )}
          </div>

          <div className="lg:col-span-2">
            <SignalList signals={data.signals} />
          </div>
        </div>
      )}
    </Layout>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-xs uppercase tracking-wider text-gray-400">{label}</dt>
      <dd className="text-sm text-gray-100">{value}</dd>
    </div>
  );
}
