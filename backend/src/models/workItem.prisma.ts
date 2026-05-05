/**
 * Reference file for Prisma WorkItem model
 * This is a documentation file mapping Prisma schema to TypeScript types
 * Auto-generated types come from @prisma/client
 */

import { Prisma } from '@prisma/client';

/**
 * WorkItem type exported from Prisma client
 * Represents an incident in the system
 */
export type WorkItem = Prisma.WorkItemGetPayload<{
  include: { rca: true };
}>;

/**
 * WorkItem creation input type
 */
export type WorkItemCreateInput = Prisma.WorkItemCreateInput;

/**
 * WorkItem update input type
 */
export type WorkItemUpdateInput = Prisma.WorkItemUpdateInput;

/**
 * WorkItem unique where input type
 */
export type WorkItemWhereUniqueInput = Prisma.WorkItemWhereUniqueInput;

/**
 * Constants for WorkItem status values
 */
export const WorkItemStatus = {
  OPEN: 'OPEN',
  INVESTIGATING: 'INVESTIGATING',
  RESOLVED: 'RESOLVED',
  CLOSED: 'CLOSED',
} as const;

/**
 * Constants for WorkItem severity values
 */
export const WorkItemSeverity = {
  P0: 'P0',
  P1: 'P1',
  P2: 'P2',
} as const;

/**
 * Constants for component types
 */
export const ComponentType = {
  API: 'API',
  MCP_HOST: 'MCP_HOST',
  CACHE: 'CACHE',
  QUEUE: 'QUEUE',
  RDBMS: 'RDBMS',
  NOSQL: 'NOSQL',
} as const;
