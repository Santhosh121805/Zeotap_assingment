import { Link, useParams } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { useIncidentDetail } from '@/hooks/useIncidentDetail';
import { RCAForm } from '@/components/rca/RCAForm';
import { SeverityBadge } from '@/components/incidents/IncidentBadge';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';

export function RCAPage() {
  const { id } = useParams({ from: '/incidents/$id/rca' });
  const { data, isLoading, isError, error } = useIncidentDetail(id);

  return (
    <Layout>
      <Link
        to="/incidents/$id"
        params={{ id }}
        className="mb-4 inline-flex items-center gap-2 text-sm text-gray-300 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> Back to incident
      </Link>

      <div className="mx-auto max-w-2xl">
        {isLoading ? (
          <div className="flex items-center gap-2 text-gray-400">
            <LoadingSpinner /> Loading…
          </div>
        ) : isError || !data ? (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
            {(error as Error)?.message ?? 'Failed to load'}
          </div>
        ) : (
          <div className="rounded-lg border border-gray-700 bg-gray-800 p-6">
            <h1 className="text-xl font-bold text-gray-100">Root Cause Analysis</h1>
            <p className="mt-1 text-sm text-gray-400">
              Complete all fields to close this incident
            </p>

            <div className="mt-4 flex items-center justify-between rounded-md border border-gray-700 bg-gray-900 px-3 py-2">
              <span className="font-mono text-sm text-gray-100">
                {data.workItem.componentId}
              </span>
              <SeverityBadge severity={data.workItem.severity} />
            </div>

            <div className="mt-6">
              <RCAForm workItem={data.workItem} />
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
