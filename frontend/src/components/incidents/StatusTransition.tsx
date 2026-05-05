import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useNavigate } from '@tanstack/react-router';
import { updateIncidentStatus } from '@/api/incidents';
import type { Status, WorkItem } from '@/types';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';

export function StatusTransition({ workItem }: { workItem: WorkItem }) {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const mutation = useMutation({
    mutationFn: (next: Status) => updateIncidentStatus(workItem.id, next),
    onSuccess: (_data, next) => {
      toast.success(`Status updated to ${next}`);
      qc.invalidateQueries({ queryKey: ['incident', workItem.id] });
      qc.invalidateQueries({ queryKey: ['incidents'] });
    },
    onError: (err: Error) => toast.error(err.message || 'Status update failed'),
  });

  const renderButton = () => {
    if (workItem.status === 'OPEN') {
      return (
        <button
          disabled={mutation.isPending}
          onClick={() => mutation.mutate('INVESTIGATING')}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
        >
          {mutation.isPending && <LoadingSpinner className="h-4 w-4" />}
          Start Investigating
        </button>
      );
    }
    if (workItem.status === 'INVESTIGATING') {
      return (
        <button
          disabled={mutation.isPending}
          onClick={() => mutation.mutate('RESOLVED')}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-500 disabled:opacity-60"
        >
          {mutation.isPending && <LoadingSpinner className="h-4 w-4" />}
          Mark Resolved
        </button>
      );
    }
    if (workItem.status === 'RESOLVED') {
      const hasRca = !!workItem.rca;
      return (
        <div className="space-y-2">
          <button
            disabled={!hasRca || mutation.isPending}
            onClick={() => mutation.mutate('CLOSED')}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-gray-600 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {mutation.isPending && <LoadingSpinner className="h-4 w-4" />}
            Close Incident
          </button>
          {!hasRca && (
            <button
              type="button"
              onClick={() =>
                navigate({ to: '/incidents/$id/rca', params: { id: workItem.id } })
              }
              className="w-full rounded-md border border-gray-600 px-4 py-2 text-sm font-medium text-gray-200 hover:bg-gray-700"
            >
              Submit RCA to Close
            </button>
          )}
        </div>
      );
    }
    return <p className="text-sm text-gray-400">Incident closed.</p>;
  };

  return (
    <div className="rounded-lg border border-gray-700 bg-gray-800 p-4">
      <h3 className="mb-3 text-sm font-semibold text-gray-100">Status Transition</h3>
      <p className="mb-3 text-xs text-gray-400">
        Current: <span className="font-semibold text-gray-200">{workItem.status}</span>
      </p>
      {renderButton()}
    </div>
  );
}
