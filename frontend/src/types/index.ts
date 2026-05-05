export type ComponentType = 'API' | 'MCP_HOST' | 'CACHE' | 'QUEUE' | 'RDBMS' | 'NOSQL';
export type Severity = 'P0' | 'P1' | 'P2';
export type Status = 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'CLOSED';
export type RootCauseCategory =
  | 'HARDWARE'
  | 'NETWORK'
  | 'CODE_BUG'
  | 'CONFIG_ERROR'
  | 'THIRD_PARTY';

export interface RCA {
  id: string;
  workItemId: string;
  incidentStart: string;
  incidentEnd: string;
  rootCauseCategory: RootCauseCategory;
  rootCauseDescription: string;
  fixApplied: string;
  preventionSteps: string;
  submittedAt: string;
}

export interface WorkItem {
  id: string;
  componentId: string;
  componentType: ComponentType;
  severity: Severity;
  status: Status;
  signalCount: number;
  startTime: string;
  endTime?: string;
  mttr?: number;
  createdAt: string;
  updatedAt: string;
  rca?: RCA;
}

export interface Signal {
  signalId: string;
  workItemId: string;
  componentId: string;
  errorCode: string;
  errorMessage: string;
  metadata: Record<string, unknown>;
  timestamp: string;
  severity: string;
}

export interface IncidentDetail {
  workItem: WorkItem;
  signals: Signal[];
}

export interface RCAFormData {
  incidentStart: string;
  incidentEnd: string;
  rootCauseCategory: RootCauseCategory;
  rootCauseDescription: string;
  fixApplied: string;
  preventionSteps: string;
}
