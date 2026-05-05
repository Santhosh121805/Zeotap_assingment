import { apiClient } from './client';
import type { IncidentDetail, RCAFormData, Status, WorkItem } from '@/types';

export async function fetchIncidents(): Promise<WorkItem[]> {
  const { data } = await apiClient.get<WorkItem[]>('/api/incidents');
  return data;
}

export async function fetchIncidentDetail(id: string): Promise<IncidentDetail> {
  const { data } = await apiClient.get<IncidentDetail>(`/api/incidents/${id}`);
  return data;
}

export async function updateIncidentStatus(
  id: string,
  newStatus: Status,
): Promise<WorkItem> {
  const { data } = await apiClient.put<WorkItem>(`/api/incidents/${id}/status`, {
    newStatus,
  });
  return data;
}

export async function submitRCA(id: string, payload: RCAFormData): Promise<WorkItem> {
  const { data } = await apiClient.post<WorkItem>(`/api/incidents/${id}/rca`, payload);
  return data;
}
