import type { Severity, Status } from '@/types';
import { severityClasses, statusClasses } from '@/utils/severity';

export function SeverityBadge({ severity, large }: { severity: Severity; large?: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-md font-bold ${severityClasses(severity)} ${
        large ? 'px-3 py-1 text-base' : 'px-2 py-0.5 text-xs'
      }`}
    >
      {severity}
    </span>
  );
}

export function StatusBadge({ status, large }: { status: Status; large?: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-md font-semibold ${statusClasses(status)} ${
        large ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs'
      }`}
    >
      {status}
    </span>
  );
}
