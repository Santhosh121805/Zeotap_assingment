import { useState } from 'react';
import type { Signal } from '@/types';
import { formatDateTime, relativeTime } from '@/utils/time';
import { ChevronDown, ChevronRight } from 'lucide-react';

function SignalCard({ signal }: { signal: Signal }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-gray-700 bg-gray-800 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="font-mono text-sm font-semibold text-red-400">{signal.errorCode}</div>
        <div
          className="shrink-0 text-xs text-gray-400"
          title={formatDateTime(signal.timestamp)}
        >
          {relativeTime(signal.timestamp)}
        </div>
      </div>
      <p className="mt-1 text-sm text-gray-200">{signal.errorMessage}</p>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="mt-2 inline-flex items-center gap-1 text-xs text-gray-400 hover:text-gray-200"
      >
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        Metadata
      </button>
      {open && (
        <pre className="mt-2 max-h-60 overflow-auto rounded-md bg-gray-900 p-2 font-mono text-xs text-gray-300">
          {JSON.stringify(signal.metadata, null, 2)}
        </pre>
      )}
    </div>
  );
}

export function SignalList({ signals }: { signals: Signal[] }) {
  const sorted = [...signals].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );
  return (
    <div className="rounded-lg border border-gray-700 bg-gray-800/50 p-4">
      <h3 className="mb-3 text-sm font-semibold text-gray-100">
        Raw Signals ({signals.length})
      </h3>
      <div className="max-h-[600px] space-y-2 overflow-y-auto pr-1">
        {sorted.length === 0 ? (
          <p className="text-sm text-gray-400">No signals recorded.</p>
        ) : (
          sorted.map((s) => <SignalCard key={s.signalId} signal={s} />)
        )}
      </div>
    </div>
  );
}
