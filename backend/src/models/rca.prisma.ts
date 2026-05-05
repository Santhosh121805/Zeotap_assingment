/**
 * Reference file for Prisma RCA model
 * This is a documentation file mapping Prisma schema to TypeScript types
 * Auto-generated types come from @prisma/client
 */

import { Prisma } from '@prisma/client';

/**
 * RCA type exported from Prisma client
 * Represents a Root Cause Analysis record linked to a work item
 */
export type RCA = Prisma.RCAGetPayload<{
  include: { workItem: true };
}>;

/**
 * RCA creation input type
 */
export type RCACreateInput = Prisma.RCACreateInput;

/**
 * RCA update input type
 */
export type RCAUpdateInput = Prisma.RCAUpdateInput;

/**
 * Constants for RCA root cause categories
 */
export const RootCauseCategory = {
  HARDWARE: 'HARDWARE',
  NETWORK: 'NETWORK',
  CODE_BUG: 'CODE_BUG',
  CONFIG_ERROR: 'CONFIG_ERROR',
  THIRD_PARTY: 'THIRD_PARTY',
} as const;

/**
 * Minimum character requirements for RCA fields
 */
export const RCA_MIN_LENGTHS = {
  rootCauseDescription: 20,
  fixApplied: 20,
  preventionSteps: 20,
} as const;
