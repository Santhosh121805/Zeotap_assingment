/**
 * Queue Worker
 * Processes signals from BullMQ queue
 * Implements debounce logic to group related signals into work items
 * Validates signals and creates RCA records when needed
 */

import { Worker, Job } from 'bullmq';
import logger from '../config/logger';
import { getRedis } from '../config/redis';
import {
  createWorkItem,
  findOpenWorkItemByComponent,
  incrementSignalCount,
} from '../services/WorkItemService';
import { Signal } from '../models/signal.mongoose';
import { setDebounceKey, hasDebounceKey } from '../services/CacheService';
import { AlertStrategyFactory } from '../workflow/AlertStrategyFactory';
import { v4 as uuidv4 } from 'uuid';

interface SignalPayload {
  signalId: string;
  componentId: string;
  componentType: string;
  errorCode: string;
  errorMessage: string;
  metadata?: Record<string, unknown>;
  severity?: string;
}

/**
 * Processes a single signal job from the queue
 * Implements the debounce logic:
 * 1. Check if debounce key exists for component
 * 2. If exists: link signal to existing work item
 * 3. If not: create new work item and set debounce key
 */
async function processSignal(job: Job<SignalPayload>): Promise<void> {
  const signal = job.data;

  try {
    logger.debug(
      { signalId: signal.signalId, componentId: signal.componentId },
      'Processing signal'
    );

    // Map component type to severity if not provided
    const severityMap: Record<string, string> = {
      RDBMS: 'P0',
      API: 'P0',
      MCP_HOST: 'P1',
      QUEUE: 'P1',
      CACHE: 'P2',
      NOSQL: 'P2',
    };

    const severity = signal.severity || severityMap[signal.componentType] || 'P2';

    // Check debounce - determine if signal belongs to existing incident
    const debounceKeyExists = await hasDebounceKey(signal.componentId);

    let workItemId: string;

    if (debounceKeyExists) {
      // Find existing open work item for this component
      const existingWorkItemId = await findOpenWorkItemByComponent(
        signal.componentId
      );

      if (existingWorkItemId) {
        // Link signal to existing work item
        workItemId = existingWorkItemId;
        await incrementSignalCount(existingWorkItemId);

        logger.info(
          {
            signalId: signal.signalId,
            workItemId,
            componentId: signal.componentId,
          },
          'Signal linked to existing work item (debounce)'
        );
      } else {
        // Debounce key exists but no work item - should not happen normally
        // Create new work item as fallback
        workItemId = await createWorkItem({
          componentId: signal.componentId,
          componentType: signal.componentType,
          severity,
          startTime: new Date(),
        });

        await setDebounceKey(signal.componentId, 10); // 10 second TTL

        logger.warn(
          {
            signalId: signal.signalId,
            workItemId,
            componentId: signal.componentId,
          },
          'Debounce key exists but no work item found - created new'
        );
      }
    } else {
      // No debounce key - create new work item
      workItemId = await createWorkItem({
        componentId: signal.componentId,
        componentType: signal.componentType,
        severity,
        startTime: new Date(),
      });

      // Set debounce key to prevent duplicate work items for this component
      await setDebounceKey(signal.componentId, 10); // 10 second TTL

      // Trigger alert based on component type
      AlertStrategyFactory.executeAlert({
        id: workItemId,
        componentId: signal.componentId,
        componentType: signal.componentType,
        severity,
        startTime: new Date(),
      });

      logger.info(
        {
          signalId: signal.signalId,
          workItemId,
          componentId: signal.componentId,
          severity,
        },
        'New work item created from signal'
      );
    }

    // Store raw signal in MongoDB
    await Signal.create({
      signalId: signal.signalId || uuidv4(),
      workItemId,
      componentId: signal.componentId,
      componentType: signal.componentType,
      errorCode: signal.errorCode,
      errorMessage: signal.errorMessage,
      metadata: signal.metadata,
      timestamp: new Date(),
      severity,
    });

    logger.debug(
      { signalId: signal.signalId, workItemId },
      'Signal stored in MongoDB'
    );
  } catch (error) {
    logger.error(
      { error, signalId: signal.signalId },
      'Failed to process signal'
    );
    // Rethrow to trigger BullMQ retry logic
    throw error;
  }
}

let worker: Worker | null = null;

/**
 * Initializes the signal queue worker
 * Must be called once during application startup
 * Runs in a separate context from the main application
 */
export function initWorker(): Worker {
  try {
    const redis = getRedis();

    worker = new Worker('signal-queue', processSignal, {
      connection: redis as any,
      concurrency: 10, // Process up to 10 signals concurrently
    });

    // Set up worker event listeners
    worker.on('completed', (job: any) => {
      logger.debug({ jobId: job.id }, 'Signal job completed');
    });

    worker.on('failed', (job: any, err: Error) => {
      logger.error(
        { jobId: job?.id, error: err },
        'Signal job failed after retries'
      );
    });

    logger.info('Signal worker initialized with concurrency=10');
    return worker;
  } catch (error) {
    logger.error({ error }, 'Failed to initialize worker');
    throw error;
  }
}

/**
 * Closes the worker connection
 * Should be called during application shutdown
 */
export async function closeWorker(): Promise<void> {
  if (worker) {
    await worker.close();
    worker = null;
    logger.info('Worker closed');
  }
}
