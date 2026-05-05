import { formatDistanceToNowStrict, format } from 'date-fns';

export function relativeTime(iso: string): string {
  try {
    return `${formatDistanceToNowStrict(new Date(iso))} ago`;
  } catch {
    return '—';
  }
}

export function formatDateTime(iso: string): string {
  try {
    return format(new Date(iso), 'PPpp');
  } catch {
    return '—';
  }
}

export function formatMTTR(minutes?: number): string {
  if (minutes == null || Number.isNaN(minutes)) return '—';
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${h}h ${m}m`;
}

export function timeOpen(start: string, end?: string): string {
  try {
    const s = new Date(start).getTime();
    const e = end ? new Date(end).getTime() : Date.now();
    const mins = Math.max(0, Math.round((e - s) / 60000));
    return formatMTTR(mins);
  } catch {
    return '—';
  }
}
