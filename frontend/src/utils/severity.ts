import type { Severity, Status } from '@/types';

export const severityRank: Record<Severity, number> = { P0: 0, P1: 1, P2: 2 };

export function severityClasses(sev: Severity): string {
  switch (sev) {
    case 'P0':
      return 'bg-red-500 text-white';
    case 'P1':
      return 'bg-orange-500 text-white';
    case 'P2':
      return 'bg-yellow-500 text-gray-900';
  }
}

export function severityLabel(sev: Severity): string {
  return { P0: 'P0 · Critical', P1: 'P1 · High', P2: 'P2 · Medium' }[sev];
}

export function statusClasses(status: Status): string {
  switch (status) {
    case 'OPEN':
      return 'bg-blue-500 text-white';
    case 'INVESTIGATING':
      return 'bg-purple-500 text-white';
    case 'RESOLVED':
      return 'bg-green-500 text-white';
    case 'CLOSED':
      return 'bg-gray-500 text-white';
  }
}
