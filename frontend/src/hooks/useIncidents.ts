import { useQuery } from '@tanstack/react-query';
import { fetchIncidents } from '@/api/incidents';

export function useIncidents() {
  return useQuery({
    queryKey: ['incidents'],
    queryFn: fetchIncidents,
    refetchInterval: 10_000,
  });
}
