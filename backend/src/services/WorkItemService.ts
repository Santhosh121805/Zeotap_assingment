/**
 * WorkItemService
 * Handles all business logic related to work items (incidents)
 * Manages CRUD operations, state transitions, and signal aggregation
 */

import { PrismaClient } from '@prisma/client';
import logger from '../config/logger';
import {
  WorkItemStatus,
} from '../models/workItem.prisma';

const prisma = new PrismaClient();

/**
 * Maximum retry attempts for database operations
 */
const MAX_RETRIES = 3;

/**
 * Exponential backoff delay calculation
 * Returns delay in milliseconds for retry attempt
 */
function getBackoffDelay(attempt: number): number {
  return Math.pow(2, attempt) * 100; // 100ms, 200ms, 400ms
}

/**
 * Executes a database operation with exponential backoff retry logic
 * Retries up to MAX_RETRIES times on failure
 */
async function executeWithRetry<T>(
  operation: () => Promise<T>,
  operationName: string
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error as Error;
      if (attempt < MAX_RETRIES - 1) {
        const delay = getBackoffDelay(attempt);
        logger.warn(
          { attempt, delay, error: lastError.message, operationName },
          'Retrying database operation'
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  logger.error(
    { error: lastError, operationName },
    'Failed after max retries'
  );
  throw lastError;
}

/**
 * Creates a new work item in PostgreSQL
 * Stores the initial incident report
 */
export async function createWorkItem(data: {
  componentId: string;
  componentType: string;
  severity: string;
  startTime: Date;
}): Promise<string> {
  return executeWithRetry(async () => {
    const workItem = await prisma.workItem.create({
      data: {
        componentId: data.componentId,
        componentType: data.componentType,
        severity: data.severity,
        status: WorkItemStatus.OPEN,
        signalCount: 1,
        startTime: data.startTime,
      },
    });

    logger.info(
      {
        workItemId: workItem.id,
        componentId: data.componentId,
        severity: data.severity,
      },
      'Work item created'
    );

    return workItem.id;
  }, 'createWorkItem');
}

/**
 * Retrieves a single work item by ID with RCA data
 */
export async function getWorkItemById(workItemId: string) {
  return executeWithRetry(async () => {
    const workItem = await prisma.workItem.findUnique({
      where: { id: workItemId },
      include: { rca: true },
    });

    if (!workItem) {
      throw new Error(`Work item not found: ${workItemId}`);
    }

    return workItem;
  }, 'getWorkItemById');
}

/**
 * Retrieves all work items, optionally filtered by status
 */
export async function getAllWorkItems(status?: string) {
  return executeWithRetry(async () => {
    const workItems = await prisma.workItem.findMany({
      where: status ? { status } : {},
      include: { rca: true },
      orderBy: [{ severity: 'asc' }, { startTime: 'desc' }],
    });

    return workItems;
  }, 'getAllWorkItems');
}

/**
 * Updates work item status with validation
 * Uses state machine to ensure only legal transitions
 */
export async function updateWorkItemStatus(
  workItemId: string,
  newStatus: string
): Promise<void> {
  return executeWithRetry(async () => {
    const workItem = await getWorkItemById(workItemId);

    // Validate state transition
    const legalTransitions: Record<string, string[]> = {
      [WorkItemStatus.OPEN]: [WorkItemStatus.INVESTIGATING],
      [WorkItemStatus.INVESTIGATING]: [WorkItemStatus.RESOLVED],
      [WorkItemStatus.RESOLVED]: [WorkItemStatus.CLOSED],
      [WorkItemStatus.CLOSED]: [],
    };

    if (!legalTransitions[workItem.status]?.includes(newStatus)) {
      throw new Error(
        `Illegal transition from ${workItem.status} to ${newStatus}`
      );
    }

    // If transitioning to CLOSED, verify RCA exists
    if (newStatus === WorkItemStatus.CLOSED) {
      if (!workItem.rca) {
        throw new Error('Cannot close work item without RCA submission');
      }
    }

    await prisma.workItem.update({
      where: { id: workItemId },
      data: { status: newStatus },
    });

    logger.info(
      { workItemId, from: workItem.status, to: newStatus },
      'Work item status updated'
    );
  }, 'updateWorkItemStatus');
}

/**
 * Increments signal count for existing work item
 * Called when debounce logic groups signal under existing incident
 */
export async function incrementSignalCount(workItemId: string): Promise<void> {
  return executeWithRetry(async () => {
    await prisma.workItem.update({
      where: { id: workItemId },
      data: {
        signalCount: {
          increment: 1,
        },
      },
    });

    logger.debug({ workItemId }, 'Signal count incremented');
  }, 'incrementSignalCount');
}

/**
 * Updates work item with RCA completion data
 * Sets endTime and calculates MTTR
 */
export async function updateWorkItemWithRCA(
  workItemId: string,
  incidentEnd: Date
): Promise<void> {
  return executeWithRetry(async () => {
    const workItem = await getWorkItemById(workItemId);

    // Calculate MTTR in minutes
    const mttr =
      (incidentEnd.getTime() - workItem.startTime.getTime()) / (1000 * 60);

    await prisma.workItem.update({
      where: { id: workItemId },
      data: {
        endTime: incidentEnd,
        mttr,
      },
    });

    logger.info(
      { workItemId, mttr: mttr.toFixed(2) },
      'Work item updated with RCA'
    );
  }, 'updateWorkItemWithRCA');
}

/**
 * Finds existing open work item for component
 * Used in debounce logic to consolidate signals
 */
export async function findOpenWorkItemByComponent(
  componentId: string
): Promise<string | null> {
  return executeWithRetry(async () => {
    const workItem = await prisma.workItem.findFirst({
      where: {
        componentId,
        status: WorkItemStatus.OPEN,
      },
    });

    return workItem?.id || null;
  }, 'findOpenWorkItemByComponent');
}

/**
 * Closes Prisma client connection
 * Should be called during application shutdown
 */
export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
  logger.info('Prisma disconnected');
}
