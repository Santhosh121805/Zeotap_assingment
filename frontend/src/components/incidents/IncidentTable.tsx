import { Link } from '@tanstack/react-router';
import type { WorkItem } from '@/types';
import { severityRank } from '@/utils/severity';
import { SeverityBadge, StatusBadge } from './IncidentBadge';
import { formatMTTR, timeOpen } from '@/utils/time';
import { EmptyState } from '@/components/shared/EmptyState';

export function IncidentTable({
  incidents,
  loading,
}: {
  incidents: WorkItem[];
  loading: boolean;
}) {
  const sorted = [...incidents].sort((a, b) => {
    const s = severityRank[a.severity] - severityRank[b.severity];
    if (s !== 0) return s;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return (
    <div className="overflow-hidden rounded-lg border border-gray-700 bg-gray-800">
      <table className="min-w-full divide-y divide-gray-700">
        <thead className="bg-gray-800/80">
          <tr className="text-left text-xs uppercase tracking-wider text-gray-400">
            <th className="px-4 py-3">Severity</th>
            <th className="px-4 py-3">Component ID</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Signals</th>
            <th className="px-4 py-3">Time Open</th>
            <th className="px-4 py-3">MTTR</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-700">
          {loading
            ? Array.from({ length: 6 }).map((_, i) => (
                <tr key={`skeleton-${i}`} className="animate-pulse">
                  {Array.from({ length: 8 }).map((_, j) => (
                    <td key={`skeleton-${i}-${j}`} className="px-4 py-4">
                      <div className="h-4 w-full rounded bg-gray-700/60" />
                    </td>
                  ))}
                </tr>
              ))
            : sorted.length === 0
              ? (
                  <tr>
                    <td colSpan={8}>
                      <EmptyState />
                    </td>
                  </tr>
                )
              : sorted.map((it) => (
                  <tr
                    key={it.id}
                    className="cursor-pointer text-sm text-gray-100 transition-colors hover:bg-gray-700/40"
                  >
                    <td className="px-4 py-3">
                      <Link to="/incidents/$id" params={{ id: it.id }}>
                        <SeverityBadge severity={it.severity} />
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-gray-200">{it.componentId}</td>
                    <td className="px-4 py-3 text-gray-300">{it.componentType}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={it.status} />
                    </td>
                    <td className="px-4 py-3 text-gray-300">{it.signalCount}</td>
                    <td className="px-4 py-3 text-gray-300">
                      {timeOpen(it.startTime, it.endTime)}
                    </td>
                    <td className="px-4 py-3 text-gray-300">{formatMTTR(it.mttr)}</td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to="/incidents/$id"
                        params={{ id: it.id }}
                        className="inline-flex items-center rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
        </tbody>
      </table>
    </div>
  );
}
