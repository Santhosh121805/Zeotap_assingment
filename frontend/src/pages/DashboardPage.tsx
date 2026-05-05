import { useMemo } from 'react';
import { Layout } from '@/components/layout/Layout';
import { IncidentTable } from '@/components/incidents/IncidentTable';
import { useIncidents } from '@/hooks/useIncidents';
import { formatMTTR } from '@/utils/time';

function StatCard({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  tone?: 'default' | 'red' | 'orange' | 'yellow';
}) {
  const tones: Record<string, string> = {
    default: 'border-gray-700 bg-gray-800 text-gray-100',
    red: 'border-red-500/40 bg-red-500/10 text-red-300',
    orange: 'border-orange-500/40 bg-orange-500/10 text-orange-300',
    yellow: 'border-yellow-500/40 bg-yellow-500/10 text-yellow-300',
  };
  return (
    <div className={`rounded-lg border p-4 ${tones[tone]}`}>
      <p className="text-xs uppercase tracking-wider opacity-80">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </div>
  );
}

export function DashboardPage() {
  const { data, isLoading, isError, error } = useIncidents();
  const incidents = data ?? [];

  const stats = useMemo(() => {
    const active = incidents.filter((i) => i.status !== 'CLOSED');
    const p0 = active.filter((i) => i.severity === 'P0').length;
    const p1 = active.filter((i) => i.severity === 'P1').length;
    const p2 = active.filter((i) => i.severity === 'P2').length;
    const mttrs = incidents.map((i) => i.mttr).filter((v): v is number => typeof v === 'number');
    const avg = mttrs.length ? mttrs.reduce((a, b) => a + b, 0) / mttrs.length : undefined;
    return { total: active.length, p0, p1, p2, avg };
  }, [incidents]);

  return (
    <Layout>
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          <StatCard label="Total Active" value={stats.total} />
          <StatCard label="P0 Critical" value={stats.p0} tone="red" />
          <StatCard label="P1 High" value={stats.p1} tone="orange" />
          <StatCard label="P2 Medium" value={stats.p2} tone="yellow" />
          <StatCard label="Avg MTTR" value={formatMTTR(stats.avg)} />
        </div>

        {isError ? (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
            Failed to load incidents: {(error as Error)?.message}
          </div>
        ) : (
          <IncidentTable incidents={incidents} loading={isLoading} />
        )}
      </div>
    </Layout>
  );
}
