/**
 * Queue Producer
 * Pushes incoming signals to BullMQ queue for async processing
 * Ensures signals are processed without blocking the API response
 */

import { Queue } from 'bullmq';
import logger from '../config/logger';
import { getRedis } from '../config/redis';

interface Signal {
  signalId: string;
  componentId: string;
  componentType: string;
  errorCode: string;
  errorMessage: string;
  metadata?: Record<string, unknown>;
  severity?: string;
}

let signalQueue: Queue | null = null;

/**
 * Initializes the signal queue
 * Must be called once during application startup
 * Uses Redis as the backend for BullMQ
 */
export function initQueue(): Queue {
  try {
    const redis = getRedis();

    signalQueue = new Queue('signal-queue', {
      connection: redis as any,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: true,
      },
    });

    // Set up queue event listeners
    signalQueue.on('error' as any, (err: Error) => {
      logger.error({ error: err }, 'Queue error');
    });

    signalQueue.on('failed' as any, (_job: any, err: Error) => {
      logger.error(
        { jobId: _job?.id, error: err },
        'Job failed and moved to dead letter'
      );
    });

    logger.info('Signal queue initialized');
    return signalQueue;
  } catch (error) {
    logger.error({ error }, 'Failed to initialize queue');
    throw error;
  }
}

/**
 * Retrieves the signal queue instance
 * Must call initQueue() first
 */
export function getQueue(): Queue {
  if (!signalQueue) {
    throw new Error('Queue not initialized. Call initQueue() first');
  }
  return signalQueue;
}

/**
 * Pushes a signal to the queue for processing
 * Returns a promise that resolves when job is queued (not when processing completes)
 * Includes retry logic for resilience
 */
export async function enqueueSignal(signal: Signal): Promise<string | null> {
  try {
    const queue = getQueue();
    if (!queue) return null;

    const job = await queue.add('process-signal', signal, {
      jobId: `signal-${signal.signalId}`,
    });

    logger.debug(
      { jobId: job.id, componentId: signal.componentId },
      'Signal enqueued'
    );

    return job?.id || null;
  } catch (error) {
    logger.error({ error, signalId: signal.signalId }, 'Failed to enqueue signal');
    throw error;
  }
}

/**
 * Gets current queue depth (number of pending jobs)
 * Used for metrics reporting
 */
export async function getQueueDepth(): Promise<number> {
  try {
    const queue = getQueue();
    const count = await queue.count();
    return count;
  } catch (error) {
    logger.warn({ error }, 'Failed to get queue depth');
    return 0;
  }
}

/**
 * Closes the queue connection
 * Should be called during application shutdown
 */
export async function closeQueue(): Promise<void> {
  if (signalQueue) {
    await signalQueue.close();
    signalQueue = null;
    logger.info('Queue closed');
  }
}
