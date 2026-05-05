import { useQuery } from '@tanstack/react-query';
import { fetchIncidentDetail } from '@/api/incidents';

export function useIncidentDetail(id: string) {
  return useQuery({
    queryKey: ['incident', id],
    queryFn: () => fetchIncidentDetail(id),
    enabled: !!id,
    refetchInterval: 10_000,
  });
}
